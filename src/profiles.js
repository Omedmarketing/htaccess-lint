// Hosting profiles: directives that a host is known to refuse, on top of Apache's own rules.
// Hosts change their config without notice, so every profile carries the date it was last seen.
(function (root, data) {
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.HtaccessLintProfiles = data;
})(typeof self !== 'undefined' ? self : this, {
  mijndomein: {
    label: 'mijndomein.nl (Plesk web hosting)',
    observed: '2026-10-30',
    deny: ['SetEnv', 'AddOutputFilterByType', 'ExpiresActive', 'ExpiresByType', 'ExpiresDefault', 'AddDefaultCharset']
  }
});
