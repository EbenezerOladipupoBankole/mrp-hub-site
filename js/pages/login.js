/* Sign in, plus the demo account list (demo mode only). */
(function () {
  var H = window.Hub, esc = H.esc;
  function next() { var n = H.param('next') || ''; return /^\/[a-z0-9-]+\.html(\?[\w=&%.-]*)?$/i.test(n) ? n : '/dashboard.html'; }
  H.boot(function (s) {
    if (s.user) { H.$('#auth-msg').innerHTML = '<div class="msg ok">You are signed in as ' + esc(s.user.email) + '. <a href="/dashboard.html">Go to your dashboard</a>.</div>'; }
    var f = H.$('#signin-form');
    f.onsubmit = function (e) {
      e.preventDefault();
      var email = f.email.value.trim(), pw = f.password.value;
      if (!email || !pw) { H.msg(H.$('#auth-msg'), 'Enter your email and password.', 'err'); return; }
      var b = H.$('button[type=submit]', f); b.disabled = true;
      H.post('/api/auth/login', { email: email, password: pw }).then(function () { location.href = next(); },
        function (err) { H.msg(H.$('#auth-msg'), err.message, 'err'); b.disabled = false; });
    };
    if (!s.demoMode) return;
    return H.get('/api/demo/accounts').then(function (list) {
      var box = H.$('#demo-accounts'); box.classList.remove('hidden');
      box.innerHTML = '<h2 style="margin-top:0;font-size:1.15rem">Demo accounts</h2><p class="muted">Fictional accounts for the demonstration. Each opens a fresh session with that role\'s permissions. Password for all: <code>demo1234</code>.</p>' +
        '<div class="actions">' + list.map(function (a) { return '<button type="button" class="secondary" data-id="' + esc(a.id) + '">' + esc(a.label) + '</button>'; }).join('') + '</div>';
      box.onclick = function (e) {
        var b = e.target.closest('button[data-id]'); if (!b) return;
        H.post('/api/demo/switch', { userId: b.getAttribute('data-id') }).then(function () { location.href = next(); }, function (err) { H.msg(H.$('#auth-msg'), err.message, 'err'); });
      };
    });
  });
})();
