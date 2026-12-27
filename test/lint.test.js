'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { lint } = require('../src/lint.js');
const cases = require('./cases.js');

for (const c of cases) {
  test(c.name, () => {
    const lines = lint(c.text, c).filter((r) => r.severity === 'error').map((r) => r.line);
    assert.deepStrictEqual(lines, c.errors);
  });
}

test('suggests the right spelling', () => {
  assert.match(lint('RewriteEngin On')[0].hint, /RewriteEngine/);
});
test('php_value is a warning', () => {
  assert.strictEqual(lint('php_value memory_limit 256M')[0].severity, 'warning');
});
test('rejects unknown options', () => {
  assert.throws(() => lint('', { host: 'nope' }), /Unknown host/);
  assert.throws(() => lint('', { host: 'constructor' }), /Unknown host/);
  assert.throws(() => lint('', { allowOverride: 'Everything' }), /Unknown AllowOverride/);
});
test('command line exit codes', () => {
  const run = (args, input) => spawnSync(process.execPath, [path.join(__dirname, '../bin/htaccess-lint.js'), ...args], { input, encoding: 'utf8' });
  assert.strictEqual(run(['-'], 'Options -Indexes\n').status, 0);
  assert.strictEqual(run(['-'], 'Nonsense 1\n').status, 1);
  assert.strictEqual(run(['/no/such/file']).status, 2);
  assert.strictEqual(run(['--host']).status, 2);
  assert.strictEqual(JSON.parse(run(['--json', '-'], 'Nonsense 1\n').stdout)[0].results[0].line, 1);
});
