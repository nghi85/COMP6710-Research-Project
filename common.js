// Shared helpers for Task-3 and Task-4
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

require.extensions['.ts'] = function (module, fileName) {
    const code = fs.readFileSync(fileName, 'utf8');
    const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, inlineSourceMap: true }, fileName: fileName });
    module._compile(js.outputText, fileName);
};
process.setSourceMapsEnabled(true);   // error stack traces show the line numbers of the .ts file

function fakeVscode() {
    return new Proxy(function () {}, {
        get: (_, name) => {
            if (name === 'then') return undefined;                       
            if (name === Symbol.toPrimitive) return () => 'vscode';
            return fakeVscode();
        },
        apply: () => fakeVscode(),
        construct: () => fakeVscode()
    });
}
const load = Module._load;
Module._load = function (request) {
    return request === 'vscode' ? fakeVscode() : load.apply(this, arguments);
};

// stop tested code from closing or crashing the program
const realExit = process.exit;
process.exit = () => { throw new Error('process.exit called'); };
process.on('uncaughtException', () => {});
process.on('unhandledRejection', () => {});
// tested code may add handlers that re-throw errors: ignore them
const addListener = process.on.bind(process);
process.on = process.addListener = process.once = process.prependListener = function (event, listener) {
    if (event === 'uncaughtException' || event === 'unhandledRejection') return process;
    return addListener(event, listener);
};
process.removeAllListeners = process.removeListener = process.off = () => process;

// all .ts files of a folder
function findTsFiles(folder) {
    let files = [];
    for (const name of fs.readdirSync(folder)) {
        const full = path.join(folder, name);
        if (fs.statSync(full).isDirectory()) {
            if (!['node_modules', '.git', 'out', 'dist'].includes(name)) {
                files = files.concat(findTsFiles(full));
            }
        } else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) {
            files.push(full);
        }
    }
    return files;
}

function findFunctions(tsFile) {
    const source = ts.createSourceFile(tsFile, fs.readFileSync(tsFile, 'utf8'), ts.ScriptTarget.Latest, true);
    const functions = [];
    for (const node of source.statements) {
        if (!node.getText().startsWith('export')) {
            continue;
        }
        let name = null, fn = null;
        if (ts.isFunctionDeclaration(node) && node.name) {
            name = node.name.text;
            fn = node;
        } else if (ts.isVariableStatement(node)) {
            const v = node.declarationList.declarations[0];
            if (v.initializer && (ts.isArrowFunction(v.initializer) || ts.isFunctionExpression(v.initializer))) {
                name = v.name.getText();
                fn = v.initializer;
            }
        }
        if (fn) {
            functions.push({
                name: name,
                params: fn.parameters.map(p => p.name.getText()),
                line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
                endLine: source.getLineAndCharacterOfPosition(node.getEnd()).line + 1,
                isAsync: fn.getText().startsWith('async') || node.getText().startsWith('export async')
            });
        }
    }
    return functions;
}

function runnableRepos() {
    return fs.readFileSync('RUNNABLE.md', 'utf8').split('\n')
        .filter(line => line.startsWith('- '))
        .map(line => line.slice(2).trim());
}

// save rows as a CSV file
function writeCsv(fileName, header, rows) {
    const cell = value => '"' + String(value).replace(/"/g, '""').replace(/[\r\n]+/g, ' ') + '"';
    const lines = [header.join(',')].concat(rows.map(row => row.map(cell).join(',')));
    fs.writeFileSync(fileName, lines.join('\n') + '\n');
}

module.exports = { findTsFiles, findFunctions, runnableRepos, writeCsv, realExit };
