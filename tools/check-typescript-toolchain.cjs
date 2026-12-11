'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const declared = require('../package.json').devDependencies.typescript;
let compiler;
try {
  compiler = require('typescript/package.json');
} catch (cause) {
  throw new Error('Missing TypeScript 7 compiler. Run npm ci in the GNH project root.', { cause });
}
assert.equal(compiler.version, declared, 'Installed compiler differs from package.json; run npm ci.');
assert.match(compiler.version, /^7\./, 'The application must use TypeScript 7.');
const api = require('./typescript-api.cjs');
const source = 'const value: number = 42; globalThis.answer = value;';
const parsed = api.createSourceFile('toolchain-smoke.ts', source, api.ScriptTarget.ES2022, true);
assert.equal(parsed.parseDiagnostics.length, 0);
assert.ok(api.isVariableStatement(parsed.statements[0]));
const result = api.transpileModule(source, { compilerOptions: { target: api.ScriptTarget.ES2022 } });
const context = {}; vm.createContext(context); vm.runInContext(result.outputText, context);
assert.equal(context.answer, 42);
const version = execFileSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '--version'], {
  encoding: 'utf8', timeout: 30000,
}).trim();
assert.equal(version, `Version ${compiler.version}`);
console.log(`PASS: application tsc ${compiler.version}; separate classic tooling API ${api.version}; parse/transpile/execute verified.`);
