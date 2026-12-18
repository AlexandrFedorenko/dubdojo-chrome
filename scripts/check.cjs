// Discover first-party scripts so adding a module cannot silently skip syntax checks.
const { readdirSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { join, resolve } = require('node:path');

const root = resolve(__dirname, '..');
const files = ['piper/worker.js'];
for (const folder of ['.', 'scripts', 'tests', 'preview']) {
  for (const name of readdirSync(join(root, folder))) {
    if (/\.c?js$/.test(name)) files.push(join(folder, name));
  }
}
for (const file of files.sort()) {
  const result = spawnSync(process.execPath, ['--check', file], { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log('Syntax checks passed for %d scripts.', files.length);
