'use strict';
// Shared by the unit tests and by test/apache.js, which runs each case on a real Apache.
// `errors` = lines where an error is expected. Apache must answer 500 exactly when it is not empty.
const COMMON = 'RewriteEngine On\nRewriteCond %{HTTPS} off\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]\n';
module.exports = [
  { name: 'https redirect', text: COMMON, errors: [] },
  { name: 'headers, types and access rules', text: 'Options -Indexes\nErrorDocument 404 /404.html\nAddType image/webp .webp\nHeader set X-Test "1"\n<FilesMatch "\\.(sql|log)$">\n  Require all denied\n</FilesMatch>\n', errors: [] },
  { name: 'byte order mark', text: '\uFEFFOptions -Indexes\n', errors: [1] },
  { name: 'windows line endings', text: 'Options -Indexes\r\nRewriteEngine On\r\n', errors: [] },
  { name: 'line continuation', text: 'Header set X-Test \\\n "1"\nOptions -Indexes\n', errors: [] },
  { name: 'directive names ignore case', text: 'rewriteengine on\n<files "x">\nrequire all denied\n</FILES>\n', errors: [] },
  { name: 'typo', text: 'RewriteEngin On\n', errors: [1] },
  { name: 'unknown directive inside a false IfModule', text: '<IfModule mod_nothere.c>\nFooBar 1\n</IfModule>\n', errors: [] },
  { name: 'server-only directive', text: 'Options -Indexes\nRewriteMap m txt:/tmp/m\n', errors: [2] },
  { name: 'Directory section', text: '<Directory "/x">\nOptions -Indexes\n</Directory>\n', errors: [1] },
  { name: 'server-only directive inside IfModule', text: '<IfModule mod_rewrite.c>\nRewriteMap m txt:/tmp/m\n</IfModule>\n', errors: [2] },
  { name: 'section never closed', text: '<FilesMatch "x">\nRequire all denied\n', errors: [1] },
  { name: 'closing tag without opening tag', text: 'Options -Indexes\n</IfModule>\n', errors: [2] },
  { name: 'mismatched closing tag', text: '<Files "x">\nRequire all denied\n</FilesMatch>\n', errors: [3] },
  { name: 'opening tag without >', text: '<Files "x"\nRequire all denied\n</Files>\n', errors: [1] },
  { name: 'comment at end of line', text: 'RewriteEngine On # turn it on\n', errors: [] },
  { name: 'RewriteEngine with a wrong value', text: 'RewriteEngine Yes\n', errors: [1] },
  { name: 'quoted RewriteRule with spaces', text: 'RewriteEngine On\nRewriteRule "^a b$" "/c d" [L,NC]\n', errors: [] },
  { name: 'Options mixing signs', text: 'Options -Indexes FollowSymLinks\n', errors: [1] },
  { name: 'RewriteRule flags with a space', text: 'RewriteEngine On\nRewriteRule ^a$ /b [R=301, L]\n', errors: [2] },
  { name: 'AllowOverride FileInfo refuses Expires', allowOverride: 'FileInfo', text: 'SetEnv A 1\n<IfModule mod_expires.c>\nExpiresActive On\n</IfModule>\n', errors: [3] },
  { name: 'AllowOverride FileInfo Indexes accepts Expires', allowOverride: 'FileInfo Indexes', text: 'SetEnv A 1\nExpiresActive On\n', errors: [] },
  { name: 'AllowOverride AuthConfig refuses Options', allowOverride: 'AuthConfig', text: 'Require all granted\nOptions -Indexes\n', errors: [2] },
  { name: 'mijndomein profile, compression', host: 'mijndomein', text: '<IfModule mod_filter.c>\nAddOutputFilterByType DEFLATE text/html\n</IfModule>\n', errors: [2] },
  { name: 'mijndomein profile, charset and environment', host: 'mijndomein', text: 'AddDefaultCharset UTF-8\nSetEnv A 1\n', errors: [1, 2] },
  { name: 'mijndomein profile, accepted lines', host: 'mijndomein', text: COMMON + 'Options -Indexes\nHeader set X-Test "1"\n', errors: [] }
];
