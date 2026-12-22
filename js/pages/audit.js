/* Audit log within the Power User's scope. */
(function () {
  var H = window.Hub, esc = H.esc;
  function details(d) {
    return esc(Object.keys(d || {}).filter(function (k) { return k !== 'programmeId' && k !== 'cohortId'; }).map(function (k) {
      var v = d[k]; return k + ': ' + (typeof v === 'object' ? JSON.stringify(v) : v);
    }).join(' · ')).slice(0, 600);
  }
  H.boot(function () {
    var el = H.$('#audit');
    el.innerHTML = '<p class="muted">Append-only record of admissions, invitations, roles, cohorts, staffing, assignments, reviews and attendance. Invitation tokens and passwords are never recorded.</p>' +
      '<form class="toolbar" id="af"><div class="field"><label for="af-act">Area</label><select id="af-act">' + H.options([['', 'All'], ['admission', 'Admissions'], ['invitation', 'Invitations'], ['staff', 'Staff roles'], ['cohort', 'Cohorts'], ['enrolment', 'Enrolments'], ['assignment', 'Assignments'], ['review', 'Reviews'], ['attendance', 'Attendance'], ['programme', 'Programmes'], ['curriculum', 'Curriculum'], ['demo', 'Demo']].map(function (o) { return { id: o[0], name: o[1] }; }), '') + '</select></div></form><div id="alist"></div>';
    function load() {
      return H.get('/api/audit?limit=500' + (H.$('#af-act').value ? '&action=' + H.$('#af-act').value : '')).then(function (list) {
        H.$('#alist').innerHTML = H.table([{ label: 'When', render: function (a) { return H.fmtDateTime(a.at); } }, { label: 'Who', render: function (a) { return esc(a.actorName) + (a.actorRole ? '<div class="muted">' + esc(H.ROLE[a.actorRole] || a.actorRole) + '</div>' : ''); } },
          { label: 'Action', render: function (a) { return '<code>' + esc(a.action) + '</code>'; } }, { label: 'Details', render: function (a) { return '<span class="muted">' + details(a.details) + '</span>'; } }], list, { empty: 'No events.' });
      });
    }
    H.$('#af').onchange = load;
    return load();
  }, { auth: ['admin', 'manager', 'coordinator'] });
})();
