#!/usr/bin/env node
'use strict';
const fs = require('fs');
const { lint, profiles } = require('../src/lint.js');

const HELP = `Usage: htaccess-lint [options] [file ...]

Checks .htaccess files for lines that make Apache answer with a 500 error.
Without a file it checks ./.htaccess. Use - to read from stdin.

Options:
  --host <name>             apply a hosting profile (${Object.keys(profiles).join(', ')})
  --allow-override <value>  what the server allows, e.g. "FileInfo Indexes"
  --json                    print the result as JSON
  -h, --help                show this help
  -v, --version             show the version

Exit code: 0 = no errors, 1 = errors found, 2 = could not run`;

function main(argv) {
  const files = [], options = {};
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { console.log(HELP); return 0; }
    if (a === '-v' || a === '--version') { console.log(require('../package.json').version); return 0; }
    if (a === '--json') json = true;
    else if (a === '--host' || a === '--allow-override') {
      if (argv[i + 1] === undefined) throw new Error(`${a} needs a value`);
      options[a === '--host' ? 'host' : 'allowOverride'] = argv[++i];
    } else if (a.startsWith('-') && a !== '-') throw new Error(`Unknown option: ${a}`);
    else files.push(a);
  }
  if (!files.length) files.push('.htaccess');

  let errors = 0;
  const report = files.map((file) => {
    const results = lint(fs.readFileSync(file === '-' ? 0 : file, 'utf8'), options);
    errors += results.filter((r) => r.severity === 'error').length;
    return { file, results };
  });
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    for (const { file, results } of report) {
      if (!results.length) console.log(`${file}: no problems found`);
      for (const r of results) {
        console.log(`${file}:${r.line}: ${r.severity}: ${r.message}`);
        if (r.hint) console.log(`    ${r.hint}`);
      }
    }
  }
  return errors ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  console.error(`htaccess-lint: ${e.message}`);
  process.exitCode = 2;
}
