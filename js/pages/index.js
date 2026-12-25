/* Home page: a landing section for the signed-in role, then programmes, how admission works, clips, announcements. */
(function () {
  var H = window.Hub, esc = H.esc;
  function clips(list) {
    var box = H.$('#clips');
    if (!list.length) { H.$('#clips-section').hidden = true; return; }
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.innerHTML = list.map(function (c, i) {
      return '<figure class="clip-card"><video muted loop playsinline preload="none" poster="' + esc(H.safeUrl(c.poster)) + '" src="' + esc(H.safeUrl(c.src)) + '" aria-label="' + esc(c.alt || c.label) + '"></video>' +
        '<button type="button" class="clip-toggle" data-i="' + i + '" aria-label="Play or pause the ' + esc(c.label) + ' video">' + (reduce ? '&#9654;' : '&#10074;&#10074;') + '</button>' +
        '<figcaption><b>' + esc(c.label) + '</b>' + esc(c.text) + '</figcaption></figure>';
    }).join('');
    var vids = H.$$('video', box), userPaused = vids.map(function () { return reduce; });
    function setBtn(i) { H.$$('.clip-toggle', box)[i].innerHTML = vids[i].paused ? '&#9654;' : '&#10074;&#10074;'; }
    vids.forEach(function (v, i) { v.addEventListener('play', function () { setBtn(i); }); v.addEventListener('pause', function () { setBtn(i); }); });
    box.onclick = function (e) {
      var b = e.target.closest && e.target.closest('.clip-toggle'); if (!b) return;
      var i = +b.getAttribute('data-i'), v = vids[i];
      if (v.paused) { userPaused[i] = false; v.play().catch(function () {}); } else { userPaused[i] = true; v.pause(); }
    };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { var i = vids.indexOf(en.target); if (en.isIntersecting && !userPaused[i]) en.target.play().catch(function () {}); else en.target.pause(); });
      }, { threshold: 0.4 });
      vids.forEach(function (v) { io.observe(v); });
    }
  }
  /* Hero buttons, then shortcut cards, for each role. */
  var LANDING = {
    applicant: [[['/dashboard.html', 'See my admission'], ['#programmes', 'Programmes']], [['/dashboard.html', 'My admission'], ['/about.html', 'Programme introduction'], ['/support.html', 'Support']]],
    intern: [[['/learning.html', 'Continue learning'], ['/progress.html', 'My progress']], [['/dashboard.html', 'My dashboard'], ['/learning.html', 'Weekly learning materials'], ['/assignments.html', 'Assignments and submissions'], ['/schedule.html', 'Weekly schedule']]],
    ta: [[['/ta.html', 'Open your TA workspace'], ['/learning.html', 'Weekly modules']], [['/dashboard.html', 'My dashboard'], ['/assignments.html', 'Assignments'], ['/reviews.html', 'Review queue'], ['/attendance.html', 'Attendance']]],
    instructor: [[['/instructor.html', 'Open your course workspace'], ['/learning.html', 'Weekly modules']], [['/dashboard.html', 'My dashboard'], ['/assignments.html', 'Assignments'], ['/reviews.html', 'Submissions to review'], ['/attendance.html', 'Attendance']]],
    power: [[['/dashboard.html', 'Open the staff dashboard'], ['/operations.html', 'Operations tracker']], [['/admissions.html', 'Admissions'], ['/manage.html', 'Programmes and cohorts'], ['/approvals.html', 'Approvals'], ['/reports.html', 'Reports']]]
  };
  function nextSession(L, cohort) {
    var now = new Date(H.today() + 'T00:00:00Z').getTime(), wk = L.currentWeek(cohort) - 1, best = null;
    (cohort.schedule || []).forEach(function (x) {
      [wk, wk + 1].forEach(function (i) { var t = L.sessionDate(cohort, i, x.day); if (t !== null && t >= now && t <= Date.parse(cohort.endDate + 'T00:00:00Z') && (!best || t < best.t)) best = { t: t, x: x }; });
    });
    return best ? ' Next session: <strong>' + esc(best.x.courseName) + '</strong>, ' + L.fmtDay(best.t) + (best.x.time ? ', ' + esc(best.x.time) : '') + '.' : '';
  }
  function landing(s) {
    var l = LANDING[H.isPower(s) ? 'power' : s.role], el = H.$('#welcome');
    H.$('#hero-cta').innerHTML = l[0].map(function (b, i) { return '<a class="btn ' + (i ? 'ghost' : 'gold') + '" href="' + b[0] + '">' + b[1] + '</a>'; }).join(' ');
    el.hidden = false;
    el.innerHTML = '<h2>Welcome back, ' + esc(s.user.name.split(' ')[0]) + '</h2><p class="muted">Signed in as ' + esc(H.ROLE[s.role]) + '.</p><div id="this-week"></div><div class="grid">' +
      l[1].map(function (c) { return '<a class="card" href="' + c[0] + '">' + c[1] + '</a>'; }).join('') + '</div>';
    if (s.role !== 'intern') return Promise.resolve();
    var L = window.Learn;
    return H.get('/api/me/enrolments').then(function (list) {
      return Promise.all(list.filter(function (e) { return e.status === 'active'; }).map(function (e) {
        return H.get('/api/curricula/' + e.cohort.curriculumId).then(function (cur) {
          var n = L.currentWeek(e.cohort), w = (cur.weeks || [])[n - 1];
          return '<p class="note"><strong>' + esc(e.programme.name) + ', ' + esc(e.cohort.name) + '.</strong> ' + (n < 1 ? 'Starts on ' + H.fmtDate(e.cohort.startDate) + '.' : w ? 'This is week ' + n + ': ' + esc(w.title) + '. <a href="/module.html?week=' + n + '&enrolment=' + esc(e.id) + '">Open this week\'s module</a>.' : '<a href="/learning.html?enrolment=' + esc(e.id) + '">Open the weekly modules</a>.') + nextSession(L, e.cohort) + '</p>';
        });
      }));
    }).then(function (notes) { H.$('#this-week').innerHTML = notes.join(''); });
  }
  H.boot(function (s) {
    var mine = s.user ? landing(s) : null;
    return Promise.all([H.get('/api/public/home'), mine]).then(function (r) {
      var d = r[0];
      H.$('#programme-list').innerHTML = d.programmes.map(function (p) {
        var active = p.cohorts.filter(function (c) { return c.status === 'active'; }), planning = p.cohorts.filter(function (c) { return c.status === 'planning'; });
        return '<a class="card programme-card" href="/programmes/' + esc(p.slug) + '"><h3>' + esc(p.name) + '</h3>' +
          (p.sample ? '<div><span class="sample-tag">Sample content</span></div>' : '') +
          '<p class="muted" style="margin:0">' + esc(p.tagline) + '</p><p style="margin:0" class="muted">' + esc(p.duration) + '</p>' +
          '<div class="row">' + (active.length ? H.pill(active.length + ' active cohort' + (active.length > 1 ? 's' : ''), 'ok') : '') +
          (planning.length ? H.pill(planning.length + ' in planning', 'info') : '') + '</div></a>';
      }).join('');
      clips(d.homeClips || []);
      H.$('#announcements').innerHTML = d.announcements.length ? d.announcements.map(function (a) {
        return '<li class="note">' + (a.date ? '<time datetime="' + esc(a.date) + '">' + H.fmtDate(a.date) + '</time>' : '') + esc(a.text) + '</li>';
      }).join('') : '<li class="muted">No announcements right now.</li>';
    });
  });
})();
