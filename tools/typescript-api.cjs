'use strict';
// Test tooling uses the classic compiler API. The application's tsc is TS 7.
let api;
try {
  api = require('@typescript/typescript6');
} catch (cause) {
  throw new Error('Missing TypeScript 6 tooling API. Run npm ci in the GNH project root.', { cause });
}
if (!/^6\./.test(api.version || '')
    || typeof api.createSourceFile !== 'function'
    || typeof api.transpileModule !== 'function') {
  throw new Error('GNH tools require the classic TypeScript 6 API from @typescript/typescript6. Run npm ci.');
}
module.exports = api;
