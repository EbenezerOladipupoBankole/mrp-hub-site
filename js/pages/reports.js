/* Scoped reports: organisation (within your scope), programme or cohort. */
(function () {
  var H = window.Hub, esc = H.esc;
  function stat(k, v, note) { return '<div class="card"><div class="stat">' + esc(v === null || v === undefined ? '–' : v) + '</div><div class="k">' + esc(k) + (note ? '<br>' + esc(note) : '') + '</div></div>'; }
  function counts(obj, order) {
    var keys = (order || Object.keys(obj)).filter(function (k) { return obj[k]; });
    return keys.length ? keys.map(function (k) { return H.status(k) + ' ' + obj[k]; }).join(' &nbsp; ') : '<span class="muted">None</span>';
  }
  H.boot(function () {
    return H.get('/api/scope').then(function (scope) {
      var el = H.$('#reports');
      el.innerHTML = '<form class="toolbar" id="rf"><div class="field"><label for="rf-prog">Programme</label><select id="rf-prog">' + H.options(scope.programmes, '', 'id', null, 'All programmes in my scope') + '</select></div>' +
        '<div class="field"><label for="rf-cohort">Cohort</label><select id="rf-cohort"></select></div><button type="button" class="secondary" id="rf-csv">Download CSV</button></form><div id="rep"></div>';
      var last = null;
      function fill() { var p = H.$('#rf-prog').value; H.$('#rf-cohort').innerHTML = H.options(scope.cohorts.filter(function (c) { return !p || c.programmeId === p; }), '', 'id', function (c) { return (p ? '' : c.programmeName + ' · ') + c.name + ' (' + H.label(c.status) + ')'; }, 'All cohorts'); }
      function load() {
        var p = H.$('#rf-prog').value, c = H.$('#rf-cohort').value;
        return H.get('/api/reports?' + (p ? 'programmeId=' + p + '&' : '') + (c ? 'cohortId=' + c : '')).then(function (d) {
          last = d;
          var ta = d.turnaround.ta, ins = d.turnaround.instructor;
          var optional = { moduleCompletionPct: 'Module completion %', quizAveragePct: 'Quiz average %', typingMedianWpm: 'Typing median WPM', certificationsEarned: 'Certifications passed' };
          var extra = Object.keys(optional).filter(function (k) { return d.perCohort.some(function (r) { return k in r; }); });
          H.$('#rep').innerHTML = '<p class="muted">Scope: ' + esc(d.scope.programmes.join(', ')) + ' · ' + d.scope.cohortCount + ' cohort(s) · generated ' + H.fmtDateTime(d.scope.generatedAt) + '</p>' +
            '<h2>Admission pipeline</h2><p><strong>Invitations:</strong> ' + counts(d.pipeline.invitations, ['sent', 'accepted', 'expired', 'revoked', 'failed']) + '</p><p><strong>Admissions:</strong> ' + counts(d.pipeline.admissions, ['pending', 'approved', 'rejected', 'withdrawn', 'suspended']) + '</p>' +
            '<h2>Cohorts and enrolment</h2><p><strong>Cohorts:</strong> ' + counts(d.cohortStatus, ['planning', 'active', 'historical', 'archived']) + '</p><p><strong>Enrolments:</strong> ' + counts(d.enrolment, ['active', 'completed', 'withdrawn', 'suspended']) + '</p>' +
            '<h2>Submissions, reviews and attendance</h2><div class="stats">' + stat('Submissions', d.submissions.total) + stat('Accepted', d.submissions.byOfficialStatus.accepted || 0) +
            stat('Waiting for Instructor', d.submissions.byOfficialStatus.submitted || 0) + stat('Revision required', d.submissions.byOfficialStatus.revision_required || 0) +
            stat('Waiting for TA review', d.submissions.awaitingTa) + stat('On time (first attempt)', d.submissions.onTimePct === null ? null : d.submissions.onTimePct + '%') +
            stat('TA review turnaround', ta.medianHours === null ? null : ta.medianHours + ' h', 'median, ' + ta.reviewed + ' reviewed') + stat('Instructor decision turnaround', ins.medianHours === null ? null : ins.medianHours + ' h', 'median, ' + ins.reviewed + ' decided') +
            stat('Attendance', d.attendance.presentPct === null ? null : d.attendance.presentPct + '%', d.attendance.recorded + ' records') + stat('Completed enrolments', d.completion.completed, 'of ' + d.completion.ended + ' ended') + '</div>' +
            '<h2>By cohort</h2><p class="muted">Programme-specific metrics appear only for programmes configured to track them.</p>' + H.table([
              { label: 'Cohort', render: function (r) { return esc(r.cohortName) + '<div class="muted">' + esc(r.programmeName) + '</div>'; } }, { label: 'Status', render: function (r) { return H.status(r.status); } },
              { label: 'Active', num: true, key: 'activeInterns' }, { label: 'Completed', num: true, key: 'completed' }, { label: 'Withdrawn', num: true, key: 'withdrawn' },
              { label: 'Submissions', num: true, key: 'submissions' }, { label: 'Accepted', num: true, key: 'accepted' }, { label: 'Awaiting decision', num: true, key: 'awaitingDecision' },
              { label: 'Attendance', num: true, render: function (r) { return r.attendancePct === null ? '' : r.attendancePct + '%'; } }
            ].concat(extra.map(function (k) { return { label: optional[k], num: true, render: function (r) { return k in r ? (r[k] === null ? '' : esc(r[k])) : '<span class="muted">n/a</span>'; } }; })), d.perCohort);
        });
      }
      H.$('#rf-prog').onchange = function () { fill(); load(); };
      H.$('#rf-cohort').onchange = load;
      H.$('#rf-csv').onclick = function () {
        if (!last) return;
        var keys = ['cohortName', 'programmeName', 'status', 'startDate', 'endDate', 'activeInterns', 'completed', 'withdrawn', 'submissions', 'accepted', 'awaitingDecision', 'attendancePct', 'moduleCompletionPct', 'quizAveragePct', 'typingMedianWpm', 'certificationsEarned'];
        H.csv('mrp-hub-report-' + H.today() + '.csv', [keys].concat(last.perCohort.map(function (r) { return keys.map(function (k) { return r[k] === undefined ? '' : r[k]; }); })));
      };
      fill();
      return load();
    });
  }, { auth: ['admin', 'manager', 'coordinator'] });
})();
