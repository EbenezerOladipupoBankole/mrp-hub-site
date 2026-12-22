/* Weekly modules overview for the chosen enrolment (or a staff preview of a cohort). */
(function () {
  var H = window.Hub, L = window.Learn, esc = H.esc, EX = window.HubExplainers;
  H.boot(function (s) {
    return L.load(s, H.$('#enrol-picker')).then(function (ctx) {
      var weeks = ctx.weeks, prog = ctx.progress, cur = L.currentWeek(ctx.cohort), sum = L.summary(prog, weeks);
      var q = ctx.enrolment ? 'enrolment=' + ctx.enrolment.id : 'cohort=' + ctx.cohort.id;
      var bk = ctx.programme.slug === 'bookkeeping-accounting' && EX;
      H.$('#overall').innerHTML = L.readOnlyNote(ctx) + '<div class="row" style="justify-content:space-between"><strong>' + esc(ctx.programme.name) + ' · ' + esc(ctx.cohort.name) + '</strong>' +
        (ctx.curriculum.sample ? '<span class="sample-tag">Sample content</span>' : '') + '</div>' +
        (ctx.staff ? '' : '<div class="row" style="justify-content:space-between"><span>' + sum.complete + ' of ' + weeks.length + ' weeks completed</span><span class="muted">' + (sum.quizPct != null ? 'Average quiz score ' + sum.quizPct + '%' : '') + '</span></div>' + L.bar(weeks.length ? Math.round(100 * sum.complete / weeks.length) : 0));
      if (!weeks.length) { H.$('#weeks').innerHTML = '<p class="empty">No weekly modules have been published for this curriculum yet.</p>'; return; }
      var live = ctx.cohort.status === 'active';
      H.$('#weeks').innerHTML = weeks.map(function (w, i) {
        var n = i + 1, st = L.modState(prog, n, w), isCur = live && n === cur;
        var status = st.complete ? H.pill('Completed', 'ok') : isCur ? H.pill('This week', 'warn') : st.count ? H.pill('In progress') : (live && n > cur ? H.pill('Upcoming') : '');
        var search = [w.title, w.summary].concat(w.sessions.map(function (x) { return x.topic + ' ' + (x.points || []).join(' '); }), w.terms.map(function (t) { return t.term; })).join(' ').toLowerCase();
        return '<a class="card module-card' + (isCur ? ' current' : '') + '" href="/module.html?week=' + n + '&' + q + '" data-search="' + esc(search) + '">' +
          '<div class="row" style="justify-content:space-between"><span class="muted">Week ' + n + (L.weekRange(ctx.cohort, i) ? ' · ' + L.weekRange(ctx.cohort, i) : '') + '</span>' + status + '</div>' +
          '<h3>' + esc(w.title) + '</h3><p class="muted" style="margin:0">' + esc(w.summary) + '</p>' +
          '<ul class="topics">' + w.sessions.map(function (x) { return '<li><strong>' + esc(x.course) + ':</strong> ' + esc(x.topic) + '</li>'; }).join('') + '</ul>' +
          ((w.test || (bk && EX.forWeek(n))) ? '<div>' + (w.test ? H.pill('Milestone test', 'bad') + ' ' : '') + (bk && EX.forWeek(n) ? H.pill('\u25b6 30-second explainer', 'ok') : '') + '</div>' : '') +
          (ctx.staff ? '' : '<div style="margin-top:auto">' + L.bar(st.pct) + '<div class="muted">' + st.pct + '% of checklist done' + (st.quiz ? ' · Quiz best ' + st.quiz.best + '/' + st.quiz.total : '') + '</div></div>') + '</a>';
      }).join('');
      H.$('#search').oninput = function () {
        var qq = this.value.trim().toLowerCase(), shown = 0;
        H.$$('#weeks .module-card').forEach(function (c) { var ok = !qq || c.getAttribute('data-search').indexOf(qq) >= 0; c.classList.toggle('hidden', !ok); if (ok) shown++; });
        H.$('#search-count').textContent = qq ? shown + ' week' + (shown === 1 ? '' : 's') + ' match "' + this.value.trim() + '"' : '';
      };
    });
  }, { auth: ['intern', 'admin', 'manager', 'coordinator', 'instructor', 'ta'] });
})();
