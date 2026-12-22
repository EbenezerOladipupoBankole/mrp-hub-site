/* Live sessions and week-by-week topics for the chosen enrolment's cohort. */
(function () {
  var H = window.Hub, L = window.Learn, esc = H.esc;
  H.boot(function (s) {
    return L.load(s, H.$('#enrol-picker')).then(function (ctx) {
      var c = ctx.cohort, sched = c.schedule || [], weeks = ctx.weeks, cur = L.currentWeek(c);
      var html = '<p class="muted">' + esc(ctx.programme.name) + ' · ' + esc(c.name) + ' · ' + H.fmtDate(c.startDate) + ' – ' + H.fmtDate(c.endDate) + '</p>' +
        '<h2>Live sessions</h2>' + H.table([{ label: 'Day', key: 'day' }, { label: 'Session', key: 'courseName' }, { label: 'Time', key: 'time' },
          { label: 'Link', render: function (x) { return H.safeUrl(x.zoom) ? '<a href="' + esc(x.zoom) + '" target="_blank" rel="noopener">Join on Zoom</a>' : '<span class="muted">Link coming soon</span>'; } },
          { label: 'Note', key: 'note' }], sched, { empty: 'The session schedule has not been published yet.' }) +
        '<p class="muted">' + esc(c.timezoneNote || 'Times are shown in Mountain Time (MT). Check your calendar invitation for the time where you are.') + ' If a session changes, follow your latest calendar invitation.</p>';
      if (weeks.length && sched.length) {
        html += '<h2>Topics by week</h2><div class="wrap"><table><thead><tr><th>Week</th><th>Dates</th>' + sched.map(function (x) { return '<th>' + esc(x.day) + ': ' + esc(x.courseName) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          weeks.map(function (w, i) {
            return '<tr' + (i + 1 === cur && c.status === 'active' ? ' class="current-row"' : '') + '><td><a href="/module.html?week=' + (i + 1) + '&' + (ctx.enrolment ? 'enrolment=' + ctx.enrolment.id : 'cohort=' + c.id) + '">' + (i + 1) + '</a></td><td>' + L.weekRange(c, i) + '</td>' +
              sched.map(function (x) {
                var ses = w.sessions.filter(function (y) { return y.course === x.courseName; })[0], t = L.sessionDate(c, i, x.day);
                return '<td>' + (t ? '<span class="muted">' + L.fmtDay(t) + '</span><br>' : '') + (ses ? esc(ses.topic) : '<span class="muted">–</span>') + '</td>';
              }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>';
      }
      H.$('#schedule').innerHTML = html;
    });
  }, { auth: ['intern', 'admin', 'manager', 'coordinator', 'instructor', 'ta'] });
})();
