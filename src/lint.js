(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./directives.js'), require('./profiles.js'));
  } else {
    root.HtaccessLint = factory(root.HtaccessLintDirectives, root.HtaccessLintProfiles);
  }
})(typeof self !== 'undefined' ? self : this, function (directives, profiles) {
  'use strict';

  var CLASSES = ['All', 'AuthConfig', 'FileInfo', 'Indexes', 'Limit', 'None', 'Options'];
  var ON_OFF = ['rewriteengine', 'expiresactive', 'directoryslash'];
  var PHP = { php_value: 1, php_flag: 1 };
  var PHP_ADMIN = { php_admin_value: 1, php_admin_flag: 1 };

  // What to do instead when a directive is refused.
  var HINTS = {
    setenv: 'Set the value in your application config, or try SetEnvIf if the host allows it.',
    addoutputfilterbytype: 'Remove it. Many hosts already compress at server level; check for a Content-Encoding response header.',
    expiresactive: 'Use a Cache-Control header instead: Header set Cache-Control "max-age=..." inside <FilesMatch>.',
    expiresbytype: 'Use a Cache-Control header instead: Header set Cache-Control "max-age=..." inside <FilesMatch>.',
    expiresdefault: 'Use a Cache-Control header instead: Header set Cache-Control "max-age=...".',
    adddefaultcharset: 'Send the charset from PHP, or use AddType, e.g. AddType "text/html; charset=UTF-8" .html',
    rewritemap: 'RewriteMap must be defined in the server or virtual host config.',
    proxypass: 'Use a RewriteRule with the [P] flag if the host has mod_proxy enabled.',
    '<directory': 'Put a separate .htaccess file in that directory.',
    '<location': 'Use <Files>, <FilesMatch> or <If> instead.'
  };

  var byLower = {};
  Object.keys(directives).forEach(function (k) { byLower[k.toLowerCase()] = k; });

  function distance(a, b) {
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var row = [i];
      for (j = 1; j <= b.length; j++) {
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = row;
    }
    return prev[b.length];
  }

  function suggest(name) {
    var best = null, score = 3;
    Object.keys(byLower).forEach(function (k) {
      if (Math.abs(k.length - name.length) > 2) return;
      var d = distance(name, k);
      if (d < score) { score = d; best = byLower[k]; }
    });
    return best;
  }

  // Joins lines ending in a backslash, the way Apache does.
  function logicalLines(text) {
    var raw = text.split(/\r\n|\n|\r/), out = [];
    for (var i = 0; i < raw.length; i++) {
      var start = i, line = raw[i];
      while (/\\$/.test(line) && i + 1 < raw.length) line = line.slice(0, -1) + raw[++i];
      out.push({ line: start + 1, text: line.trim() });
    }
    return out;
  }

  function parseAllowOverride(value) {
    var classes = {}, list = {};
    String(value).split(/[\s,]+/).filter(Boolean).forEach(function (w) {
      var name = w.split('=')[0], hit = null;
      CLASSES.forEach(function (c) { if (c.toLowerCase() === name.toLowerCase()) hit = c; });
      if (hit) classes[hit] = true;
      else if (byLower[name.toLowerCase()]) list[name.toLowerCase()] = true;
      else throw new Error('Unknown AllowOverride value: ' + w);
    });
    return { classes: classes, list: list };
  }

  /**
   * @param {string} text contents of a .htaccess file
   * @param {{host?: string, allowOverride?: string}} [options]
   * @returns {{line: number, severity: 'error'|'warning', rule: string, directive: string, message: string, hint?: string}[]}
   */
  function lint(text, options) {
    options = options || {};
    var found = [], stack = [], host = null, deny = {}, allow = null;
    if (options.host) {
      if (!Object.prototype.hasOwnProperty.call(profiles, options.host)) throw new Error('Unknown host profile: ' + options.host);
      host = profiles[options.host];
      host.deny.forEach(function (d) { deny[d.toLowerCase()] = true; });
    }
    if (options.allowOverride) allow = parseAllowOverride(options.allowOverride);

    function add(line, severity, rule, directive, message, hint) {
      var item = { line: line, severity: severity, rule: rule, directive: directive, message: message };
      if (hint) item.hint = hint;
      found.push(item);
    }

    if (text[0] === '\uFEFF') {
      add(1, 'error', 'bom', '', 'The file starts with an invisible byte order mark (BOM), which Apache reads as part of the first line.', 'Save the file as "UTF-8" instead of "UTF-8 with BOM".');
      text = text.slice(1);
    }

    logicalLines(text).forEach(function (l) {
      if (!l.text || l.text[0] === '#') return;

      var close = /^<\/([^\s>]+)\s*>/.exec(l.text);
      if (close) {
        var top = stack.pop();
        if (!top) add(l.line, 'error', 'section', '</' + close[1] + '>', '</' + close[1] + '> closes a section that was never opened.');
        else if (top.name.toLowerCase() !== close[1].toLowerCase()) {
          add(l.line, 'error', 'section', '</' + close[1] + '>', '</' + close[1] + '> does not match <' + top.name + '> opened on line ' + top.line + '.');
        }
        return;
      }

      var open = /^<([^\s>]+)/.exec(l.text);
      var word = open ? '<' + open[1] : l.text.split(/\s+/)[0];
      var key = word.toLowerCase();
      var args = l.text.slice(word.length).trim();
      var shown = open ? word + '>' : word;
      var guard = stack.some(function (s) { return /^(ifmodule|ifdefine|ifversion|ifdirective|iffile)$/i.test(s.name); });
      if (open) {
        if (!/>$/.test(l.text)) add(l.line, 'error', 'section', shown, 'The opening tag ' + word + ' is missing its closing ">".');
        stack.push({ name: open[1], line: l.line });
      }

      if (PHP[key]) {
        add(l.line, 'warning', 'php', word, word + ' only works when PHP runs as an Apache module. With PHP-FPM or FastCGI it causes a 500 error.', 'Put the setting in a .user.ini file.');
        return;
      }
      if (PHP_ADMIN[key]) {
        add(l.line, 'error', 'context', word, word + ' is never allowed in .htaccess.', 'It belongs in the server config.');
        return;
      }

      var known = byLower[key];
      if (!known) {
        var near = suggest(key);
        add(l.line, guard ? 'warning' : 'error', 'unknown', shown,
          shown + ' is not a directive in Apache 2.4' + (guard ? '. It only matters if the surrounding condition is true.' : ', unless a third-party module adds it.'),
          near ? 'Did you mean ' + near + (near[0] === '<' ? '>' : '') + '?' : undefined);
        return;
      }

      var cls = directives[known][1];
      var note = guard ? ' <IfModule> does not prevent this: it only checks whether the module is loaded, not whether you may use it.' : '';
      if (!cls) {
        add(l.line, 'error', 'context', shown, shown + ' is never allowed in .htaccess, only in the server config.' + note, HINTS[key]);
        return;
      }
      if (deny[key]) {
        add(l.line, 'error', 'host', shown, shown + ' is refused by ' + host.label + ', last seen ' + host.observed + '.' + note, HINTS[key]);
        return;
      }
      if (allow && !allow.list[key] && !allow.classes.All) {
        var ok = cls === 'All'
          ? Object.keys(allow.classes).some(function (c) { return c !== 'None'; })
          : cls.split('|').some(function (c) { return allow.classes[c]; });
        if (!ok) {
          add(l.line, 'error', 'override', shown, shown + (cls === 'All'
            ? ' is not allowed when AllowOverride is None.'
            : ' needs AllowOverride ' + cls.replace('|', ' or ') + '.') + note, HINTS[key]);
          return;
        }
      }

      if (ON_OFF.indexOf(key) !== -1 && !/^"?(on|off)"?(\s|$)/i.test(args)) {
        add(l.line, 'error', 'argument', word, word + ' must be On or Off, found "' + args + '".');
      }
      if (key === 'options') {
        var words = args.split(/\s+/).filter(Boolean);
        var signed = words.filter(function (w) { return /^[+-]/.test(w); }).length;
        if (signed && signed !== words.length) {
          add(l.line, 'error', 'argument', word, 'Options mixes values with and without + or -.', 'Give every value a + or -, or none of them.');
        }
      }
      var parts = key === 'rewriterule' ? args.match(/"(?:\\.|[^"\\])*"|\S+/g) || [] : [];
      if (parts[2] && !/^"?\[.*\]"?$/.test(parts[2])) {
        add(l.line, 'error', 'argument', word, 'The flags of this RewriteRule must be one [block] without spaces.', 'For example [R=301,L].');
      }
      if (key === 'order' || key === 'allow' || key === 'deny' || key === 'satisfy') {
        add(l.line, 'warning', 'deprecated', word, word + ' is Apache 2.2 syntax and needs mod_access_compat.', 'Use Require all granted or Require all denied.');
      }
    });

    stack.forEach(function (s) {
      add(s.line, 'error', 'section', '<' + s.name + '>', '<' + s.name + '> is never closed.');
    });
    return found.sort(function (a, b) { return a.line - b.line; });
  }

  return { lint: lint, profiles: profiles };
});
