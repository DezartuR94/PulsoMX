import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', 'tests/backend/frontend-public.test.mjs', 'tests/frontend/compat.test.mjs', 'tests/frontend/browser.test.mjs'], { stdio: 'inherit', env: process.env });
process.exitCode = result.status ?? 1;
