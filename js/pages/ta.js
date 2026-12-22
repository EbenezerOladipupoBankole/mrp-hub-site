/* TA workspace: cohort selector and status filter above My Assigned Interns, plus the TA review queue. */
(function () {
  var H = window.Hub, esc = H.esc;
  H.boot(function () {
    return H.get('/api/scope').then(function (scope) {
      var el = H.$('#ta');
      el.innerHTML = '<p class="muted">You see only the interns assigned to you, in the cohorts where they are assigned. Archived and historical cohorts are read-only.</p>' +
        '<form class="toolbar" id="ta-filters"><div class="field"><label for="ta-status">Cohort status</label><select id="ta-status">' +
        H.options([['all', 'All'], ['active', 'Active'], ['planning', 'Planning'], ['historical', 'Historical'], ['archived', 'Archived']].map(function (o) { return { id: o[0], name: o[1] }; }), 'active') + '</select></div>' +
        '<div class="field"><label for="ta-cohort">Cohort</label><select id="ta-cohort"></select></div></form>' +
        '<h2 id="roster-title">My assigned interns</h2><div id="ta-roster"></div><h2>Waiting for my review</h2><div id="ta-queue"></div>';
      var statusSel = H.$('#ta-status'), cohortSel = H.$('#ta-cohort');
      function fillCohorts() {
        var st = statusSel.value, list = scope.cohorts.filter(function (c) { return st === 'all' || c.status === st; });
        cohortSel.innerHTML = H.options(list, '', 'id', function (c) { return c.programmeName + ' · ' + c.name + ' (' + H.label(c.status) + ')'; }, list.length ? 'All cohorts in this filter' : 'No cohorts with this status');
      }
      function load() {
        var st = statusSel.value, cid = cohortSel.value;
        return Promise.all([H.get('/api/overview?cohortStatus=' + st + (cid ? '&cohortId=' + cid : '')), H.get('/api/submissions?latest=1&status=needs_ta' + (cid ? '&cohortId=' + cid : ''))]).then(function (r) {
          var rows = r[0].rows, allowed = {};
          rows.forEach(function (x) { allowed[x.cohortId] = 1; });
          H.$('#ta-roster').innerHTML = '<p class="muted">' + rows.length + ' intern' + (rows.length === 1 ? '' : 's') + '. Follow-up when attendance is below ' + r[0].threshold + '%, two or more assignments are overdue, or a revision is required.</p>' + H.table([
            { label: 'Intern', render: function (x) { return esc(x.name) + (x.enrolmentStatus !== 'active' ? ' ' + H.status(x.enrolmentStatus) : ''); } },
            { label: 'Cohort', render: function (x) { return esc(x.cohortName) + ' ' + H.status(x.cohortStatus) + (x.readOnly ? '<div class="muted">Read-only</div>' : ''); } },
            { label: 'Attendance', num: true, render: function (x) { return x.attendancePct === null ? 'Not recorded' : x.attendancePct + '%'; } },
            { label: 'Submissions', num: true, key: 'submissions' }, { label: 'Awaiting my review', num: true, key: 'awaitingTa' }, { label: 'Overdue', num: true, key: 'overdue' },
            { label: 'Follow-up', render: function (x) { return x.followUp.length ? H.pill('Follow up', 'bad') + '<div class="muted">' + esc(x.followUp.join('; ')) + '</div>' : H.pill('On track', 'ok'); } }
          ], rows, { empty: 'No assigned interns match this filter.' });
          var q = r[1].filter(function (x) { return allowed[x.cohortId]; });
          H.$('#ta-queue').innerHTML = H.table([
            { label: 'Intern', key: 'internName' }, { label: 'Assignment', render: function (x) { return esc(x.assignmentTitle) + '<div class="muted">' + esc(x.courseName) + '</div>'; } },
            { label: 'Submitted', render: function (x) { return H.fmtDate(x.submittedAt); } },
            { label: '', render: function (x) { return '<a class="btn secondary" href="/reviews.html?submission=' + esc(x.id) + '">Review</a>'; } }
          ], q, { empty: 'Nothing is waiting for your review.' });
        });
      }
      statusSel.onchange = function () { fillCohorts(); load(); };
      cohortSel.onchange = load;
      fillCohorts();
      return load();
    });
  }, { auth: ['ta'] });
})();
