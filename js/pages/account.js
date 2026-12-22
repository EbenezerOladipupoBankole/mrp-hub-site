/* Own account details and password change. */
(function () {
  var H = window.Hub, esc = H.esc;
  H.boot(function (s) {
    var el = H.$('#account');
    el.innerHTML = '<dl class="kv card"><dt>Name</dt><dd>' + esc(s.user.name) + '</dd><dt>Email</dt><dd>' + esc(s.user.email) + '</dd><dt>Role</dt><dd>' + esc(H.ROLE[s.role] || s.role) + '</dd></dl>' +
      '<h2>Change password</h2><form id="pw" class="card" novalidate><div class="field"><label for="pw-cur">Current password</label><input id="pw-cur" type="password" autocomplete="current-password" required></div>' +
      '<div class="field"><label for="pw-new">New password (at least 8 characters)</label><input id="pw-new" type="password" autocomplete="new-password" minlength="8" required></div>' +
      '<div id="pw-msg" aria-live="polite"></div><p><button type="submit">Change password</button></p></form>';
    H.$('#pw').onsubmit = function (e) {
      e.preventDefault();
      H.post('/api/auth/password', { current: H.$('#pw-cur').value, next: H.$('#pw-new').value }).then(function () { H.msg(H.$('#pw-msg'), 'Password changed.'); e.target.reset(); },
        function (err) { H.msg(H.$('#pw-msg'), err.message, 'err'); });
    };
  }, { auth: true });
})();
