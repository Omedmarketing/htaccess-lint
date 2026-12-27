# htaccess-lint

Finds the lines in a `.htaccess` file that make Apache answer with a 500 error, before you upload it.

On shared hosting one refused line takes the whole site down, and the error log only shows the first one. This tool lists them all, with the line number and what to use instead.

**Use it in the browser:** https://omedmarketing.github.io/htaccess-lint/ (nothing is uploaded)

## Command line

Needs Node.js 18 or newer. No dependencies.

```
git clone https://github.com/Omedmarketing/htaccess-lint.git
node htaccess-lint/bin/htaccess-lint.js path/to/.htaccess
```

Example:

```
$ node bin/htaccess-lint.js --host mijndomein .htaccess
.htaccess:3: error: ExpiresActive is refused by mijndomein.nl (Plesk web hosting), last seen 2026-10-30. <IfModule> does not prevent this: it only checks whether the module is loaded, not whether you may use it.
    Use a Cache-Control header instead: Header set Cache-Control "max-age=..." inside <FilesMatch>.
```

| Option | Meaning |
| --- | --- |
| `--host <name>` | Also apply the known limits of a hosting company |
| `--allow-override <value>` | What your server allows, for example `"FileInfo Indexes"` |
| `--json` | Print the result as JSON |

The exit code is 0 without errors, 1 with errors and 2 when it could not run, so it works in a deploy script.

## What it checks

- Directives that are never allowed in `.htaccess`, such as `RewriteMap` or `<Directory>`
- Directives your host refuses, through `--host` or `--allow-override`
- Misspelled directives, with a suggestion
- Sections that are not closed or do not match
- `Options` that mix values with and without a sign, wrong `RewriteRule` flags, wrong On/Off values
- A byte order mark at the start of the file
- `php_value` and `php_flag`, which fail under PHP-FPM (warning)
- Old Apache 2.2 access rules (warning)

It does not check regular expressions, whether a redirect loops, or whether a module is loaded on your server. A clean result is therefore no guarantee.

## Hosting profiles

A profile lists directives that a hosting company refuses on top of Apache's own rules. There is one so far:

| Name | Host | Last seen |
| --- | --- | --- |
| `mijndomein` | mijndomein.nl, Plesk web hosting | 2026-10-30 |

Profiles come from what users ran into, not from the hosting companies, and they can go out of date. Does your host refuse something? Open an issue with the line from your error log (`... not allowed here`), or add it to `src/profiles.js`.

## Use it in code

```js
const { lint } = require('./src/lint.js');
lint('RewriteEngin On');
// [{ line: 1, severity: 'error', rule: 'unknown', directive: 'RewriteEngin', message: '...', hint: 'Did you mean RewriteEngine?' }]
```

## Tests

`npm test` runs the unit tests. `npm run test:apache` runs the same cases on a real Apache (Debian or Ubuntu with `apache2` installed) and checks that it answers 500 exactly when the linter reports an error.

The directive list in `src/directives.js` is generated from `apache2 -L`.

## License

MIT
