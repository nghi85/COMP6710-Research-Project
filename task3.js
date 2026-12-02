// Task-3: use fast-check to find generic defects
const fc = require('fast-check');
const path = require('path');
const common = require('./common');

async function main() {
    const dataFolder = process.argv[2] || 'data';
    const rows = [];

    const repos = common.runnableRepos();
    const outputFile = 'task3_results.csv';
    const header = ['FilePath', 'TestCaseName', 'FunctionName', 'Status', 'ExpectedValue', 'ProvidedValue', 'ErrorMessage', 'FailureCategory', 'InputParamater'];

    for (const repo of repos) {
        for (const tsFile of common.findTsFiles(path.join(dataFolder, repo))) {
            const functions = common.findFunctions(tsFile);
            if (functions.length === 0) {
                continue;   // no exported function in this file
            }
            const info = functions[0];
            const filePath = path.resolve(tsFile);
            const testName = 'test_' + info.name + '_does_not_throw';

            let result, fn;
            try {
                fn = require(filePath)[info.name];
            } catch (error) {
                error.name = 'ModuleLoadError';   // file could not be loaded outside VS Code
                fn = () => { throw error; };
            }
            try {
                const inputs = fc.tuple(...info.params.map(() => fc.anything()));
                result = await fc.check(fc.asyncProperty(inputs, async args => { await fn(...args); }),
                    { numRuns: 100, timeout: 2000, endOnFailure: true });
            } catch (error) {
                result = { failed: true, errorInstance: error, counterexample: null };
            }

            const params = info.params.length > 0 ? info.params : ['(none)'];
            for (let i = 0; i < params.length; i++) {
                if (!result.failed) {
                    rows.push([filePath, testName, info.name, 'Passed', 'no exception', 'no exception', '', '', params[i]]);
                } else {
                    const error = result.errorInstance;
                    const message = String(error.message).split('\n')[0];
                    const category = message.includes('timeout') ? 'Timeout' : error.name;
                    const value = result.counterexample ? ' = ' + fc.stringify(result.counterexample[0][i]) : '';
                    rows.push([filePath, testName, info.name, 'Failed', 'no exception', category + ' thrown',
                        message, category, params[i] + value]);
                }
            }
            console.log(info.name, result.failed ? 'Failed' : 'Passed');
            common.writeCsv(outputFile, header, rows);   // save after each file (keeps results if a crash happens)
        }
    }

    common.writeCsv(outputFile, header, rows);
    console.log('Saved', rows.length, 'rows to', outputFile);
    common.realExit(0);   // stop even if tested code left timers running
}

main();
