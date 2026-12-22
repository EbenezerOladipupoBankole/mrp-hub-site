/* Accept an invitation: register (new account) or confirm while signed in (existing account). */
(function () {
  var H = window.Hub, esc = H.esc;
  H.boot(function (s) {
    var box = H.$('#invite'), token = H.param('token') || '';
    function fail(text) { box.innerHTML = '<h1 style="font-size:1.4rem;margin-top:0">Invitation</h1><div class="msg err" role="alert">' + esc(text) + '</div><p><a href="/">Go to the home page</a></p>'; }
    if (!token) return fail('This page needs the personal link from your invitation email.');
    return H.get('/api/invitations/lookup?token=' + encodeURIComponent(token)).then(function (inv) {
      var what = inv.kind === 'staff' ? 'the MRP Internship Hub staff (' + esc(H.ROLE[inv.role] || inv.role) + ')' : '<strong>' + esc(inv.programme.name) + '</strong>' + (inv.cohort ? ', ' + esc(inv.cohort.name) : '');
      var head = '<h1 style="font-size:1.4rem;margin-top:0">You are invited</h1><p>This invitation is for <strong>' + esc(inv.email) + '</strong> to join ' + what + '.</p>';
      if (inv.status !== 'sent') {
        var why = { accepted: 'This invitation has already been used. Sign in to continue.', revoked: 'This invitation was withdrawn. Ask the Internship team for a new one.', expired: 'This invitation has expired. Ask the Internship team to send a new one.', failed: 'This invitation is not active. Ask the Internship team to resend it.' };
        box.innerHTML = head + '<div class="msg err">' + esc(why[inv.status] || 'This invitation cannot be used.') + '</div><p><a class="btn" href="/login.html">Sign in</a></p>'; return;
      }
      var note = inv.kind === 'staff' ? '' : '<p class="note">After you register, your account waits for an admission decision. You get access to the programme once a Coordinator approves it.</p>';
      if (inv.accountExists) {
        if (s.user && s.user.email === inv.email) {
          box.innerHTML = head + note + '<div id="inv-msg"></div><p><button type="button" id="accept">Accept invitation</button></p>';
          H.$('#accept').onclick = function () { accept({ token: token }); };
        } else {
          box.innerHTML = head + '<p>An account already exists for this address. ' + (s.user ? 'You are signed in as ' + esc(s.user.email) + '. Sign out, then ' : '') +
            '<a href="/login.html?next=' + encodeURIComponent('/invite.html?token=' + token) + '">sign in as ' + esc(inv.email) + '</a> and open this link again.</p>';
        }
        return;
      }
      if (s.user) { box.innerHTML = head + '<div class="msg err">You are signed in as ' + esc(s.user.email) + '. Sign out first to register ' + esc(inv.email) + '.</div>'; return; }
      box.innerHTML = head + note + '<form id="reg" novalidate><div class="field"><label for="r-name">Full name</label><input id="r-name" name="name" autocomplete="name" required maxlength="120"></div>' +
        '<div class="field"><label for="r-email">Email</label><input id="r-email" value="' + esc(inv.email) + '" disabled></div>' +
        '<div class="field"><label for="r-pw">Choose a password (at least 8 characters)</label><input id="r-pw" name="password" type="password" autocomplete="new-password" minlength="8" required></div>' +
        '<div class="field"><label for="r-pw2">Repeat the password</label><input id="r-pw2" name="password2" type="password" autocomplete="new-password" required></div>' +
        '<div id="inv-msg" aria-live="polite"></div><p><button type="submit">Create account and accept</button></p></form>';
      H.$('#reg').onsubmit = function (e) {
        e.preventDefault(); var f = e.currentTarget;
        if (!f.name.value.trim()) return H.msg(H.$('#inv-msg'), 'Enter your full name.', 'err');
        if (f.password.value.length < 8) return H.msg(H.$('#inv-msg'), 'Choose a password of at least 8 characters.', 'err');
        if (f.password.value !== f.password2.value) return H.msg(H.$('#inv-msg'), 'The two passwords do not match.', 'err');
        accept({ token: token, name: f.name.value.trim(), password: f.password.value });
      };
      function accept(body) {
        H.post('/api/invitations/accept', body).then(function (r) {
          box.innerHTML = '<h1 style="font-size:1.4rem;margin-top:0">' + (r.kind === 'staff' ? 'Welcome to the team' : 'Registration received') + '</h1>' +
            (r.kind === 'staff' ? '<p>Your staff account is ready.</p>' : '<p>Your registration is now <strong>pending admission</strong>. You will see a notification on your dashboard when a Coordinator has made a decision.</p>') +
            '<p><a class="btn" href="' + (r.session && r.session.user ? '/dashboard.html' : '/login.html') + '">Continue</a></p>';
        }, function (err) { H.msg(H.$('#inv-msg'), err.message, 'err'); });
      }
    }, function (e) { fail(e.message); });
  });
})();
