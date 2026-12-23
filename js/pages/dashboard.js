/* Role-aware dashboard. */
(function () {
  var H = window.Hub, esc = H.esc;
  function card(href, title, text) { return '<a class="card" href="' + href + '"><span>' + title + '</span>' + (text ? '<div class="muted" style="font-weight:400">' + text + '</div>' : '') + '</a>'; }
  function stat(k, v, href) { return '<div class="card"><div class="stat">' + esc(v) + '</div><div class="k">' + (href ? '<a href="' + href + '">' + esc(k) + '</a>' : esc(k)) + '</div></div>'; }
  function weekOf(c) { if (!c.startDate) return null; return Math.floor((Date.now() - Date.parse(c.startDate + 'T00:00:00Z')) / (7 * 864e5)) + 1; }

  function applicant(s, el) {
    return H.get('/api/me/admissions').then(function (list) {
      el.innerHTML = '<h1 class="page-title">Welcome, ' + esc(s.user.name) + '</h1>' +
        '<p class="note">Your account does not yet give access to an internship. Access starts once a Coordinator approves your admission.</p>' +
        '<h2>My admissions</h2>' + H.table([
          { label: 'Programme', key: 'programmeName' }, { label: 'Cohort', render: function (a) { return esc(a.placementCohortName || a.cohortName); } },
          { label: 'Registered', render: function (a) { return H.fmtDate(a.registeredAt); } }, { label: 'Status', render: function (a) { return H.status(a.status) + (a.reason && a.status === 'rejected' ? '<div class="muted">' + esc(a.reason) + '</div>' : ''); } },
          { label: '', render: function (a) { return a.status === 'pending' ? '<button type="button" class="secondary" data-withdraw="' + esc(a.id) + '">Withdraw</button>' : ''; } }
        ], list, { empty: 'You have no admission requests. Use the link in your invitation email to register for a programme.' });
      el.onclick = function (e) {
        var id = e.target.getAttribute && e.target.getAttribute('data-withdraw'); if (!id) return;
        H.confirmDialog({ title: 'Withdraw your admission request?', body: 'You will need a new invitation to apply again.', confirm: 'Withdraw', danger: true }).then(function (r) {
          if (r.ok) H.post('/api/admissions/' + id + '/withdraw').then(function () { H.toast('Withdrawn.'); applicant(s, el); }, function (err) { H.toast(err.message, 'err'); });
        });
      };
    });
  }

  function intern(s, el) {
    return H.get('/api/me/enrolments').then(function (enrols) {
      var active = enrols.filter(function (e) { return e.status === 'active'; });
      return Promise.all(active.map(function (e) { return H.get('/api/me/assignments?enrolmentId=' + e.id); })).then(function (asgs) {
        var html = '<h1 class="page-title">Welcome back, ' + esc(s.user.name.split(' ')[0]) + '</h1>';
        if (s.pendingAdmissions) html += '<p class="note">You also have ' + s.pendingAdmissions + ' admission request(s) waiting for a decision.</p>';
        html += '<h2>My enrolments</h2><div class="programme-grid">' + enrols.map(function (e) {
          var wk = weekOf(e.cohort);
          return '<div class="card"><div class="row" style="justify-content:space-between"><strong>' + esc(e.programme.name) + '</strong>' + H.status(e.status) + '</div>' +
            '<div class="muted">' + esc(e.cohort.name) + ' · ' + H.label(e.cohort.status) + '</div>' +
            '<div class="muted">' + H.fmtDate(e.cohort.startDate) + ' – ' + H.fmtDate(e.cohort.endDate) + (e.status === 'active' && wk > 0 ? ' · Week ' + wk : '') + '</div>' +
            (e.status === 'active' ? '<p class="actions" style="margin:.6em 0 0"><a class="btn secondary" href="/learning.html?enrolment=' + e.id + '">Learning</a><a class="btn secondary" href="/assignments.html?enrolment=' + e.id + '">Assignments</a><a class="btn secondary" href="/schedule.html?enrolment=' + e.id + '">Schedule</a></p>' :
              '<p class="muted">' + (e.status === 'suspended' ? 'Your access is suspended. Contact your Coordinator.' : 'Read-only: ' + H.label(e.status) + '.') + '</p>') + '</div>';
        }).join('') + '</div>';
        var due = [], fb = [], t = H.today();
        asgs.forEach(function (list, i) {
          list.forEach(function (a) {
            var last = a.submissions[0];
            if (!last && a.published.dueDate) due.push({ e: active[i], a: a });
            if (last && last.reviews.length) fb.push({ e: active[i], a: a, s: last, r: last.reviews[last.reviews.length - 1] });
          });
        });
        due.sort(function (x, y) { return x.a.published.dueDate < y.a.published.dueDate ? -1 : 1; });
        var upcoming = due.filter(function (x) { return x.a.published.dueDate >= t; }).slice(0, 5), overdue = due.filter(function (x) { return x.a.published.dueDate < t; });
        html += '<h2>Coming up</h2>' + H.table([{ label: 'Due', render: function (x) { return H.fmtDate(x.a.published.dueDate); } }, { label: 'Assignment', render: function (x) { return esc(x.a.published.title) + '<div class="muted">' + esc(x.a.courseName) + ' · ' + esc(x.e.programme.name) + '</div>'; } },
          { label: '', render: function (x) { return '<a href="/assignments.html?enrolment=' + x.e.id + '#a-' + x.a.id + '">Submit</a>'; } }], upcoming, { empty: 'Nothing due soon.' });
        if (overdue.length) html += '<p class="msg err">' + overdue.length + ' assignment(s) are past their due date without a submission. <a href="/assignments.html">Open assignments</a>.</p>';
        fb.sort(function (x, y) { return x.r.createdAt < y.r.createdAt ? 1 : -1; });
        html += '<h2>Latest feedback</h2>' + H.table([{ label: 'Assignment', render: function (x) { return esc(x.a.published.title); } }, { label: 'From', render: function (x) { return esc(x.r.reviewerName) + ' <span class="muted">(' + (x.r.role === 'ta' ? 'TA' : 'Instructor') + ')</span>'; } },
          { label: 'Status', render: function (x) { return H.status(x.s.officialStatus); } }, { label: 'When', render: function (x) { return H.fmtDate(x.r.createdAt); } }], fb.slice(0, 5), { empty: 'No feedback yet.' });
        el.innerHTML = html;
      });
    });
  }

  function staff(s, el) {
    var power = H.isPower(s);
    var reqs = [H.get('/api/scope'), H.get('/api/overview')];
    if (power) reqs.push(H.get('/api/admissions?status=pending'), H.get('/api/approvals'));
    return Promise.all(reqs).then(function (r) {
      var scope = r[0], ov = r[1].rows, html = '<h1 class="page-title">' + esc(H.ROLE[s.role]) + ' dashboard</h1><p class="muted">Signed in as ' + esc(s.user.name) + '.' +
        (s.role === 'coordinator' ? ' Your programmes: ' + esc(scope.programmes.map(function (p) { return p.name; }).join(', ')) + '.' : '') + '</p>';
      var active = scope.cohorts.filter(function (c) { return c.status === 'active'; });
      var follow = ov.filter(function (x) { return x.followUp.length && !x.readOnly; });
      html += '<div class="stats">';
      if (power) html += stat('Pending admissions', r[2].length, '/admissions.html#queue') + stat('Proposals to approve', r[3].length, '/approvals.html');
      html += stat('Active cohorts', active.length, power ? '/manage.html' : null) + stat(s.role === 'ta' ? 'My assigned interns' : 'Interns in scope', ov.filter(function (x) { return !x.readOnly; }).length) +
        stat('Awaiting ' + (s.role === 'instructor' ? 'my decision' : 'TA review'), ov.reduce(function (n, x) { return n + (s.role === 'instructor' ? x.awaitingDecision : x.awaitingTa); }, 0), '/reviews.html') +
        stat('Need follow-up', follow.length, s.role === 'ta' ? '/ta.html' : null) + '</div>';
      html += '<h2>Quick links</h2><div class="grid">';
      if (power) html += card('/admissions.html', 'Invite and admit', 'Individual and bulk invitations, admission queue') + card('/manage.html', 'Programmes and cohorts', 'Lifecycle, roster, TA and Instructor staffing') +
        card('/approvals.html', 'Assignment approvals', 'Compare versions, approve and publish') + card('/reports.html', 'Reports', 'Pipeline, submissions, attendance, progress') + card('/people.html', 'People', s.role === 'admin' ? 'Staff roles and access' : 'Interns and staff in scope');
      if (s.role === 'ta') html += card('/ta.html', 'My assigned interns', 'Roster, attendance, follow-up') + card('/reviews.html', 'Review queue', 'Leave feedback on submissions');
      if (s.role === 'instructor') html += card('/instructor.html', 'My courses', 'Assignment drafts and proposals') + card('/reviews.html', 'Submissions', 'All interns in my courses');
      html += card('/attendance.html', 'Attendance', 'Record and review attendance') + '</div>';
      if (follow.length) html += '<h2>Interns needing follow-up</h2>' + H.table([{ label: 'Intern', key: 'name' }, { label: 'Cohort', key: 'cohortName' }, { label: 'Why', render: function (x) { return esc(x.followUp.join('; ')); } }], follow.slice(0, 10));
      el.innerHTML = html;
    });
  }

  H.boot(function (s) {
    var el = H.$('#dash');
    if (s.role === 'applicant') return applicant(s, el);
    if (s.role === 'intern') return intern(s, el);
    return staff(s, el);
  }, { auth: true });
})();
