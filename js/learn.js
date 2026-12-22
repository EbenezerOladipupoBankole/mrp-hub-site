/* Helpers shared by the intern learning pages: weeks, progress, dates, live sessions. */
(function () {
  var H = window.Hub, esc = H.esc, DAY = 864e5;
  var DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function normWeek(w) {
    w = w || {};
    return { title: w.title || 'To be added', summary: w.summary || '', objectives: w.objectives || [], sessions: w.sessions || [], materials: w.materials || [],
      study: w.study || [], terms: w.terms || [], quiz: w.quiz || [], test: w.test || '', note: w.note || '' };
  }
  function start(cohort) { return cohort.startDate ? Date.parse(cohort.startDate + 'T00:00:00Z') : null; }
  function currentWeek(cohort) { var s = start(cohort); return s === null ? 0 : Math.floor((Date.now() - s) / (7 * DAY)) + 1; }
  function weekRange(cohort, i) {
    var s0 = start(cohort); if (s0 === null) return '';
    var s = s0 + i * 7 * DAY, o = { day: 'numeric', month: 'short', timeZone: 'UTC' };
    return new Date(s).toLocaleDateString('en-GB', o) + ' – ' + new Date(s + 6 * DAY).toLocaleDateString('en-GB', o);
  }
  function sessionDate(cohort, i, day) {
    var s0 = start(cohort), d = DOW.indexOf(day); if (s0 === null || d < 0) return null;
    var ws = s0 + i * 7 * DAY; return ws + ((d - new Date(ws).getUTCDay() + 7) % 7) * DAY;
  }
  function fmtDay(t) { return new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function modState(prog, n, w) {
    var m = ((prog && prog.modules) || {})[n] || {}, done = m.done || {};
    var total = w.materials.length + w.study.length, count = 0;
    w.materials.forEach(function (_, i) { if (done['m' + i]) count++; });
    w.study.forEach(function (_, i) { if (done['s' + i]) count++; });
    return { m: m, count: count, total: total, pct: total ? Math.round(100 * count / total) : 0, complete: !!m.complete, quiz: m.quiz };
  }
  function summary(prog, weeks) {
    var complete = 0, qs = 0, qt = 0;
    weeks.forEach(function (w, i) { var s = modState(prog, i + 1, w); if (s.complete) complete++; if (s.quiz && s.quiz.total) { qs += s.quiz.best; qt += s.quiz.total; } });
    return { complete: complete, quizPct: qt ? Math.round(100 * qs / qt) : null };
  }
  function bar(pct) { return '<div class="bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="' + pct + '% done"><span style="width:' + pct + '%"></span></div>'; }
  function schedFor(cohort, courseName) { return (cohort.schedule || []).filter(function (s) { return s.courseName === courseName; })[0]; }
  /* Loads context + curriculum + progress for a learning page. */
  function load(s, pickerEl) {
    return H.learningContext(pickerEl, s).then(function (ctx) {
      return Promise.all([H.get('/api/curricula/' + ctx.curriculumId), ctx.enrolment ? H.get('/api/progress/' + ctx.enrolment.id) : Promise.resolve({ modules: {}, certs: {}, wpm: [] })])
        .then(function (r) { ctx.curriculum = r[0]; ctx.weeks = (r[0].weeks || []).map(normWeek); ctx.progress = r[1]; ctx.progress.modules = ctx.progress.modules || {}; return ctx; });
    });
  }
  var saveTimer;
  function saveProgress(ctx, now) {
    if (!ctx.enrolment || !ctx.writable) return Promise.resolve();
    clearTimeout(saveTimer);
    return new Promise(function (res) {
      saveTimer = setTimeout(function () { H.put('/api/progress/' + ctx.enrolment.id, ctx.progress).then(res, function (e) { H.toast(e.message, 'err'); res(); }); }, now ? 0 : 400);
    });
  }
  function readOnlyNote(ctx) {
    if (ctx.staff) return '<p class="note">Staff preview of ' + esc(ctx.programme.name) + ', ' + esc(ctx.cohort.name) + ' (curriculum ' + esc(ctx.curriculum.label) + '). Progress tracking is for interns.</p>';
    if (!ctx.writable) return '<p class="note">This enrolment is read-only (' + esc(H.label(ctx.enrolment.status)) + ', cohort ' + esc(H.label(ctx.cohort.status)) + '). You can review the material but not change progress.</p>';
    return '';
  }
  window.Learn = { normWeek: normWeek, currentWeek: currentWeek, weekRange: weekRange, sessionDate: sessionDate, fmtDay: fmtDay, modState: modState, summary: summary, bar: bar, schedFor: schedFor, load: load, saveProgress: saveProgress, readOnlyNote: readOnlyNote, DAY: DAY };
})();
