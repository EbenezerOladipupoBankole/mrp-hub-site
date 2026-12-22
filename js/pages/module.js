/* One week of the curriculum: sessions, materials checklist, study plan, terms, quiz, assignments. */
(function () {
  var H = window.Hub, L = window.Learn, esc = H.esc, EX = window.HubExplainers;

  function videoEmbed(url) {
    var u = H.safeUrl(url), m; if (!u) return null;
    if ((m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/))) return { kind: 'iframe', src: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0' };
    if ((m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/))) return { kind: 'iframe', src: 'https://player.vimeo.com/video/' + m[1] + '?autoplay=1' };
    if ((m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/))) return { kind: 'iframe', src: 'https://drive.google.com/file/d/' + m[1] + '/preview' };
    if (/\.(mp4|webm|ogv)(\?|#|$)/i.test(u)) return { kind: 'video', src: u };
    return null;
  }
  function openVideo(url, title) {
    var e = videoEmbed(url); if (!e) { window.open(url, '_blank', 'noopener'); return; }
    var d = document.createElement('dialog'); d.className = 'video-dialog'; document.body.appendChild(d);
    d.innerHTML = '<div class="video-frame">' + (e.kind === 'video' ? '<video src="' + esc(e.src) + '" controls autoplay playsinline></video>'
      : '<iframe src="' + esc(e.src) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="' + esc(title) + '"></iframe>') + '</div>' +
      '<div class="video-bar"><span>' + esc(title) + '</span><span><a href="' + esc(url) + '" target="_blank" rel="noopener" style="color:#cfd3ea">Open in new tab</a> <button type="button" class="vclose">Close</button></span></div>';
    d.addEventListener('close', function () { d.remove(); });
    d.addEventListener('click', function (ev) { if (ev.target === d) d.close(); });
    H.$('.vclose', d).onclick = function () { d.close(); };
    d.showModal();
  }

  H.boot(function (s) {
    return L.load(s, null).then(function (ctx) {
      var weeks = ctx.weeks, el = H.$('#module');
      if (!weeks.length) { el.innerHTML = '<p class="empty">No modules have been published yet.</p>'; return; }
      var n = parseInt(H.param('week'), 10);
      if (!(n >= 1 && n <= weeks.length)) n = Math.max(1, Math.min(weeks.length, L.currentWeek(ctx.cohort)));
      var w = weeks[n - 1], i = n - 1, prog = ctx.progress, q = ctx.enrolment ? 'enrolment=' + ctx.enrolment.id : 'cohort=' + ctx.cohort.id;
      var bk = ctx.programme.slug === 'bookkeeping-accounting' && EX && EX.forWeek(n);
      document.title = 'Week ' + n + ': ' + w.title + ' · MRP Internship Hub';
      var isCur = n === L.currentWeek(ctx.cohort) && ctx.cohort.status === 'active';
      var tasksP = ctx.enrolment ? H.get('/api/me/assignments?enrolmentId=' + ctx.enrolment.id) : H.get('/api/assignments?cohortId=' + ctx.cohort.id).then(function (l) { return l.filter(function (a) { return a.status === 'published'; }).map(function (a) { return { id: a.id, courseName: a.courseName, published: a.published, submissions: [] }; }); });
      return tasksP.then(function (allTasks) {
        var tasks = allTasks.filter(function (a) { return +a.published.week === n; });
        function mp() { return (prog.modules[n] = prog.modules[n] || { done: {} }); }
        function chk(key, label) {
          var on = (((prog.modules[n] || {}).done) || {})[key];
          return '<input type="checkbox" data-key="' + key + '"' + (on ? ' checked' : '') + (ctx.writable ? '' : ' disabled') + ' aria-label="Mark done: ' + esc(label) + '">';
        }
        var sessions = w.sessions.map(function (x) { var sc = L.schedFor(ctx.cohort, x.course), t = sc ? L.sessionDate(ctx.cohort, i, sc.day) : null; return { s: x, sc: sc, t: t }; })
          .sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
        var studyMins = w.study.reduce(function (t, x) { return t + (+x.mins || 0); }, 0);
        var html = '<p class="crumb"><a href="/learning.html?' + q + '">&larr; All weekly modules</a></p>' + L.readOnlyNote(ctx) +
          '<div class="muted">' + esc(ctx.programme.name) + ' · Week ' + n + ' of ' + weeks.length + (L.weekRange(ctx.cohort, i) ? ' · ' + L.weekRange(ctx.cohort, i) : '') + '</div>' +
          '<h1 class="page-title" style="margin-top:.2em">' + esc(w.title) + '</h1><div class="row" id="mod-pills"></div>' +
          (ctx.curriculum.sample ? '<p><span class="sample-tag">Sample content</span></p>' : '') +
          '<p class="lead">' + esc(w.summary) + '</p>' +
          (ctx.staff ? '' : '<div class="card" id="mod-progress"></div><div id="mod-hint" aria-live="polite"></div>') +
          (w.test ? '<p class="note"><strong>Milestone test:</strong> ' + esc(w.test) + '</p>' : '') + (w.note ? '<p class="note">' + esc(w.note) + '</p>' : '') +
          (bk ? '<h2>Watch: ' + esc(EX.list[bk].title) + ' in 30 seconds</h2><div class="explainer-wrap" id="mod-explainer"></div>' : '') +
          (w.objectives.length ? '<h2>What you will learn</h2><ul class="objectives">' + w.objectives.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul>' : '') +
          (sessions.length ? '<h2>Live sessions this week</h2><div class="grid">' + sessions.map(function (x) {
            return '<div class="card session"><div class="muted">' + esc(x.s.course) + '</div><h3>' + esc(x.s.topic) + '</h3>' +
              (x.sc ? '<div class="when">' + (x.t ? L.fmtDay(x.t) + ', ' : x.sc.day + 's, ') + esc(x.sc.time) + '</div>' : '') +
              '<ul>' + (x.s.points || []).map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
              (x.sc && H.safeUrl(x.sc.zoom) ? '<a class="btn secondary" href="' + esc(x.sc.zoom) + '" target="_blank" rel="noopener">Join on Zoom</a>' : '') + '</div>';
          }).join('') + '</div>' : '') +
          (w.materials.length ? '<h2>Materials</h2><p class="muted">Tick each item when you have finished it.</p><ul class="checklist">' + w.materials.map(function (m, k) {
            return '<li>' + chk('m' + k, m.label) + '<div><span class="badge">' + esc(m.type || 'Link') + '</span>' + H.linkHtml(m.label, m.url) +
              (videoEmbed(m.url) ? '<button type="button" class="watch-btn" data-video="' + esc(m.url) + '" data-title="' + esc(m.label) + '" data-done="m' + k + '">&#9654; Watch here</button>' : '') + '</div></li>';
          }).join('') + '</ul>' : '') +
          (w.study.length ? '<h2>Independent study plan</h2><p class="muted">About ' + Math.round(studyMins / 60) + ' hours across the week.</p>' +
            '<div class="wrap"><table class="study"><tr><th style="width:3em">Done</th><th>Day</th><th>Task</th><th>Time</th></tr>' + w.study.map(function (x, k) {
              return '<tr><td>' + chk('s' + k, x.day) + '</td><td>' + esc(x.day) + '</td><td>' + esc(x.task) + '</td><td>' + (x.mins ? esc(x.mins) + ' min' : '') + '</td></tr>';
            }).join('') + '</table></div>' : '') +
          (w.terms.length ? '<h2>Key terms</h2><dl class="terms">' + w.terms.map(function (t) { return '<div class="card"><dt>' + esc(t.term) + '</dt><dd>' + esc(t.def) + '</dd></div>'; }).join('') + '</dl>' : '') +
          (w.quiz.length ? '<h2>Self-check quiz</h2><p class="muted">Your best score is saved, and you can retake it as often as you like.</p><form class="quiz" id="quiz">' + w.quiz.map(function (qq, k) {
            var order = (qq.options || []).map(function (_, j) { return j; });
            for (var x = order.length - 1; x > 0; x--) { var r = Math.floor(Math.random() * (x + 1)), tmp = order[x]; order[x] = order[r]; order[r] = tmp; }
            return '<fieldset data-q="' + k + '"><legend>' + (k + 1) + '. ' + esc(qq.q) + '</legend>' + order.map(function (j) {
              return '<label><input type="radio" name="q' + k + '" value="' + j + '"> ' + esc(qq.options[j]) + '</label>';
            }).join('') + '<div class="fb"></div></fieldset>';
          }).join('') + '<p class="row"><button type="submit">Check my answers</button> <button type="button" class="secondary" id="quiz-reset">Try again</button> <span id="quiz-score" aria-live="polite"></span></p></form>' : '') +
          '<h2>Assignment</h2>' + (tasks.length ? tasks.map(function (a) {
            var last = a.submissions && a.submissions[0];
            var action = ctx.staff ? '<a class="btn secondary" href="/reviews.html">Open reviews</a>'
              : (last ? H.status(last.officialStatus) + ' ' : '') + '<a class="btn' + (last ? ' secondary' : '') + '" href="/assignments.html?enrolment=' + ctx.enrolment.id + '#a-' + a.id + '">' + (last ? 'View feedback or resubmit' : 'Submit') + '</a>';
            return '<div class="card"><div class="muted">' + esc(a.courseName) + ' · due ' + (H.fmtDate(a.published.dueDate) || '–') + '</div><h3>' + esc(a.published.title) + '</h3>' +
              (a.published.instructions ? '<p class="pre">' + esc(a.published.instructions) + '</p>' : '') + '<div class="row">' + action + '</div></div>';
          }).join('') : '<p class="muted">No assignment this week.</p>') +
          (ctx.staff || !ctx.writable ? '' : '<div class="card" style="margin-top:24px"><div class="row" style="justify-content:space-between"><div><strong>Finished this week?</strong><div class="muted">Mark the week complete when you have done the materials, study plan and quiz.</div></div><button type="button" id="complete"></button></div></div>') +
          '<p class="muted">Stuck? Ask your Teaching Assistant, or see <a href="/support.html">Get help</a>.</p>' +
          '<nav class="pager" aria-label="Weeks">' + (n > 1 ? '<a href="/module.html?week=' + (n - 1) + '&' + q + '">&larr; Week ' + (n - 1) + ': ' + esc(weeks[n - 2].title) + '</a>' : '<span></span>') +
          (n < weeks.length ? '<a href="/module.html?week=' + (n + 1) + '&' + q + '">Week ' + (n + 1) + ': ' + esc(weeks[n].title) + ' &rarr;</a>' : '<span></span>') + '</nav>';
        el.innerHTML = html;
        if (bk) EX.mount(H.$('#mod-explainer'), bk);
        el.addEventListener('click', function (e) {
          var b = e.target.closest && e.target.closest('[data-video]'); if (!b) return;
          openVideo(b.getAttribute('data-video'), b.getAttribute('data-title'));
          var box = H.$('input[data-key="' + b.getAttribute('data-done') + '"]');
          if (box && !box.checked && !box.disabled) { box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); }
        });
        function refresh() {
          if (ctx.staff) return;
          var st = L.modState(prog, n, w);
          H.$('#mod-progress').innerHTML = '<div class="row" style="justify-content:space-between"><strong>Your progress this week</strong><span class="muted">' + st.count + ' of ' + st.total + ' items done' + (st.quiz ? ' · Quiz best ' + st.quiz.best + '/' + st.quiz.total : '') + '</span></div>' + L.bar(st.pct);
          H.$('#mod-pills').innerHTML = (isCur ? H.pill('This week', 'warn') : '') + (st.complete ? H.pill('Completed', 'ok') : '') + (w.test ? H.pill('Milestone test', 'bad') : '');
          var c = H.$('#complete'); if (c) { c.textContent = st.complete ? 'Completed \u2713 (undo)' : 'Mark week ' + n + ' complete'; c.className = st.complete ? 'secondary' : ''; }
        }
        refresh();
        el.addEventListener('change', function (e) {
          var key = e.target.getAttribute('data-key'); if (!key || !ctx.writable) return;
          var m = mp(); m.done = m.done || {}; m.done[key] = e.target.checked;
          var st = L.modState(prog, n, w);
          H.msg(H.$('#mod-hint'), st.count === st.total && st.total && !m.complete ? 'Checklist finished! Take the quiz, then mark the week complete.' : '');
          L.saveProgress(ctx); refresh();
        });
        var cb = H.$('#complete');
        if (cb) cb.onclick = function () { var m = mp(); m.complete = !m.complete; H.msg(H.$('#mod-hint'), ''); L.saveProgress(ctx, true); refresh(); };
        var quiz = H.$('#quiz');
        if (quiz) {
          quiz.onsubmit = function (e) {
            e.preventDefault();
            var score = 0, unanswered = 0;
            w.quiz.forEach(function (qq, k) {
              var fs = H.$('fieldset[data-q="' + k + '"]', quiz), picked = H.$('input:checked', fs), fb = H.$('.fb', fs);
              fs.classList.remove('right', 'wrong');
              if (!picked) { unanswered++; fb.innerHTML = '<span class="muted">Choose an answer.</span>'; return; }
              var ok = +picked.value === +qq.answer; if (ok) score++;
              fs.classList.add(ok ? 'right' : 'wrong');
              fb.innerHTML = (ok ? '<strong class="ok-text">Correct.</strong> ' : '<strong class="bad-text">Not quite.</strong> The answer is "' + esc(qq.options[qq.answer]) + '". ') + esc(qq.explain || '');
            });
            if (unanswered) { H.$('#quiz-score').textContent = 'Please answer every question (' + unanswered + ' left).'; return; }
            if (ctx.writable) {
              var m = mp(), best = m.quiz ? Math.max(m.quiz.best, score) : score;
              m.quiz = { best: best, last: score, total: w.quiz.length, at: new Date().toISOString() };
              L.saveProgress(ctx, true); refresh();
            }
            H.$('#quiz-score').innerHTML = '<strong>You scored ' + score + ' of ' + w.quiz.length + '.</strong> ' + (score === w.quiz.length ? 'Excellent!' : score / w.quiz.length >= 0.8 ? 'Well done.' : 'Review the key terms and materials, then try again.');
          };
          H.$('#quiz-reset').onclick = function () { quiz.reset(); H.$$('fieldset', quiz).forEach(function (f) { f.classList.remove('right', 'wrong'); H.$('.fb', f).innerHTML = ''; }); H.$('#quiz-score').textContent = ''; };
        }
      });
    });
  }, { auth: ['intern', 'admin', 'manager', 'coordinator', 'instructor', 'ta'] });
})();
