// Task-4: use fast-check scheduler to find race conditions
const fc = require('fast-check');
const fs = require('fs');
const path = require('path');
const common = require('./common');

// reject if the promise takes more than 2 seconds (hang)
function withTimeout(promise) {
    const timer = new Promise((_, reject) => setTimeout(() => reject(new Error('hang (timeout)')), 2000).unref());
    return Promise.race([promise, timer]);
}

async function findRace(fn, params) {
    let failure = null;
    const inputs = fc.tuple(...params.map(() => fc.anything()));

    await fc.check(fc.asyncProperty(fc.scheduler(), inputs, async (s, args) => {
        try {
            await withTimeout(fn(...args));   // 1. sequential calls
            await withTimeout(fn(...args));
        } catch (error) {
            return true;   // fails without concurrency -> not a race condition
        }
        try {
            const call1 = s.schedule(Promise.resolve()).then(() => fn(...args));   // 2. concurrent calls
            const call2 = s.schedule(Promise.resolve()).then(() => fn(...args));
            await s.waitAll();
            await withTimeout(Promise.all([call1, call2]));
            return true;
        } catch (error) {
            failure = error;   // 3. race condition found
            return false;
        }
    }), { numRuns: 20, endOnFailure: true });

    return failure;
}

// line where the race condition shows up
function findLocation(error, filePath, info) {
    // 1. the stack trace points to a line of this file
    for (const stackLine of String(error.stack).split('\n')) {
        if (stackLine.includes(filePath + ':')) {
            return stackLine.split(filePath + ':')[1].split(':')[0];
        }
    }
    // 2. the error names a system call (e.g. mkdir): the line of the function that makes this call
    if (error.syscall) {
        const lines = fs.readFileSync(filePath, 'utf8').split('\n');
        for (let i = info.line; i <= info.endLine; i++) {
            if (lines[i - 1].includes(error.syscall + '(')) {
                return i;
            }
        }
    }
    // 3. otherwise (e.g. hang): the line where the function starts
    return info.line;
}

async function main() {
    const dataFolder = process.argv[2] || 'data';
    const rows = [];

    const repos = common.runnableRepos();
    const outputFile = 'task4_results.csv';
    const header = ['FilePath', 'Found', 'Location', 'ObservedConsequence'];

    for (const repo of repos) {
        for (const tsFile of common.findTsFiles(path.join(dataFolder, repo))) {
            const filePath = path.resolve(tsFile);
            let row = [filePath, 'N', 'NA', 'NA'];

            for (const info of common.findFunctions(tsFile).filter(f => f.isAsync)) {
                let failure = null;
                try {
                    failure = await findRace(require(filePath)[info.name], info.params);
                } catch (error) {
                    // file could not be loaded outside VS Code
                }
                if (failure) {
                    const message = String(failure.message).split('\n')[0];
                    const symptom = message === 'hang (timeout)' ? 'hang' : 'crash';
                    row = [filePath, 'Y', findLocation(failure, filePath, info),
                        symptom + ' when ' + info.name + ' is called concurrently: ' + message];
                    break;
                }
            }
            console.log(path.basename(tsFile), row[1]);
            rows.push(row);
            common.writeCsv(outputFile, header, rows);
        }
    }

    common.writeCsv(outputFile, header, rows);
    console.log('Saved', rows.length, 'rows to', outputFile);
    common.realExit(0);   // stop even if tested code left timers running
}

main();
