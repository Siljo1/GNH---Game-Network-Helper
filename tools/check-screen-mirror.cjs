'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const result = spawnSync(process.execPath, ['--test', path.join(__dirname, 'tests/screen-mirror-build.test.cjs')], {stdio:'inherit'});
process.exitCode = result.status ?? 1;
