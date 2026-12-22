/* Intern progress: modules, quizzes, attendance, submissions, plus programme-specific trackers. */
(function () {
  var H = window.Hub, L = window.Learn, esc = H.esc;
  H.boot(function (s) {
    return L.load(s, H.$('#enrol-picker')).then(function (ctx) {
      var e = ctx.enrolment, m = ctx.programme.metrics || {}, prog = ctx.progress;
      return Promise.all([H.get('/api/me/attendance?enrolmentId=' + e.id), H.get('/api/me/assignments?enrolmentId=' + e.id), H.get('/api/content')]).then(function (r) {
        var att = r[0], asg = r[1], content = r[2], sum = L.summary(prog, ctx.weeks);
        var subs = asg.filter(function (a) { return a.submissions.length; });
        var accepted = asg.filter(function (a) { return a.submissions[0] && a.submissions[0].officialStatus === 'accepted'; }).length;
        var html = L.readOnlyNote(ctx) + '<p class="muted">' + esc(ctx.programme.name) + ' · ' + esc(ctx.cohort.name) + '</p><div class="stats">' +
          (m.modules !== false ? '<div class="card"><div class="stat">' + sum.complete + '/' + ctx.weeks.length + '</div><div class="k">Weeks completed</div></div>' : '') +
          (m.quizzes && sum.quizPct !== null ? '<div class="card"><div class="stat">' + sum.quizPct + '%</div><div class="k">Average quiz score</div></div>' : '') +
          (m.attendance !== false ? '<div class="card"><div class="stat">' + (att.stats.pct === null ? '–' : att.stats.pct + '%') + '</div><div class="k">Attendance (' + att.stats.present + ' of ' + att.stats.counted + ' sessions)</div></div>' : '') +
          '<div class="card"><div class="stat">' + subs.length + '/' + asg.length + '</div><div class="k">Assignments submitted</div></div>' +
          '<div class="card"><div class="stat">' + accepted + '</div><div class="k">Accepted by Instructor</div></div></div>';
        if (m.attendance !== false) html += '<h2>Attendance</h2>' + H.table([{ label: 'Date', render: function (x) { return H.fmtDate(x.date); } }, { label: 'Session', key: 'courseName' }, { label: 'Status', render: function (x) { return H.status(x.status); } }], att.rows, { empty: 'No attendance recorded yet.' });
        if (m.milestoneTests && (e.programme.tests || []).length) html += '<h2>Milestone tests</h2><ul>' + e.programme.tests.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul><p class="muted">Your TA records results; ask them if you have questions.</p>';
        if (m.certifications && (e.programme.certifications || []).length) {
          html += '<h2>Certification tracker</h2>' + H.table([{ label: 'Certification', key: 'name' }, { label: 'Status', render: function (x) {
            return ctx.writable ? '<select data-cert="' + esc(x.name) + '" aria-label="Status for ' + esc(x.name) + '">' + H.options(['', 'Not started', 'In progress', 'Passed'], x.v, null, function (o) { return o || 'Choose…'; }) + '</select>' : esc(x.v || 'Not started');
          } }], e.programme.certifications.map(function (n) { return { name: n, v: (prog.certs || {})[n] || '' }; }));
        }
        if (m.typingWpm) {
          var wpm = prog.wpm || [];
          html += '<h2 id="typing">Typing speed tracker</h2><p>Take a test at ' + H.linkHtml('the typing test website', content.typingTestUrl) + ', then save your words per minute.</p>' +
            (ctx.writable ? '<form class="row" id="wpm-form"><label for="wpm" class="muted" style="margin:0">Words per minute</label><input id="wpm" type="number" min="1" max="250" style="width:8em"> <button type="submit">Save score</button></form>' : '') +
            '<p id="scores">' + (wpm.length ? 'Your scores: ' + wpm.map(function (x) { return x.wpm + ' WPM (' + H.fmtDate(x.date) + ')'; }).join(', ') : 'No scores yet.') + '</p>';
        }
        H.$('#progress').innerHTML = html;
        H.$$('[data-cert]').forEach(function (sel) { sel.onchange = function () { prog.certs = prog.certs || {}; prog.certs[sel.getAttribute('data-cert')] = sel.value; L.saveProgress(ctx, true).then(function () { H.toast('Saved.'); }); }; });
        var wf = H.$('#wpm-form');
        if (wf) wf.onsubmit = function (ev) {
          ev.preventDefault(); var v = +H.$('#wpm').value;
          if (!(v >= 1 && v <= 250)) { H.toast('Enter a number between 1 and 250.', 'err'); return; }
          prog.wpm = (prog.wpm || []).concat([{ wpm: v, date: H.today() }]);
          L.saveProgress(ctx, true).then(function () { location.reload(); });
        };
      });
    });
  }, { auth: ['intern'] });
})();
