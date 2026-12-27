#!/usr/bin/env node
'use strict';
// Runs every case on a real Apache and checks that it answers 500 exactly when the linter reports an error.
// Needs apache2 as installed on Debian or Ubuntu. Run with: npm run test:apache
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const cases = require('./cases.js');
const { profiles } = require('../src/lint.js');

const COMMON = ['RewriteEngine', 'RewriteCond', 'RewriteRule', 'RewriteBase', 'ErrorDocument', 'Header', 'AddType', 'SetEnv',
  'AddOutputFilterByType', 'ExpiresActive', 'ExpiresByType', 'ExpiresDefault', 'AddDefaultCharset', 'DirectoryIndex'];
const PORT = 18080;
const MODS = '/usr/lib/apache2/modules';
const mods = ['mpm_event', 'authn_core', 'authz_core', 'authz_host', 'access_compat', 'alias', 'dir', 'env', 'mime', 'filter', 'deflate', 'headers', 'expires', 'rewrite', 'setenvif', 'autoindex'];

const get = (url) => new Promise((resolve, reject) => {
  http.get(url, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
});

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'htaccess-lint-'));
  fs.chmodSync(dir, 0o755);
  let conf = mods.map((m) => `LoadModule ${m}_module ${MODS}/mod_${m}.so`).join('\n');
  conf += `\nServerName localhost\nListen 127.0.0.1:${PORT}\nPidFile ${dir}/pid\nErrorLog ${dir}/error.log\nTypesConfig /etc/mime.types\nDocumentRoot ${dir}\n`;
  if (process.getuid() === 0) conf += 'User www-data\nGroup www-data\n';
  cases.forEach((c, i) => {
    const d = path.join(dir, `c${i}`);
    fs.mkdirSync(d);
    fs.writeFileSync(path.join(d, 'index.html'), 'ok');
    fs.writeFileSync(path.join(d, '.htaccess'), c.text);
    let override = `AllowOverride ${c.allowOverride || 'All'}`;
    if (c.host) {
      const deny = profiles[c.host].deny;
      // Apache accepts at most 64 names here, so list the common ones minus what the host refuses.
      const list = COMMON.filter((k) => !deny.includes(k));
      override = `AllowOverride AuthConfig Limit Options\nAllowOverrideList ${list.join(' ')}`;
    }
    conf += `<Directory ${d}>\nOptions FollowSymLinks\nRequire all granted\n${override}\n</Directory>\n`;
  });
  fs.writeFileSync(path.join(dir, 'httpd.conf'), conf);

  const server = spawn('apache2', ['-f', path.join(dir, 'httpd.conf'), '-DFOREGROUND'], { stdio: 'inherit' });
  let bad = 0;
  try {
    for (let n = 0; ; n++) {
      try { await get(`http://127.0.0.1:${PORT}/`); break; } catch (e) {
        if (n > 50) throw e;
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    for (let i = 0; i < cases.length; i++) {
      const status = await get(`http://127.0.0.1:${PORT}/c${i}/index.html`);
      const ok = (status === 500) === (cases[i].errors.length > 0);
      if (!ok) bad++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${status} ${cases[i].name}`);
    }
    if (bad) console.log(fs.readFileSync(path.join(dir, 'error.log'), 'utf8'));
  } finally {
    server.kill('SIGTERM');
    await new Promise((r) => server.on('exit', r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
