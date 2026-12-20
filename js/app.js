/* Shared layout + per-page behaviour. Each page sets <body data-page="...">. */
(function () {
  'use strict';
  var cfg = window.HUB_CONFIG, S = window.Store;

  /* ---------- helpers ---------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) { u = String(u || '').trim(); return /^(https?:\/\/|mailto:)/i.test(u) ? u : ''; }
  function linkHtml(label, url) {
    var u = safeUrl(url);
    return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(label || u) + '</a>'
      : esc(label) + ' <span class="muted">(link coming soon)</span>';
  }
  function parseDate(iso) { if (!iso) return null; var d = new Date(iso.length === 10 ? iso + 'T00:00:00Z' : iso); return isNaN(d) ? null : d; }
  function fmtDate(iso, withTime) {
    var d = parseDate(iso); if (!d) return '';
    var o = { day: 'numeric', month: 'short', year: 'numeric' };
    if (iso.length === 10) o.timeZone = 'UTC';
    if (withTime) { o.hour = '2-digit'; o.minute = '2-digit'; }
    return d.toLocaleString('en-GB', o);
  }
  function msg(el, text, kind) { el.innerHTML = text ? '<div class="msg ' + (kind || 'ok') + '">' + esc(text) + '</div>' : ''; }
  function pill(text, kind) { return '<span class="pill ' + (kind || '') + '">' + esc(text) + '</span>'; }
  function statusPill(s) { return pill(s, s === 'Reviewed' ? 'ok' : s === 'Needs revision' ? 'bad' : 'warn'); }

  var DAY = 864e5;
  var START = Date.parse(cfg.programmeStart + 'T00:00:00Z');
  var END = Date.parse(cfg.programmeEnd + 'T23:59:59Z');
  function currentWeek() { return Math.floor((Date.now() - START) / (7 * DAY)) + 1; }
  function weeksHeld() { return Date.now() > END ? cfg.weeks : Math.max(0, Math.min(cfg.weeks, currentWeek())); }
  function weekStart(i) { return new Date(START + i * 7 * DAY).toISOString().slice(0, 10); }
  function isPast(iso) { var d = parseDate(iso); return d && d.getTime() + DAY <= Date.now(); }

  function attendanceStats(rec) {
    var held = weeksHeld(), att = (rec && rec.attendance) || {}, n = 0;
    for (var i = 1; i <= held; i++) if (att[i]) n++;
    return { attended: n, held: held, pct: held ? Math.round(100 * n / held) : 0 };
  }
  function countTrue(obj, max) { var n = 0; for (var i = 0; i < max; i++) if (obj && obj[i]) n++; return n; }
  function latestByAssignment(subs) {
    var m = {};
    subs.slice().sort(function (a, b) { return a.submittedAt < b.submittedAt ? -1 : 1; })
      .forEach(function (s) { m[s.assignmentId] = s; });
    return m;
  }
  function assignmentName(content, id) {
    var a = content.assignments.filter(function (x) { return x.id === id; })[0];
    return a ? 'Week ' + a.week + ': ' + a.task + ' (' + a.course + ')' : '(removed assignment)';
  }
  function nextParam() {
    var n = new URLSearchParams(location.search).get('next') || '';
    return /^[a-z-]+\.html(\?week=\d{1,2})?$/.test(n) ? n : '';
  }

  /* ---------- weekly modules ---------- */
  function normWeek(w) {
    w = w || {};
    return {
      title: w.title || 'To be added',
      summary: w.summary || '',
      objectives: w.objectives || (w.objective ? [w.objective] : []),
      sessions: w.sessions || [],
      materials: w.materials || (w.items || []).map(function (x) { return { type: 'Reading', label: x.label, url: x.url }; }),
      study: w.study || [],
      terms: w.terms || [],
      quiz: w.quiz || [],
      test: w.test || '',
      note: w.note || ''
    };
  }
  function weekRange(i) {
    var s = START + i * 7 * DAY, o = { day: 'numeric', month: 'short', timeZone: 'UTC' };
    return new Date(s).toLocaleDateString('en-GB', o) + ' – ' + new Date(s + 6 * DAY).toLocaleDateString('en-GB', o);
  }
  function modState(prog, n, w) {
    var m = ((prog && prog.modules) || {})[n] || {}, done = m.done || {};
    var total = w.materials.length + w.study.length, count = 0;
    w.materials.forEach(function (_, i) { if (done['m' + i]) count++; });
    w.study.forEach(function (_, i) { if (done['s' + i]) count++; });
    return { m: m, count: count, total: total, pct: total ? Math.round(100 * count / total) : 0, complete: !!m.complete, quiz: m.quiz };
  }
  function moduleSummary(prog, weeks) {
    var complete = 0, qs = 0, qt = 0;
    weeks.forEach(function (w, i) {
      var s = modState(prog, i + 1, w); if (s.complete) complete++;
      if (s.quiz && s.quiz.total) { qs += s.quiz.best; qt += s.quiz.total; }
    });
    return { complete: complete, quizPct: qt ? Math.round(100 * qs / qt) : null };
  }
  /* ---------- video pop-up (YouTube, Vimeo, Google Drive, .mp4) ---------- */
  function videoEmbed(url) {
    var u = safeUrl(url), m; if (!u) return null;
    if ((m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/))) return { kind: 'iframe', src: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0' };
    if ((m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/))) return { kind: 'iframe', src: 'https://player.vimeo.com/video/' + m[1] + '?autoplay=1' };
    if ((m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/))) return { kind: 'iframe', src: 'https://drive.google.com/file/d/' + m[1] + '/preview' };
    if (/\.(mp4|webm|ogv)(\?|#|$)/i.test(u)) return { kind: 'video', src: u };
    return null;
  }
  function openVideo(url, title) {
    var e = videoEmbed(url); if (!e) { window.open(url, '_blank', 'noopener'); return; }
    var d = $('#video-dialog');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'video-dialog'; d.className = 'video-dialog'; document.body.appendChild(d);
      // Stop playback when closed (Esc, Close button or clicking outside). The close
      // event arrives a moment later, so skip clearing if a new video was opened.
      d.addEventListener('close', function () { if (!d.open) d.innerHTML = ''; });
      d.addEventListener('click', function (ev) { if (ev.target === d) { d.close(); d.innerHTML = ''; } });
    }
    d.innerHTML = '<div class="video-frame">' + (e.kind === 'video' ? '<video src="' + esc(e.src) + '" controls autoplay playsinline></video>'
      : '<iframe src="' + esc(e.src) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="' + esc(title) + '"></iframe>') + '</div>' +
      '<div class="video-bar"><span>' + esc(title) + '</span><span><a href="' + esc(url) + '" target="_blank" rel="noopener" style="color:#cfd3ea">Open in new tab</a> <button type="button" class="vclose">Close</button></span></div>';
    $('.vclose', d).onclick = function () { d.close(); d.innerHTML = ''; };
    d.showModal();
  }
  var EX = window.HubExplainers;

  function bar(pct) { return '<div class="bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + pct + '%"></span></div>'; }

  /* ---------- live sessions ---------- */
  var DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function schedFor(content, course) { return (content.schedule || []).filter(function (s) { return s.course === course; })[0]; }
  function ghanaTime(content, s, t) { return t < Date.parse((content.clockChange || '2100-01-01') + 'T00:00:00Z') ? s.ghanaBefore : s.ghanaAfter; }
  // Date (ms, UTC midnight) of a weekday within module week i (0-based).
  function sessionDate(i, day) {
    var ws = START + i * 7 * DAY, d = DOW.indexOf(day); if (d < 0) return null;
    return ws + ((d - new Date(ws).getUTCDay() + 7) % 7) * DAY;
  }
  function fmtDay(t) { return new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function sessionWhen(content, s, t) {
      return (t ? fmtDay(t) + ', ' : s.day + 's, ') + esc(s.mt) + ' Mountain Time';
  }
  function nextSession(content) {
    var today = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()), best = null;
    if (today > END) return null;
    (content.schedule || []).forEach(function (s) {
      var d = DOW.indexOf(s.day); if (d < 0) return;
      var t = Math.max(today, START), dt = t + ((d - new Date(t).getUTCDay() + 7) % 7) * DAY;
      if (dt <= END && (!best || dt < best.t)) best = { s: s, t: dt };
    });
    return best;
  }
  function nextSessionHtml(content) {
    var n = nextSession(content); if (!n) return '';
    var wk = Math.floor((n.t - START) / (7 * DAY)) + 1;
    return '<strong>Next live session:</strong> ' + esc(n.s.course) + ', ' + sessionWhen(content, n.s, n.t) +
      (safeUrl(n.s.zoom) ? ' · <a href="' + esc(n.s.zoom) + '" target="_blank" rel="noopener">Join on Zoom</a>' : '') +
      ' · <a href="module.html?week=' + wk + '">Week ' + wk + ' module</a>';
  }

  /* ---------- layout ---------- */
  var NAV = [['index', 'Home'], ['about', 'About'], ['learning', 'Learning'], ['assignments', 'Assignments'],
    ['schedule', 'Schedule'], ['resources', 'Resources'], ['support', 'Support']];
  var page = document.body.getAttribute('data-page');
  function isStaffUser(u) { return !!u && ['staff', 'admin', 'manager', 'coordinator'].indexOf(u.role) >= 0; }

  function renderChrome() {
    var u = S.user && S.user(), links = NAV.slice();
    if (u && u.role === 'intern') links.push(['progress', 'My progress']);
    if (u && u.role === 'instructor') links.push(['instructor', 'Instructor view']);
    if (u && u.role === 'ta') links.push(['ta', 'TA workspace']);
    if (u && ['staff', 'admin', 'manager', 'coordinator'].indexOf(u.role) >= 0) links.push(['staff', 'Staff']);
    var html = links.map(function (l) {
      return '<a href="' + l[0] + '.html"' + (l[0] === page || (page === 'module' && l[0] === 'learning') ? ' class="on" aria-current="page"' : '') + '>' + l[1] + '</a>';
    }).join('');
    html += u ? '<a href="#" class="account" id="signout" title="Signed in as ' + esc(u.email) + '">Sign out</a>'
      : '<a href="login.html' + (page !== 'login' && page !== 'index' ? '?next=' + page + '.html' : '') + '" class="account' + (page === 'login' ? ' on' : '') + '">Sign in</a>';
    $('#site-header').innerHTML = '<a class="brand" href="index.html"><img src="assets/logo.png" alt="Mountain River Partners"></a><nav aria-label="Main">' + html + '</nav>';
    var so = $('#signout');
    if (so) so.onclick = async function (e) { e.preventDefault(); await S.signOut(); location.href = 'index.html'; };

    var old = $('#banners'); if (old) old.remove();
    var b = '';
    if (S.mode === 'demo') {
      b += '<div class="demo-banner"><strong>Demo mode:</strong> accounts and data are saved only in this browser. ' +
        'Role-specific demo logins are available on Sign in · password <code>demo1234</code>. ' +
        '<a href="#" id="reset-demo">Reset demo data</a></div>';
    } else if (u && !u.verified) {
      b += '<div class="demo-banner">Please confirm your email address using the link we sent you, then sign in again. <a href="#" id="resend">Resend email</a></div>';
    }
    if (b) {
      var d = document.createElement('div'); d.id = 'banners'; d.innerHTML = b;
      $('#site-header').after(d);
      var r = $('#reset-demo');
      if (r) r.onclick = function (e) { e.preventDefault(); if (confirm('Delete all demo data in this browser and start fresh?')) { S.resetDemo(); location.reload(); } };
      var rs = $('#resend');
      if (rs) rs.onclick = async function (e) { e.preventDefault(); await S.resendVerification(); rs.textContent = 'Sent'; };
    }
    $('#site-footer').textContent = cfg.footer;
  }

  function gate(role) {
    var u = S.user(), main = $('main');
    if (!u) {
      main.innerHTML = '<div class="auth-box card"><h2>Please sign in</h2><p>You need to sign in to see this page.</p><a class="btn" href="login.html?next=' + page + '.html">Sign in</a></div>';
      return false;
    }
    if (role === 'staff' && ['staff', 'admin', 'manager', 'coordinator'].indexOf(u.role) < 0) {
      main.innerHTML = '<div class="auth-box card"><h2>Staff only</h2><p>This page is for coordinators and Teaching Assistants. If you are staff, ask a coordinator to add your email address under <em>Staff &rarr; Staff access</em>' +
        (S.mode === 'firebase' && !u.verified ? ', and confirm your email address first' : '') + '.</p></div>';
      return false;
    }
    if (role === 'instructor' && u.role !== 'instructor') {
      main.innerHTML = '<div class="auth-box card"><h2>Instructor access only</h2><p>This course view is available to instructor demo accounts assigned to a course.</p><a class="btn" href="login.html">Sign in with an instructor account</a></div>';
      return false;
    }
    if (role === 'ta' && u.role !== 'ta') {
      main.innerHTML = '<div class="auth-box card"><h2>TA access only</h2><p>This workspace is limited to the interns and cohorts assigned to a Teaching Assistant.</p><a class="btn" href="login.html">Sign in with the TA demo account</a></div>';
      return false;
    }
    return true;
  }

  function cohortMembershipCard(user) {
    if (!user || user.role !== 'intern') return '';
    var data;
    try { data = JSON.parse(localStorage.getItem('mrpHubPeopleAssignments_v1') || 'null'); } catch (e) {}
    var cohorts = data && data.cohorts || [
      { id: 'cohort-13', name: 'Cohort 13', state: 'Historical', curriculumVersion: 'bk-cohort13-v1' }
    ];
    var roster = data && data.roster || { 'cohort-13': ['u_intern', 'u_a', 'u_b', 'u_c'] };
    var mine = cohorts.filter(function (c) { return (roster[c.id] || []).indexOf(user.uid) >= 0; });
    if (!mine.length) return '<section class="card" aria-labelledby="my-cohorts-title"><h2 id="my-cohorts-title">My cohorts</h2><p>You are not enrolled in a cohort yet. Ask the Internship Coordinator for an invitation or enrollment link.</p></section>';
    return '<section class="card" aria-labelledby="my-cohorts-title"><h2 id="my-cohorts-title">My cohorts</h2><p>These are the cohorts linked to your account. Past cohorts are available for reference when their records have been migrated.</p><ul>' + mine.map(function (c) {
      return '<li><strong>' + esc(c.name) + '</strong> · ' + esc(c.state) + ' <span class="muted">(' + esc(c.curriculumVersion || 'curriculum version pending') + ')</span></li>';
    }).join('') + '</ul><p class="muted">Demo note: this prototype shows cohort membership, while learner records and learning content are not yet loaded separately by cohort.</p></section>';
  }

  function renderActiveCohorts() {
    var box = $('#active-cohorts'); if (!box) return;
    var data;
    try { data = JSON.parse(localStorage.getItem('mrpHubPeopleAssignments_v1') || 'null'); } catch (e) {}
    var cohorts = data && data.cohorts || [
      { id: 'cohort-13', name: 'Cohort 13', state: 'Historical' },
      { id: 'cohort-14', name: 'Cohort 14', state: 'Planning' },
      { id: 'cohort-15', name: 'Cohort 15', state: 'Planning' }
    ];
    var active = cohorts.filter(function (c) { return c.state === 'Active'; });
    box.innerHTML = active.length ? '<div class="grid">' + active.map(function (c) {
      return '<article class="card"><h3>' + esc(c.name) + '</h3><p>Currently active</p><p class="muted">Enrollment and access are provided through an invitation from the Internship team.</p></article>';
    }).join('') + '</div>' : '<p class="note">There are no active cohorts announced right now. Planning cohorts will appear here when the Internship team opens them.</p>';
  }

  /* ---------- guest/account progress (certifications + typing) ---------- */
  var GUEST_KEY = 'mrpHubGuestProgress';
  async function loadProgress() {
    var u = S.user(); if (u) return await S.getProgress(u.uid);
    try { return JSON.parse(localStorage.getItem(GUEST_KEY)) || {}; } catch (e) { return {}; }
  }
  async function saveProgress(p) {
    var u = S.user(); if (u) return S.saveProgress(u.uid, p);
    try { localStorage.setItem(GUEST_KEY, JSON.stringify(p)); } catch (e) {}
  }

  /* ---------- home video clips: muted loops that play while on screen ---------- */
  function renderClips(clips) {
    var box = $('#clips'); if (!box) return;
    if (!clips.length) { box.parentNode && $('#clips-section') && ($('#clips-section').hidden = true); return; }
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.innerHTML = clips.map(function (c, i) {
      return '<figure class="clip-card"><video muted loop playsinline preload="none" poster="' + esc(safeUrl(c.poster)) + '" src="' + esc(safeUrl(c.src)) + '" aria-label="' + esc(c.alt || c.label) + '"></video>' +
        '<button type="button" class="clip-toggle" data-i="' + i + '" aria-label="Play or pause video">' + (reduce ? '&#9654;' : '&#10074;&#10074;') + '</button>' +
        '<figcaption><b>' + esc(c.label) + '</b>' + esc(c.text) + '</figcaption></figure>';
    }).join('');
    var vids = $$('video', box), userPaused = vids.map(function () { return reduce; });
    function setBtn(i) { $$('.clip-toggle', box)[i].innerHTML = vids[i].paused ? '&#9654;' : '&#10074;&#10074;'; }
    vids.forEach(function (v, i) { v.addEventListener('play', function () { setBtn(i); }); v.addEventListener('pause', function () { setBtn(i); }); });
    box.onclick = function (e) {
      var b = e.target.closest && e.target.closest('.clip-toggle'); if (!b) return;
      var i = +b.getAttribute('data-i'), v = vids[i];
      if (v.paused) { userPaused[i] = false; v.play().catch(function () {}); } else { userPaused[i] = true; v.pause(); }
    };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var i = vids.indexOf(en.target);
          if (en.isIntersecting && !userPaused[i]) en.target.play().catch(function () {}); else en.target.pause();
        });
      }, { threshold: 0.4 });
      vids.forEach(function (v) { io.observe(v); });
    }
  }

  /* ---------- pages ---------- */
  var pages = {};

  pages.index = async function (content) {
    var u = S.user();
    renderActiveCohorts();
    if (u) $('#welcome').textContent = 'Welcome back, ' + u.name + '. This is your one place for weekly lessons, assignments, the schedule, recordings and support.';
    if (u && u.role === 'intern') $('#welcome').insertAdjacentHTML('afterend', cohortMembershipCard(u));
    var running = Date.now() >= START && Date.now() <= END, wkNow = Math.max(1, Math.min(cfg.weeks, currentWeek()));
    var learnBtn = running ? '<a class="btn gold" href="module.html?week=' + wkNow + '">Continue with week ' + wkNow + '</a>' : '<a class="btn gold" href="learning.html">Explore the weekly modules</a>';
    $('#hero-cta').innerHTML = !u ? learnBtn + ' <a class="btn ghost" href="login.html">Sign in</a>'
      : u.role === 'instructor' ? '<a class="btn gold" href="instructor.html">Open your course workspace</a> <a class="btn ghost" href="learning.html">Weekly modules</a>'
        : u.role === 'ta' ? '<a class="btn gold" href="ta.html">Open your TA workspace</a> <a class="btn ghost" href="learning.html">Weekly modules</a>'
        : u.role !== 'intern' ? '<a class="btn gold" href="staff.html">Open the staff dashboard</a> <a class="btn ghost" href="learning.html">Weekly modules</a>'
        : learnBtn + ' <a class="btn ghost" href="progress.html">My progress</a>';
    var n = currentWeek(), w = $('#week');
    if (Date.now() < START) w.innerHTML = 'The programme starts on ' + fmtDate(cfg.programmeStart) + '. <a href="module.html?week=1">Preview Week 1</a>.';
    else if (Date.now() > END) w.innerHTML = 'The cohort ended on ' + fmtDate(cfg.programmeEnd) + '. All 15 <a href="learning.html">weekly modules</a> stay open for review.';
    else {
      var k = Math.min(n, cfg.weeks), wk = content.weeks[k - 1];
      w.innerHTML = 'This is <strong>week ' + k + ' of ' + cfg.weeks + ': ' + esc(wk.title) + '</strong>. ' + esc(wk.summary) +
        ' <a href="module.html?week=' + k + '">Open this week&rsquo;s module</a>.' + (wk.test ? '<br><strong>Milestone test:</strong> ' + esc(wk.test) : '');
    }
    var ns = nextSessionHtml(content);
    if (ns) { $('#next-session').innerHTML = ns; $('#next-session').classList.remove('hidden'); }
    renderClips(content.homeClips || []);
    if (EX && $('#home-explainer')) {
      var keys = Object.keys(EX.list), tabs = $('#explainer-tabs');
      tabs.innerHTML = keys.map(function (k, i) { return '<button type="button" data-k="' + k + '"' + (i === 0 ? ' class="on"' : '') + '>Week ' + EX.list[k].week + ': ' + esc(EX.list[k].title) + '</button>'; }).join('');
      tabs.onclick = function (e) {
        var k = e.target.getAttribute && e.target.getAttribute('data-k'); if (!k) return;
        $$('button', tabs).forEach(function (b) { b.classList.toggle('on', b === e.target); });
        EX.mount($('#home-explainer'), k).play();
      };
      EX.mount($('#home-explainer'), keys[0]);
    }
    var list = (content.announcements || []).slice().sort(function (a, b) { return (b.date || '') < (a.date || '') ? -1 : 1; });
    $('#announcements').innerHTML = list.length ? list.map(function (a) {
      return '<li class="note">' + (a.date ? '<time datetime="' + esc(a.date) + '">' + fmtDate(a.date) + '</time>' : '') + esc(a.text) + '</li>';
    }).join('') : '<li class="muted">No announcements right now.</li>';
  };

  pages.learning = async function (content) {
    var cur = Date.now() <= END ? currentWeek() : 0, u = S.user();
    var prog = await loadProgress(), weeks = content.weeks;
    var sum = moduleSummary(prog, weeks);
    $('#overall').innerHTML = '<div class="row" style="justify-content:space-between"><strong>' + sum.complete + ' of ' + weeks.length + ' weeks completed</strong>' +
      '<span class="muted">' + (sum.quizPct != null ? 'Average quiz score ' + sum.quizPct + '% · ' : '') + (u ? 'Saved to your account' : 'Saved in this browser. Sign in to keep it with your account') + '</span></div>' +
      bar(Math.round(100 * sum.complete / weeks.length));

    function card(w, i) {
      var n = i + 1, st = modState(prog, n, w), isCur = n === cur;
      var status = st.complete ? pill('Completed', 'ok') : isCur ? pill('This week', 'warn') : st.count ? pill('In progress', '') : (cur && n > cur ? pill('Upcoming', '') : '');
      return '<a class="card module-card' + (isCur ? ' current' : '') + '" href="module.html?week=' + n + '" data-search="' + esc([w.title, w.summary].concat(
        w.sessions.map(function (s) { return s.topic + ' ' + (s.points || []).join(' '); }), w.terms.map(function (t) { return t.term; })).join(' ').toLowerCase()) + '">' +
        '<div class="row" style="justify-content:space-between"><span class="muted">Week ' + n + ' · ' + weekRange(i) + '</span>' + status + '</div>' +
        '<h3>' + esc(w.title) + '</h3><p class="muted" style="margin:0">' + esc(w.summary) + '</p>' +
        '<ul class="topics">' + w.sessions.map(function (s) { return '<li><strong>' + esc(s.course) + ':</strong> ' + esc(s.topic) + '</li>'; }).join('') + '</ul>' +
        ((w.test || (EX && EX.forWeek(n))) ? '<div>' + (w.test ? pill('Milestone test', 'bad') + ' ' : '') + (EX && EX.forWeek(n) ? pill('\u25b6 30-second explainer', 'ok') : '') + '</div>' : '') +
        '<div style="margin-top:auto">' + bar(st.pct) + '<div class="muted">' + st.pct + '% of checklist done' + (st.quiz ? ' · Quiz best ' + st.quiz.best + '/' + st.quiz.total : '') + '</div></div></a>';
    }
    $('#weeks').innerHTML = weeks.map(card).join('');
    $('#search').oninput = function () {
      var q = this.value.trim().toLowerCase(), shown = 0;
      $$('#weeks .module-card').forEach(function (c) { var ok = !q || c.getAttribute('data-search').indexOf(q) >= 0; c.classList.toggle('hidden', !ok); if (ok) shown++; });
      $('#search-count').textContent = q ? shown + ' week' + (shown === 1 ? '' : 's') + ' match' + (shown === 1 ? 'es' : '') + ' "' + this.value.trim() + '"' : '';
    };
  };

  pages.module = async function (content) {
    var weeks = content.weeks;
    var n = parseInt(new URLSearchParams(location.search).get('week'), 10);
    if (!(n >= 1 && n <= weeks.length)) n = Math.max(1, Math.min(weeks.length, currentWeek()));
    var w = weeks[n - 1], u = S.user(), i = n - 1;
    var prog = await loadProgress(); prog.modules = prog.modules || {};
    var tasks = content.assignments.filter(function (a) { return +a.week === n; });
    var subs = u && u.role === 'intern' ? latestByAssignment(await S.mySubmissions()) : {};
    document.title = 'Week ' + n + ': ' + w.title + ' · MRP Internship Hub';
    var isCur = n === currentWeek() && Date.now() <= END;

    function mp() { return (prog.modules[n] = prog.modules[n] || { done: {} }); }
    function chk(key, label) {
      var on = (((prog.modules[n] || {}).done) || {})[key];
      return '<input type="checkbox" data-key="' + key + '"' + (on ? ' checked' : '') + ' aria-label="Mark done: ' + esc(label) + '">';
    }

    var sessions = w.sessions.map(function (s) {
      var sc = schedFor(content, s.course), t = sc ? sessionDate(i, sc.day) : null;
      return { s: s, sc: sc, t: t };
    }).sort(function (a, b) { return (a.t || 0) - (b.t || 0); });

    var html = '<p class="crumb"><a href="learning.html">&larr; All weekly modules</a></p>' +
      '<div class="muted">Week ' + n + ' of ' + weeks.length + ' · ' + weekRange(i) + '</div>' +
      '<h1 class="page-title" style="margin-top:.2em">' + esc(w.title) + '</h1>' +
      '<div class="row" id="mod-pills"></div>' +
      '<p class="lead">' + esc(w.summary) + '</p>' +
      '<div class="card" id="mod-progress"></div><div id="mod-hint" aria-live="polite"></div>' +
      (w.test ? '<p class="note"><strong>Milestone test:</strong> ' + esc(w.test) + '</p>' : '') +
      (w.note ? '<p class="note">' + esc(w.note) + '</p>' : '') +
      (EX && EX.forWeek(n) ? '<h2>Watch: ' + esc(EX.list[EX.forWeek(n)].title) + ' in 30 seconds</h2><div class="explainer-wrap" id="mod-explainer"></div>' : '') +

      '<h2>What you will learn</h2><ul class="objectives">' + w.objectives.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul>' +

      '<h2>Live sessions this week</h2><div class="grid">' + sessions.map(function (x) {
        return '<div class="card session"><div class="muted">' + esc(x.s.course) + '</div><h3>' + esc(x.s.topic) + '</h3>' +
          (x.sc ? '<div class="when">' + sessionWhen(content, x.sc, x.t) + '</div>' : '') +
          '<ul>' + (x.s.points || []).map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
          (x.sc && safeUrl(x.sc.zoom) ? '<a class="btn secondary" href="' + esc(x.sc.zoom) + '" target="_blank" rel="noopener">Join on Zoom</a>' : '') + '</div>';
      }).join('') + '</div>' +

      '<h2>Materials</h2><p class="muted">Tick each item when you have finished it.</p><ul class="checklist">' + w.materials.map(function (m, k) {
        return '<li>' + chk('m' + k, m.label) + '<div><span class="badge">' + esc(m.type || 'Link') + '</span>' + linkHtml(m.label, m.url) +
          (videoEmbed(m.url) ? '<button type="button" class="watch-btn" data-video="' + esc(m.url) + '" data-title="' + esc(m.label) + '" data-done="m' + k + '">&#9654; Watch here</button>' : '') + '</div></li>';
      }).join('') + '</ul>' +

      '<h2>Independent study plan</h2><p class="muted">About ' + Math.round(w.study.reduce(function (t, s) { return t + (+s.mins || 0); }, 0) / 60) + ' hours across the week. Tick each day when it is done.</p>' +
      '<div class="wrap"><table class="study"><tr><th style="width:3em">Done</th><th>Day</th><th>Task</th><th>Time</th></tr>' + w.study.map(function (s, k) {
        return '<tr><td>' + chk('s' + k, s.day) + '</td><td>' + esc(s.day) + '</td><td>' + esc(s.task) + '</td><td>' + (s.mins ? esc(s.mins) + ' min' : '') + '</td></tr>';
      }).join('') + '</table></div>' +

      (w.terms.length ? '<h2>Key terms</h2><dl class="terms">' + w.terms.map(function (t) { return '<div class="card"><dt>' + esc(t.term) + '</dt><dd>' + esc(t.def) + '</dd></div>'; }).join('') + '</dl>' : '') +

      (w.quiz.length ? '<h2>Self-check quiz</h2><p class="muted">Check your understanding. Your best score is saved, and you can retake it as often as you like.</p><form class="quiz" id="quiz">' +
        w.quiz.map(function (q, k) {
          // Show options in a random order; each radio keeps its original index as its value.
          var order = (q.options || []).map(function (_, j) { return j; });
          for (var x = order.length - 1; x > 0; x--) { var r = Math.floor(Math.random() * (x + 1)), tmp = order[x]; order[x] = order[r]; order[r] = tmp; }
          return '<fieldset data-q="' + k + '"><legend>' + (k + 1) + '. ' + esc(q.q) + '</legend>' + order.map(function (j) {
            return '<label><input type="radio" name="q' + k + '" value="' + j + '"> ' + esc(q.options[j]) + '</label>';
          }).join('') + '<div class="fb"></div></fieldset>';
        }).join('') + '<p class="row"><button type="submit">Check my answers</button> <button type="button" class="secondary" id="quiz-reset">Try again</button> <span id="quiz-score" aria-live="polite"></span></p></form>' : '') +

      '<h2>Assignment</h2>' + (tasks.length ? tasks.map(function (a) {
        var s = subs[a.id], action;
        if (!u) action = '<a class="btn" href="login.html?next=assignments.html">Sign in to submit</a>';
        else if (u.role === 'instructor') action = '<a class="btn secondary" href="instructor.html">Open course workspace</a>';
        else if (u.role === 'ta') action = '<a class="btn secondary" href="ta.html">Open assigned intern workspace</a>';
        else if (isStaffUser(u)) action = '<a class="btn secondary" href="staff.html#submissions">Review submissions</a>';
        else action = (s ? statusPill(s.status) + ' ' : '') + '<a class="btn' + (s ? ' secondary' : '') + '" href="assignments.html">' + (s ? 'Resubmit' : 'Submit') + ' on the Assignments page</a>' +
          (s && s.feedback ? '<p><strong>Feedback:</strong> ' + esc(s.feedback) + '</p>' : '');
        return '<div class="card"><div class="muted">' + esc(a.course) + ' · due ' + (fmtDate(a.due) || '–') + '</div><h3>' + esc(a.task) + '</h3>' +
          (a.details ? '<p>' + esc(a.details) + '</p>' : '') + '<div class="row">' + action + '</div></div>';
      }).join('') : '<p class="muted">No assignment this week.</p>') +

      '<div class="card" style="margin-top:24px"><div class="row" style="justify-content:space-between"><div><strong>Finished this week?</strong><div class="muted">Mark the week complete when you have done the materials, study plan and quiz.</div></div><button id="complete"></button></div></div>' +
      '<p class="muted">Stuck? Ask your Teaching Assistant, or see <a href="support.html">Get help</a>.</p>' +
      '<nav class="pager" aria-label="Weeks">' + (n > 1 ? '<a href="module.html?week=' + (n - 1) + '">&larr; Week ' + (n - 1) + ': ' + esc(weeks[n - 2].title) + '</a>' : '<span></span>') +
      (n < weeks.length ? '<a href="module.html?week=' + (n + 1) + '">Week ' + (n + 1) + ': ' + esc(weeks[n].title) + ' &rarr;</a>' : '<span></span>') + '</nav>';
    $('#module').innerHTML = html;
    if (EX && EX.forWeek(n)) EX.mount($('#mod-explainer'), EX.forWeek(n));
    $('#module').addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-video]'); if (!b) return;
      openVideo(b.getAttribute('data-video'), b.getAttribute('data-title'));
      var box = $('input[data-key="' + b.getAttribute('data-done') + '"]');
      if (box && !box.checked) { box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); }
    });

    function refresh() {
      var st = modState(prog, n, w);
      $('#mod-progress').innerHTML = '<div class="row" style="justify-content:space-between"><strong>Your progress this week</strong><span class="muted">' +
        st.count + ' of ' + st.total + ' items done' + (st.quiz ? ' · Quiz best ' + st.quiz.best + '/' + st.quiz.total : '') + '</span></div>' + bar(st.pct) +
        '<div class="muted" style="margin-top:4px">' + (u ? 'Saved to your account.' : 'Saved in this browser. <a href="login.html?next=' + encodeURIComponent('module.html?week=' + n) + '">Sign in</a> to keep it with your account.') + '</div>';
      $('#mod-pills').innerHTML = (isCur ? pill('This week', 'warn') : '') + (st.complete ? pill('Completed', 'ok') : '') + (w.test ? pill('Milestone test', 'bad') : '');
      $('#complete').textContent = st.complete ? 'Completed ✓ (undo)' : 'Mark week ' + n + ' complete';
      $('#complete').className = st.complete ? 'secondary' : '';
    }
    refresh();

    $('#module').addEventListener('change', function (e) {
      var key = e.target.getAttribute('data-key'); if (!key) return;
      var m = mp(); m.done = m.done || {}; m.done[key] = e.target.checked;
      var st = modState(prog, n, w);
      msg($('#mod-hint'), st.count === st.total && st.total && !m.complete ? 'Checklist finished! Take the quiz, then mark the week complete.' : '');
      saveProgress(prog); refresh();
    });
    $('#complete').onclick = function () { var m = mp(); m.complete = !m.complete; msg($('#mod-hint'), ''); saveProgress(prog); refresh(); };

    var quiz = $('#quiz');
    if (quiz) {
      quiz.onsubmit = function (e) {
        e.preventDefault();
        var score = 0, unanswered = 0;
        w.quiz.forEach(function (q, k) {
          var fs = $('fieldset[data-q="' + k + '"]', quiz), picked = $('input:checked', fs), fb = $('.fb', fs);
          fs.classList.remove('right', 'wrong');
          if (!picked) { unanswered++; fb.innerHTML = '<span class="muted">Choose an answer.</span>'; return; }
          var ok = +picked.value === +q.answer; if (ok) score++;
          fs.classList.add(ok ? 'right' : 'wrong');
          fb.innerHTML = (ok ? '<strong class="ok-text">Correct.</strong> ' : '<strong class="bad-text">Not quite.</strong> The answer is "' + esc(q.options[q.answer]) + '". ') + esc(q.explain || '');
        });
        if (unanswered) { $('#quiz-score').textContent = 'Please answer every question (' + unanswered + ' left).'; return; }
        var m = mp(), best = m.quiz ? Math.max(m.quiz.best, score) : score;
        m.quiz = { best: best, last: score, total: w.quiz.length, at: new Date().toISOString() };
        saveProgress(prog); refresh();
        $('#quiz-score').innerHTML = '<strong>You scored ' + score + ' of ' + w.quiz.length + '.</strong> ' + (score === w.quiz.length ? 'Excellent!' : score / w.quiz.length >= 0.8 ? 'Well done.' : 'Review the key terms and materials, then try again.');
      };
      $('#quiz-reset').onclick = function () {
        quiz.reset(); $$('fieldset', quiz).forEach(function (f) { f.classList.remove('right', 'wrong'); $('.fb', f).innerHTML = ''; }); $('#quiz-score').textContent = '';
      };
    }
  };

  pages.schedule = async function (content) {
    var ns = nextSessionHtml(content);
    if (ns) { $('#next-session').innerHTML = ns; $('#next-session').classList.remove('hidden'); }
    var cc = content.clockChange ? parseDate(content.clockChange) : null;
    var before = cc ? 'Ghana, to ' + new Date(cc.getTime() - DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : 'Ghana';
    var after = cc ? 'Ghana, from ' + cc.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : 'Ghana (later)';
        $('#schedule').innerHTML = '<tr><th>Day</th><th>Session (Zoom)</th><th>Mountain Time</th><th>Link</th></tr>' +
      (content.schedule || []).map(function (s) {
              return '<tr><td>' + esc(s.day) + '</td><td>' + esc(s.course) + '</td><td>' + esc(s.mt) + '</td><td>' +
          (safeUrl(s.zoom) ? '<a href="' + esc(s.zoom) + '" target="_blank" rel="noopener">Join</a>' : '<span class="muted">Coming soon</span>') + '</td></tr>';
      }).join('');
    // Week-by-week calendar of topics.
    $('#calendar').innerHTML = '<tr><th>Week</th><th>Dates</th>' + (content.schedule || []).map(function (s) { return '<th>' + esc(s.day) + ': ' + esc(s.course) + '</th>'; }).join('') + '</tr>' +
      content.weeks.map(function (w, i) {
        return '<tr' + (i + 1 === currentWeek() && Date.now() <= END ? ' class="current-row"' : '') + '><td><a href="module.html?week=' + (i + 1) + '">' + (i + 1) + '</a></td><td>' + weekRange(i) + '</td>' +
          (content.schedule || []).map(function (s) {
            var ses = w.sessions.filter(function (x) { return x.course === s.course; })[0], t = sessionDate(i, s.day);
            return '<td>' + (t ? '<span class="muted">' + fmtDay(t) + '</span><br>' : '') + (ses ? esc(ses.topic) : '<span class="muted">–</span>') + '</td>';
          }).join('') + '</tr>';
      }).join('');
  };

  pages.assignments = async function (content) {
    var u = S.user();
    var currentCohort = null, cohortChoices = [], myAllSubmissions = [];
    if (u && u.role === 'intern') {
      var membershipData = null;
      try { membershipData = JSON.parse(localStorage.getItem('mrpHubPeopleAssignments_v1') || 'null'); } catch (e) {}
      var cohorts = membershipData && membershipData.cohorts || [{ id: 'cohort-13', name: 'Cohort 13', state: 'Historical' }];
      var memberships = membershipData && membershipData.roster || { 'cohort-13': ['u_intern', 'u_a', 'u_b', 'u_c'] };
      cohortChoices = cohorts.filter(function (c) { return (memberships[c.id] || []).indexOf(u.uid) >= 0; });
      myAllSubmissions = await S.mySubmissions();
      var chosen = null;
      try { chosen = localStorage.getItem('mrpHubSelectedCohort_' + u.uid); } catch (e) {}
      currentCohort = cohortChoices.filter(function (c) { return c.id === chosen; })[0] || cohortChoices.filter(function (c) { return c.state === 'Active'; })[0] || cohortChoices[0] || null;
      if (currentCohort) {
        if (cohortChoices.length > 1) $('#assignment-cohort').innerHTML = '<div class="field" style="max-width:420px"><label for="intern-cohort-select">My cohort</label><select id="intern-cohort-select">' + cohortChoices.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === currentCohort.id ? ' selected' : '') + '>' + esc(c.name) + ' · ' + esc(c.state) + '</option>'; }).join('') + '</select></div><p id="assignment-cohort-state" class="muted"></p>';
        else $('#assignment-cohort').innerHTML = '<p class="note">Your cohort: <strong>' + esc(currentCohort.name) + '</strong> · ' + esc(currentCohort.state) + '</p>';
      } else $('#assignment-cohort').innerHTML = '<p class="note">No cohort is linked to your account yet. Ask the Internship Coordinator for an invitation or enrollment.</p>';
    }
    var peopleData = null;
    try { peopleData = JSON.parse(localStorage.getItem('mrpHubPeopleAssignments_v1') || 'null'); } catch (e) {}
    var roleCourse = u && u.role === 'instructor' ? (u.assignedCourse || '') : '';
    var normalizeCourse = function (s) { s = String(s || '').toLowerCase(); return s.indexOf('quick') >= 0 ? 'quickbooks' : s.indexOf('soft') >= 0 ? 'soft-skills' : s.indexOf('account') >= 0 || s.indexOf('bookkeep') >= 0 ? 'accounting' : s.replace(/[^a-z0-9]+/g, '-'); };
    var list = u && u.role === 'intern' ? (currentCohort ? await S.getAssignmentsForCohort(currentCohort.id) : []) : content.assignments.slice();
    var instructorCohorts = u && u.role === 'instructor' && peopleData ? (peopleData.courseInstructors || []).filter(function (a) { return a.instructorId === u.uid && normalizeCourse(a.courseId) === normalizeCourse(roleCourse); }).map(function (a) { return a.cohortId; }) : [];
    if (u && u.role === 'instructor' && !instructorCohorts.length) instructorCohorts = ['cohort-13','cohort-14'];
    var selectedRoleCohort = null;
    if (u && ['ta','admin','manager','coordinator','staff','instructor'].indexOf(u.role) >= 0) {
      var available = peopleData && peopleData.cohorts || [{id:'cohort-13',name:'Cohort 13',state:'Historical'},{id:'cohort-14',name:'Cohort 14',state:'Planning'},{id:'cohort-15',name:'Cohort 15',state:'Planning'}];
      if (u.role === 'instructor') available = available.filter(function (c) { return instructorCohorts.indexOf(c.id) >= 0; });
      if (u.role === 'ta') { var taLinks = peopleData && peopleData.assignments || []; var taCohorts = taLinks.filter(function (a) { return a.taId === u.uid && a.status !== 'Ended' && a.status !== 'Reassigned'; }).map(function (a) { return a.cohortId; }); available = available.filter(function (c) { return taCohorts.indexOf(c.id) >= 0; }); }
      selectedRoleCohort = available.filter(function (c) { return c.state === 'Active'; })[0] || available.filter(function (c) { return c.state !== 'Archived'; })[0] || available[0] || null;
      if (available.length) $('#role-cohort-tools').innerHTML = '<div class="field" style="max-width:420px"><label for="role-cohort-select">Working cohort</label><select id="role-cohort-select">' + available.map(function (c) { return '<option value="' + esc(c.id) + '"' + (selectedRoleCohort && c.id === selectedRoleCohort.id ? ' selected' : '') + '>' + esc(c.name) + ' · ' + esc(c.state) + '</option>'; }).join('') + '</select></div>';
    }
    list = list.slice().sort(function (a, b) { return a.week - b.week; });
    var cohortSubmissions = function () { return currentCohort ? myAllSubmissions.filter(function (s) { return (s.cohortId || 'cohort-13') === currentCohort.id; }) : []; };
    var subs = u && u.role === 'intern' ? latestByAssignment(cohortSubmissions()) : {};
    var testWeeks = content.weeks.map(function (w, i) { return w.test ? '<li><a href="module.html?week=' + (i + 1) + '">Week ' + (i + 1) + '</a>: ' + esc(w.test) + '</li>' : ''; }).join('');
    if (testWeeks) $('#test-weeks').innerHTML = '<ul style="margin:.4em 0 0">' + testWeeks + '</ul>';

    function draw() {
      $('#assign-table').innerHTML = '<tr><th>Week</th><th>Task</th><th>Course</th><th>Due</th><th>Submit</th></tr>' +
        (list.length ? list.map(function (a) {
          var cell;
          if (!u) cell = '<a href="login.html?next=assignments.html">Sign in to submit</a>';
          else if (u.role === 'instructor') cell = '<a href="instructor.html">Open course workspace</a>';
          else if (u.role === 'ta') cell = '<a href="ta.html">Open assigned intern workspace</a>';
          else if (isStaffUser(u)) cell = '<a href="staff.html">Review on Staff page</a>';
          else if (currentCohort && (currentCohort.state === 'Historical' || currentCohort.state === 'Archived')) cell = statusPill(subs[a.id] && subs[a.id].status || 'Read-only');
          else if (currentCohort && currentCohort.state !== 'Active') cell = '<span class="muted">Submissions open when this cohort starts</span>';
          else if (subs[a.id]) cell = statusPill(subs[a.id].status) + ' <button class="secondary" data-submit="' + esc(a.id) + '">Resubmit</button>';
          else cell = '<button data-submit="' + esc(a.id) + '">Submit</button>' + (isPast(a.due) ? ' ' + pill('Late', 'bad') : '');
          return '<tr><td><a href="module.html?week=' + esc(a.week) + '">' + esc(a.week) + '</a></td><td><strong>' + esc(a.task) + '</strong>' + (a.details ? '<br><span class="muted">' + esc(a.details) + '</span>' : '') + '</td><td>' + esc(a.course) + '</td><td>' + (fmtDate(a.due) || '&ndash;') + '</td><td>' + cell + '</td></tr>';
        }).join('') : '<tr><td colspan="5" class="muted">No assignments yet.</td></tr>');
    }
    draw();
    var internCohortSelect = $('#intern-cohort-select');
    var cohortStateNote = $('#assignment-cohort-state'); if (cohortStateNote && currentCohort) cohortStateNote.textContent = 'Selected cohort: ' + currentCohort.name + ' · ' + currentCohort.state;
    if (internCohortSelect) internCohortSelect.onchange = async function () {
      currentCohort = cohortChoices.filter(function (c) { return c.id === internCohortSelect.value; })[0];
      try { localStorage.setItem('mrpHubSelectedCohort_' + u.uid, currentCohort.id); } catch (e) {}
      list = await S.getAssignmentsForCohort(currentCohort.id); list.sort(function (a,b) { return a.week - b.week; }); subs = latestByAssignment(cohortSubmissions()); draw();
      cohortStateNote = $('#assignment-cohort-state'); if (cohortStateNote) cohortStateNote.textContent = 'Selected cohort: ' + currentCohort.name + ' · ' + currentCohort.state;
    };

    var dlg = $('#submit-dialog'), form = $('#submit-form'), current = null;
    $('#assign-table').onclick = function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-submit'); if (!id) return;
      current = id; form.reset(); msg($('#submit-msg'), '');
      var selectedAssignment = list.filter(function (a) { return a.id === id; })[0];
      $('#submit-title').textContent = selectedAssignment ? selectedAssignment.task : assignmentName(content, id);
      dlg.showModal();
    };
    $('#submit-cancel').onclick = function () { dlg.close(); };
    form.onsubmit = async function (e) {
      e.preventDefault();
      var link = form.link.value.trim();
      if (!safeUrl(link)) { msg($('#submit-msg'), 'Please paste a full link starting with https://', 'err'); return; }
      var btn = $('button[type=submit]', form); btn.disabled = true;
      try {
        if (!currentCohort || currentCohort.state !== 'Active') throw new Error('This cohort is not open for submissions.');
        var rec = await S.addSubmission({ assignmentId: current, cohortId: currentCohort.id, link: link, note: form.note.value.trim() });
        myAllSubmissions.push(rec); subs[current] = rec; draw(); dlg.close();
        msg($('#assign-msg'), 'Submitted. Your Teaching Assistant can now see it, and feedback will appear on your My progress page.');
      } catch (err) { msg($('#submit-msg'), err.message, 'err'); }
      btn.disabled = false;
    };

    /* certification + typing trackers */
    var prog = await loadProgress();
    prog.certs = prog.certs || {}; prog.wpm = prog.wpm || [];
    $('#tracker-where').textContent = u ? 'Saved to your account.' : 'You are not signed in, so these are saved in this browser only. Sign in to keep them with your account.';
    $('#certs').innerHTML = content.certifications.map(function (c, i) {
      return '<tr><th>' + esc(c) + '</th><td><select data-i="' + i + '" aria-label="' + esc(c) + ' status">' +
        ['Not started', 'Studying', 'Passed'].map(function (o) { return '<option' + (prog.certs[i] === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') +
        '</select></td></tr>';
    }).join('');
    $('#certs').onchange = function (e) { prog.certs[e.target.getAttribute('data-i')] = e.target.value; saveProgress(prog); };

    if (safeUrl(content.typingTestUrl)) $('#typing-link').innerHTML = 'Take a test at ' + linkHtml(content.typingTestUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''), content.typingTestUrl) + ', then save your result.';
    function drawScores() {
      var v = prog.wpm.map(function (s) { return s.wpm; });
      $('#scores').textContent = v.length ? 'Your scores: ' + v.join(', ') + '. Best: ' + Math.max.apply(null, v) + ' words per minute.' : 'No scores yet. Take a typing test, then save your result.';
    }
    drawScores();
    $('#add').onclick = function () {
      var v = Math.round(+$('#wpm').value);
      if (v > 0 && v <= 250) { prog.wpm.push({ wpm: v, date: new Date().toISOString() }); saveProgress(prog); $('#wpm').value = ''; drawScores(); }
    };
    $('#wpm').onkeydown = function (e) { if (e.key === 'Enter') $('#add').click(); };
  };

  pages.ta = async function (content) {
    if (!gate('ta')) return;
    var user = S.user(), peopleDemo = null;
    try { peopleDemo = JSON.parse(localStorage.getItem('mrpHubPeopleAssignments_v1') || 'null'); } catch (e) {}
    var assigned = peopleDemo && peopleDemo.assignments ? peopleDemo.assignments.filter(function (a) { return a.taId === user.uid && a.status !== 'Ended' && a.status !== 'Reassigned'; }) : [];
    if (!peopleDemo) assigned = [{ id: 'ta-a-c13', cohortId: 'cohort-13', internUid: 'u_a', taId: user.uid, courseId: 'bookkeeping-accounting' }, { id: 'ta-b-c13', cohortId: 'cohort-13', internUid: 'u_b', taId: user.uid, courseId: 'quickbooks' }];
    var ids = [], cohortIds = [], courseIds = [];
    assigned.forEach(function (a) { if (ids.indexOf(a.internUid) < 0) ids.push(a.internUid); if (cohortIds.indexOf(a.cohortId) < 0) cohortIds.push(a.cohortId); if (courseIds.indexOf(a.courseId) < 0) courseIds.push(a.courseId); });
    var loaded = await Promise.all([S.listInterns(), S.allRecords(), S.allSubmissions()]);
    var interns = loaded[0].filter(function (i) { return ids.indexOf(i.uid) >= 0; }), records = loaded[1] || {}, submissions = loaded[2].filter(function (s) { return ids.indexOf(s.uid) >= 0; });
    var cohortName = function (id) { var c = peopleDemo && peopleDemo.cohorts && peopleDemo.cohorts.filter(function (x) { return x.id === id; })[0]; return c ? c.name : id.replace('cohort-', 'Cohort '); };
    var cohortState = function (id) { var c = peopleDemo && peopleDemo.cohorts && peopleDemo.cohorts.filter(function (x) { return x.id === id; })[0]; return c ? c.state : id === 'cohort-13' ? 'Historical' : 'Planning'; };
    $('#ta-content').innerHTML = '<p class="note"><strong>TA scope demonstration:</strong> ' + esc(user.name) + ' · assigned cohorts: ' + (cohortIds.map(cohortName).map(esc).join(', ') || 'none') + '. Attendance and submissions below are limited to the demo assignment list. This browser-side filter is not production security.</p>' +
      '<h2>My assigned interns</h2><div class="wrap"><table id="ta-roster"><tr><th>Intern</th><th>Cohort</th><th>Assigned course(s)</th><th>Attendance</th><th>Submissions</th><th>Follow-up</th><th></th></tr></table></div>' +
      '<h2>Assigned interns’ submissions</h2><p class="row"><label for="ta-course-filter">Course</label><select id="ta-course-filter"><option value="All">All courses</option></select><label for="ta-status-filter">Status</label><select id="ta-status-filter"><option value="All">All statuses</option><option>Submitted</option><option>Reviewed</option><option>Needs revision</option></select></p><div class="wrap"><table id="ta-submissions"></table></div><div id="ta-sub-msg" aria-live="polite"></div>';
    var rosterRows = [];
    assigned.forEach(function (a) { if (!rosterRows.some(function (r) { return r.uid === a.internUid && r.cohortId === a.cohortId; })) rosterRows.push({ uid: a.internUid, cohortId: a.cohortId }); });
    var courseName = function (id) { return ({ 'bookkeeping-accounting': 'Bookkeeping/Accounting', 'quickbooks': 'QuickBooks', 'disciple-soft-skills': 'Disciple Soft Skills' })[id] || id; };
    function submissionCourse(s) { var a = content.assignments.filter(function (x) { return x.id === s.assignmentId; })[0]; return a && a.course || 'Unassigned'; }
    var taCourse = $('#ta-course-filter'), allCourses = [];
    content.assignments.forEach(function (a) { if (a.course && allCourses.indexOf(a.course) < 0) allCourses.push(a.course); });
    allCourses.sort().forEach(function (c) { var op = document.createElement('option'); op.value = c; op.textContent = c; taCourse.appendChild(op); });
    function drawTARoster() {
      $('#ta-roster').innerHTML = '<tr><th>Intern</th><th>Cohort</th><th>Assigned course(s)</th><th>Attendance</th><th>Submissions</th><th>Follow-up</th><th></th></tr>' + (rosterRows.length ? rosterRows.map(function (r) {
        var i = interns.filter(function (x) { return x.uid === r.uid; })[0], rec = records[r.uid] || {}, stat = attendanceStats(rec), courseLabels = 'All programme courses';
        var readonly = cohortState(r.cohortId) === 'Archived';
        return '<tr><td>' + esc(i ? i.name : r.uid) + '</td><td>' + esc(cohortName(r.cohortId)) + '</td><td>' + esc(courseLabels) + '</td><td>' + (stat.held ? stat.pct + '%' : 'Not recorded') + '</td><td>' + submissions.filter(function (s) { return s.uid === r.uid; }).length + '</td><td>' + (rec.followUp ? pill('Follow-up', 'bad') : pill('Clear', 'ok')) + '</td><td>' + (readonly ? 'Read-only' : '<button class="secondary" data-attendance="' + esc(r.uid) + '" data-cohort="' + esc(r.cohortId) + '">Record attendance</button>') + '</td></tr>';
      }).join('') : '<tr><td colspan="7">No interns are assigned to this TA account in the demo assignment list.</td></tr>');
    }
    function drawTASubmissions() {
      var course = taCourse.value, status = $('#ta-status-filter').value;
      var list = submissions.filter(function (s) { return (course === 'All' || submissionCourse(s) === course) && (status === 'All' || s.status === status); }).sort(function (a,b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
      $('#ta-submissions').innerHTML = '<tr><th>Intern</th><th>Course</th><th>Assignment</th><th>Submitted</th><th>Work</th><th>Status and feedback</th></tr>' + (list.length ? list.map(function (s) {
        var i = interns.filter(function (x) { return x.uid === s.uid; })[0];
        var readonly = cohortState(s.cohortId || 'cohort-13') === 'Archived';
        return '<tr data-ta-sub="' + esc(s.id) + '"><td>' + esc(i ? i.name : s.name) + '</td><td>' + esc(submissionCourse(s)) + '</td><td>' + esc(assignmentName(content, s.assignmentId)) + '</td><td>' + fmtDate(s.submittedAt, true) + '</td><td>' + linkHtml('Open', s.link) + '</td><td>' + (readonly ? pill(esc(s.status), '') + '<p>' + esc(s.feedback || 'No feedback recorded.') + '</p>' : '<select aria-label="Status">' + ['Submitted','Reviewed','Needs revision'].map(function (v) { return '<option' + (s.status === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '<textarea aria-label="Feedback" placeholder="Feedback for the intern" style="min-height:60px;margin-top:6px">' + esc(s.feedback || '') + '</textarea><button class="save-ta-sub">Save review</button>') + '</td></tr>';
      }).join('') : '<tr><td colspan="6">No submissions match this TA’s assignments and filters.</td></tr>');
    }
    drawTARoster(); drawTASubmissions();
    $('#ta-course-filter').onchange = drawTASubmissions; $('#ta-status-filter').onchange = drawTASubmissions;
    var dialog = $('#ta-attendance-dialog'), attendanceForm = $('#ta-attendance-form'), editingUid = null;
    $('#ta-roster').onclick = function (e) {
      var uid = e.target.getAttribute && e.target.getAttribute('data-attendance'); if (!uid) return;
      var attendanceCohortId = e.target.getAttribute('data-cohort'); if (cohortState(attendanceCohortId) === 'Archived') return;
      editingUid = uid; var rec = records[uid] || {}, checks = '';
      for (var w = 1; w <= cfg.weeks; w++) checks += '<label><input type="checkbox" name="ta-week" value="' + w + '"' + (rec.attendance && rec.attendance[w] ? ' checked' : '') + '> ' + w + '</label>';
      $('#ta-attendance-title').textContent = 'Record attendance · ' + ((interns.filter(function (x) { return x.uid === uid; })[0] || {}).name || 'assigned intern');
      $('#ta-attendance-weeks').innerHTML = checks; dialog.showModal();
    };
    $('#ta-attendance-cancel').onclick = function () { dialog.close(); };
    attendanceForm.onsubmit = async function (e) {
      e.preventDefault(); var old = records[editingUid] || {}, rec = { attendance: {}, tests: old.tests || {}, followUp: !!old.followUp, notes: old.notes || '' };
      $$('input[name="ta-week"]', attendanceForm).forEach(function (c) { if (c.checked) rec.attendance[c.value] = true; });
      try { await S.saveRecord(editingUid, rec); records[editingUid] = rec; drawTARoster(); dialog.close(); }
      catch (err) { msg($('#ta-attendance-msg'), err.message, 'err'); }
    };
    $('#ta-submissions').onclick = async function (e) {
      if (!e.target.classList.contains('save-ta-sub')) return;
      var tr = e.target.closest('tr'), id = tr.getAttribute('data-ta-sub'), patch = { status: $('select', tr).value, feedback: $('textarea', tr).value.trim() };
      try { await S.updateSubmission(id, patch); submissions.forEach(function (s) { if (s.id === id) Object.assign(s, patch); }); drawTASubmissions(); msg($('#ta-sub-msg'), 'Review saved in this browser.'); }
      catch (err) { msg($('#ta-sub-msg'), err.message, 'err'); }
    };
  };

  pages.instructor = async function (content) {
    if (!gate('instructor')) return;
    var u = S.user(), course = u.assignedCourse || '';
    if (!course) { $('#instructor-content').innerHTML = '<p class="note">No course is assigned to this instructor account.</p>'; return; }
    function courseMatch(label) {
      var a = String(label || '').toLowerCase(), b = course.toLowerCase();
      if (b.indexOf('quickbooks') >= 0) return a.indexOf('quickbooks') >= 0;
      if (b.indexOf('accounting') >= 0) return a.indexOf('accounting') >= 0;
      if (b.indexOf('soft') >= 0) return a.indexOf('soft') >= 0;
      return a === b;
    }
    var peopleDemo = null;
    try { peopleDemo = JSON.parse(localStorage.getItem('mrpHubPeopleAssignments_v1') || 'null'); } catch (e) {}
    var links = peopleDemo && peopleDemo.courseInstructors ? peopleDemo.courseInstructors.filter(function (x) { return x.instructorId === u.uid && courseMatch(x.courseId); }) : [];
    if (!links.length && !peopleDemo) links = [{ cohortId: 'cohort-13', courseId: course }, { cohortId: 'cohort-14', courseId: course }];
    var cohortDirectory = peopleDemo && peopleDemo.cohorts || [{ id: 'cohort-13', name: 'Cohort 13', state: 'Historical' }, { id: 'cohort-14', name: 'Cohort 14', state: 'Planning' }];
    var availableCohorts = links.map(function (l) { return cohortDirectory.filter(function (c) { return c.id === l.cohortId; })[0] || { id: l.cohortId, name: l.cohortId, state: 'Planning' }; });
    if (!availableCohorts.length) { $('#instructor-content').innerHTML = '<p class="note">No cohorts are assigned to this course account yet. A power user assigns the instructor to the course for each cohort.</p>'; return; }
    availableCohorts.sort(function (a,b) { var rank = { Active: 0, Planning: 1, Historical: 2, Archived: 3 }; var ra = rank[a.state] == null ? 9 : rank[a.state], rb = rank[b.state] == null ? 9 : rank[b.state]; return ra - rb; });
    var selectedCohort = availableCohorts[0], courseAssignments = [], allSubmissions = await S.allSubmissions(), reviewQueue = [];
    var schedule = (content.schedule || []).filter(function (s) { return courseMatch(s.course); });
    var weekOptions = content.weeks.map(function (_, i) { return '<option value="' + (i + 1) + '">Week ' + (i + 1) + '</option>'; }).join('');
    $('#instructor-content').innerHTML = '<p class="note"><strong>Course scope demonstration:</strong> signed in as ' + esc(u.name) + ' · assigned course: <strong>' + esc(course) + '</strong>. Course assignment and review access is also scoped to cohorts assigned to this instructor.</p><div class="field" style="max-width:400px"><label for="instructor-cohort">Working cohort</label><select id="instructor-cohort">' + availableCohorts.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + ' · ' + esc(c.state) + '</option>'; }).join('') + '</select></div><div id="instructor-cohort-status"></div>' +
      '<h2>Course schedule</h2>' + (schedule.length ? '<div class="wrap"><table><tr><th>Day</th><th>Session</th><th>Mountain Time</th><th>Ghana time</th></tr>' + schedule.map(function (s) { return '<tr><td>' + esc(s.day) + '</td><td>' + esc(s.course) + '</td><td>' + esc(s.mt || '') + '</td><td>' + esc(s.ghanaBefore || '') + ' / ' + esc(s.ghanaAfter || '') + '</td></tr>'; }).join('') + '</table></div>' : '<p class="muted">No schedule entries match this course.</p>') +
      '<h2>Course lessons</h2><div class="wrap"><table id="instructor-lessons"><tr><th>Week</th><th>Course sessions</th></tr></table></div>' +
      '<h2>Manage course assignments</h2><p class="muted">Add new work or edit its week, task, due date, and instructions. Existing submission references remain stable when an assignment is edited.</p><div class="wrap"><table id="instructor-assignment-table"></table></div>' +
      '<form id="instructor-add-assignment" class="card"><h3>Add an assignment</h3><div class="row"><label>Week <select name="week">' + weekOptions + '</select></label><label>Task <input name="task" required></label><label>Due date <input name="due" type="date"></label></div><div class="field"><label>Instructions</label><textarea name="details"></textarea></div><button>Add to ' + esc(course) + '</button></form>' +
      '<h2>Review course submissions</h2><p class="muted">This queue includes submissions from all interns for your course, independent of their TA assignment. Status and feedback are editable, like the TA review queue.</p><p class="row"><label for="instructor-status-filter">Status</label><select id="instructor-status-filter"><option value="All">All statuses</option><option>Submitted</option><option>Reviewed</option><option>Needs revision</option></select></p><div class="wrap"><table id="instructor-submissions"></table></div><div id="instructor-msg" aria-live="polite"></div>' +
      '<p class="muted">Assignments are stored as cohort-specific demo copies, so preparing Cohort 14 does not overwrite Cohort 13. Firebase role and course checks must still enforce all access in production.</p>';
    function drawLessons() {
      var rows = [];
      content.weeks.forEach(function (w, i) { var matches = (w.sessions || []).filter(function (s) { return courseMatch(s.course); }); if (matches.length) rows.push('<tr><td><a href="module.html?week=' + (i + 1) + '">Week ' + (i + 1) + '</a></td><td>' + matches.map(function (s) { return '<strong>' + esc(s.course) + ':</strong> ' + esc(s.topic) + (s.points && s.points.length ? '<ul>' + s.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' : ''); }).join('<hr>') + '</td></tr>'); });
      $('#instructor-lessons').innerHTML = '<tr><th>Week</th><th>Course sessions</th></tr>' + (rows.join('') || '<tr><td colspan="2">No course lessons are available.</td></tr>');
    }
    function drawAssignments() {
      $('#instructor-add-assignment').hidden = selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived';
      $('#instructor-assignment-table').innerHTML = '<tr><th>Week</th><th>Task</th><th>Due</th><th>Instructions</th><th></th></tr>' + (courseAssignments.length ? courseAssignments.map(function (a) {
        return '<tr data-asg-id="' + esc(a.id) + '"><td>' + (selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived' ? esc(a.week) : '<select class="edit-week">' + content.weeks.map(function (_, i) { return '<option value="' + (i + 1) + '"' + (a.week === i + 1 ? ' selected' : '') + '>' + (i + 1) + '</option>'; }).join('') + '</select>') + '</td><td>' + (selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived' ? esc(a.task) : '<input class="edit-task" value="' + esc(a.task) + '">') + '</td><td>' + (selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived' ? fmtDate(a.due) : '<input class="edit-due" type="date" value="' + esc(a.due || '') + '">') + '</td><td>' + (selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived' ? esc(a.details || '') : '<textarea class="edit-details">' + esc(a.details || '') + '</textarea>') + '</td><td>' + (selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived' ? 'Read-only' : '<button type="button" class="save-course-assignment">Save</button>') + '</td></tr>';
      }).join('') : '<tr><td colspan="5">No assignments are set for this course in this cohort.</td></tr>');
    }
    function drawInstructorSubmissions() {
      var ids = courseAssignments.map(function (a) { return a.id; }), selected = $('#instructor-status-filter').value;
      reviewQueue = allSubmissions.filter(function (s) { return (s.cohortId || 'cohort-13') === selectedCohort.id && ids.indexOf(s.assignmentId) >= 0 && (selected === 'All' || s.status === selected); }).sort(function (a,b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
      var readOnly = selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived';
      $('#instructor-submissions').innerHTML = '<tr><th>Intern</th><th>Assignment</th><th>Submitted</th><th>Work</th><th>Status and feedback</th></tr>' + (reviewQueue.length ? reviewQueue.map(function (s) { return '<tr data-sub-id="' + esc(s.id) + '"><td>' + esc(s.name) + '</td><td>' + esc(assignmentName(content, s.assignmentId)) + '</td><td>' + fmtDate(s.submittedAt, true) + '</td><td>' + linkHtml('Open', s.link) + (s.note ? '<br>' + esc(s.note) : '') + '</td><td>' + (readOnly ? pill(esc(s.status), '') + '<p>' + esc(s.feedback || 'No feedback recorded.') + '</p>' : '<select aria-label="Status">' + ['Submitted','Reviewed','Needs revision'].map(function (v) { return '<option' + (s.status === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '<textarea aria-label="Feedback" placeholder="Feedback for the intern" style="min-height:60px;margin-top:6px">' + esc(s.feedback || '') + '</textarea><button type="button" class="save-instructor-review">Save review</button>') + '</td></tr>'; }).join('') : '<tr><td colspan="5">No submissions match this course and status.</td></tr>');
    }
    drawLessons();
    async function loadInstructorCohort() {
      selectedCohort = availableCohorts.filter(function (c) { return c.id === $('#instructor-cohort').value; })[0] || availableCohorts[0];
      courseAssignments = await S.getCourseAssignments(course, selectedCohort.id);
      $('#instructor-cohort-status').innerHTML = selectedCohort.state === 'Archived' ? '<p class="note">This cohort was explicitly archived. Assignments and review records are read-only.</p>' : '<p class="muted">Changes are saved to this cohort’s course assignment set.</p>';
      drawAssignments(); drawInstructorSubmissions();
    }
    $('#instructor-cohort').onchange = function () { loadInstructorCohort().catch(function (err) { msg($('#instructor-msg'), err.message, 'err'); }); };
    loadInstructorCohort();
    $('#instructor-status-filter').onchange = drawInstructorSubmissions;
    $('#instructor-assignment-table').onclick = async function (e) {
      if (!e.target.classList.contains('save-course-assignment')) return;
      if (selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived') return;
      var tr = e.target.closest('tr'), id = tr.getAttribute('data-asg-id'), list = courseAssignments.map(function (a) { return Object.assign({}, a); });
      list.forEach(function (a) { if (a.id === id) { a.week = +$('.edit-week', tr).value; a.task = $('.edit-task', tr).value.trim(); a.due = $('.edit-due', tr).value; a.details = $('.edit-details', tr).value.trim(); } });
      if (!(list.filter(function (a) { return a.id === id; })[0] || {}).task) { msg($('#instructor-msg'), 'Task name is required.', 'err'); return; }
      try { await S.saveCourseAssignments(course, selectedCohort.id, list); courseAssignments = list; drawAssignments(); drawInstructorSubmissions(); msg($('#instructor-msg'), 'Assignment updated for ' + selectedCohort.name + ' only.'); }
      catch (err) { msg($('#instructor-msg'), err.message, 'err'); }
    };
    $('#instructor-add-assignment').onsubmit = async function (e) {
      e.preventDefault(); var f = e.currentTarget;
      if (selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived') { msg($('#instructor-msg'), 'This cohort is read-only.', 'err'); return; }
      var next = courseAssignments.slice(); next.push({ id: selectedCohort.id + '-a' + Date.now().toString(36), cohortId: selectedCohort.id, programmeId: selectedCohort.programmeId || 'bookkeeping-accounting', week: +f.week.value, task: f.task.value.trim(), course: course, due: f.due.value, details: f.details.value.trim() });
      try { await S.saveCourseAssignments(course, selectedCohort.id, next); courseAssignments = next; f.reset(); drawAssignments(); drawInstructorSubmissions(); msg($('#instructor-msg'), 'New assignment added to ' + selectedCohort.name + ' only.'); }
      catch (err) { msg($('#instructor-msg'), err.message, 'err'); }
    };
    $('#instructor-submissions').onclick = async function (e) {
      if (!e.target.classList.contains('save-instructor-review')) return;
      var tr = e.target.closest('tr'), id = tr.getAttribute('data-sub-id'), patch = { status: $('select', tr).value, feedback: $('textarea', tr).value.trim() };
      if (selectedCohort.state === 'Historical' || selectedCohort.state === 'Archived') { msg($('#instructor-msg'), 'This cohort’s submissions are read-only.', 'err'); return; }
      try { await S.updateSubmission(id, patch); allSubmissions.forEach(function (s) { if (s.id === id) Object.assign(s, patch); }); drawInstructorSubmissions(); msg($('#instructor-msg'), 'Feedback saved for this course submission.'); }
      catch (err) { msg($('#instructor-msg'), err.message, 'err'); }
    };
  };

  pages.resources = async function (content) {
    $('#resources').innerHTML = content.resources.map(function (r) {
      return '<div class="card"><h3>' + esc(r.title) + '</h3>' + esc(r.text) +
        ((r.links || []).length ? '<ul>' + r.links.map(function (l) { return '<li>' + linkHtml(l.label, l.url) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    }).join('');
  };

  pages.support = async function (content) {
    $('#contacts').innerHTML = '<tr><th>You need help with</th><th>Contact</th></tr>' + content.contacts.map(function (c) {
      var e = String(c.email || '').trim();
      return '<tr><td>' + esc(c.need) + '</td><td>' + esc(c.contact) + (e ? '<br><a href="mailto:' + esc(e) + '">' + esc(e) + '</a>' : '') + '</td></tr>';
    }).join('');
  };

  pages.login = async function () {
    var u = S.user(), box = $('#auth');
    var landingFor = function (user) { return user.role === 'instructor' ? 'instructor.html' : user.role === 'ta' ? 'ta.html' : user.role === 'intern' ? 'progress.html' : 'staff.html'; };
    var go = function (user) { location.href = nextParam() || landingFor(user); };
    if (u) {
      box.innerHTML = '<div class="card"><h2>You are signed in</h2><p>Signed in as <strong>' + esc(u.name) + '</strong> (' + esc(u.email) + ').</p>' +
        '<p class="row"><a class="btn" href="' + landingFor(u) + '">Continue</a> <button class="secondary" id="so2">Sign out</button></p></div>';
      $('#so2').onclick = async function () { await S.signOut(); location.reload(); };
      return;
    }
    var demoPanel = $('#demo-account-info');
    if (S.mode === 'demo' && demoPanel) {
      demoPanel.classList.remove('hidden');
      $$('[data-demo-email]', demoPanel).forEach(function (b) {
        b.onclick = function () {
          $('#signin-form').email.value = b.getAttribute('data-demo-email');
          $('#signin-form').password.value = 'demo1234';
          $('#signin-form').requestSubmit();
        };
      });
    }
    var tabs = $$('.tabs button');
    tabs.forEach(function (t) {
      t.onclick = function () {
        tabs.forEach(function (x) { x.classList.toggle('on', x === t); });
        $$('.tab').forEach(function (p) { p.classList.toggle('on', p.id === t.getAttribute('data-tab')); });
        msg($('#auth-msg'), '');
      };
    });
    $('#signin-form').onsubmit = async function (e) {
      e.preventDefault(); var f = e.target, b = $('button[type=submit]', f); b.disabled = true;
      try { go(await S.signIn(f.email.value, f.password.value)); } catch (err) { msg($('#auth-msg'), err.message, 'err'); b.disabled = false; }
    };
    $('#signup-form').onsubmit = async function (e) {
      e.preventDefault(); var f = e.target, b = $('button[type=submit]', f);
      if (f.password.value.length < 6) { msg($('#auth-msg'), 'Please choose a password of at least 6 characters.', 'err'); return; }
      b.disabled = true;
      try { go(await S.signUp(f.name.value.trim(), f.email.value, f.password.value)); } catch (err) { msg($('#auth-msg'), err.message, 'err'); b.disabled = false; }
    };
    $('#forgot').onclick = async function () {
      var email = $('#signin-form').email.value.trim();
      if (!email) { msg($('#auth-msg'), 'Type your email address above first, then click "Forgot password?".', 'err'); return; }
      try { await S.resetPassword(email); msg($('#auth-msg'), 'If that address has an account, a reset link is on its way.'); }
      catch (err) { msg($('#auth-msg'), err.message, 'err'); }
    };
  };

  pages.progress = async function (content) {
    if (!gate()) return;
    var u = S.user();
    if (u.role !== 'intern') { $('main').innerHTML = '<div class="auth-box card"><h2>You are signed in as staff</h2><p>Open your role workspace from the navigation.</p><p><a class="btn" href="' + (u.role === 'instructor' ? 'instructor.html' : u.role === 'ta' ? 'ta.html' : 'staff.html') + '">Continue</a></p></div>'; return; }
    var res = await Promise.all([S.getRecord(u.uid), S.mySubmissions(), S.getProgress(u.uid)]);
    var rec = res[0] || {}, mine = res[1], prog = res[2] || {};
    var latest = latestByAssignment(mine), a = attendanceStats(rec);
    var tests = content.tests, nTests = countTrue(rec.tests, tests.length);
    var best = (prog.wpm || []).reduce(function (m, s) { return Math.max(m, s.wpm); }, 0);
    var ms = moduleSummary(prog, content.weeks);
    $('#hello').textContent = u.name;
    $('#stats').innerHTML = [
      ['Weekly modules', ms.complete + ' of ' + content.weeks.length, 'completed' + (ms.quizPct != null ? ' \u00b7 quiz average ' + ms.quizPct + '%' : '')],
      ['Attendance', a.held ? a.pct + '%' : '–', a.attended + ' of ' + a.held + ' weeks so far'],
      ['Assignments', Object.keys(latest).length + ' of ' + content.assignments.length, 'submitted'],
      ['Tests passed', nTests + ' of ' + tests.length, 'pass mark 80%'],
      ['Best typing speed', best ? best + ' wpm' : '–', '<a href="assignments.html#typing">Add a score</a>']
    ].map(function (s) { return '<div class="card"><div class="muted">' + s[0] + '</div><div class="stat">' + esc(s[1]) + '</div><div class="muted">' + s[2] + '</div></div>'; }).join('');

    var att = rec.attendance || {}, cells = '';
    for (var i = 1; i <= a.held; i++) cells += '<div class="card" style="padding:6px;text-align:center"><div class="muted">Wk ' + i + '</div>' + (att[i] ? pill('Present', 'ok') : pill('Absent', 'bad')) + '</div>';
    $('#attendance').innerHTML = cells || '<p class="muted">No sessions yet.</p>';
    $('#tests').innerHTML = tests.map(function (t, i) { return '<li>' + esc(t) + ': ' + (rec.tests && rec.tests[i] ? pill('Passed', 'ok') : pill('Not yet', '')) + '</li>'; }).join('');

    mine.sort(function (x, y) { return x.submittedAt < y.submittedAt ? 1 : -1; });
    $('#my-subs').innerHTML = '<tr><th>Assignment</th><th>Submitted</th><th>Work</th><th>Status</th><th>Feedback</th></tr>' +
      (mine.length ? mine.map(function (s) {
        return '<tr><td>' + esc(assignmentName(content, s.assignmentId)) + '</td><td>' + fmtDate(s.submittedAt, true) + '</td><td>' + linkHtml('Open', s.link) + '</td><td>' + statusPill(s.status) + '</td><td>' + (esc(s.feedback) || '<span class="muted">None yet</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="muted">Nothing submitted yet. <a href="assignments.html">Go to assignments</a>.</td></tr>');
    $('#my-modules').innerHTML = '<tr><th>Week</th><th>Module</th><th style="min-width:140px">Checklist</th><th>Quiz (best)</th><th>Status</th></tr>' +
      content.weeks.map(function (w, i) {
        var st = modState(prog, i + 1, w);
        return '<tr><td>' + (i + 1) + '</td><td><a href="module.html?week=' + (i + 1) + '">' + esc(w.title) + '</a></td><td>' + bar(st.pct) + '<span class="muted">' + st.count + ' of ' + st.total + '</span></td><td>' +
          (st.quiz ? st.quiz.best + ' of ' + st.quiz.total : '<span class="muted">Not taken</span>') + '</td><td>' + (st.complete ? pill('Completed', 'ok') : st.count ? pill('In progress', '') : '<span class="muted">Not started</span>') + '</td></tr>';
      }).join('');
    var certs = prog.certs || {};
    $('#my-certs').innerHTML = content.certifications.map(function (c, i) { return '<li>' + esc(c) + ': ' + esc(certs[i] || 'Not started') + '</li>'; }).join('');
  };

  /* ---------- staff ---------- */
  pages.staff = async function (content) {
    if (!gate('staff')) return;
    var tabs = $$('.tabs button');
    tabs.forEach(function (t) {
      t.onclick = function () {
        tabs.forEach(function (x) { x.classList.toggle('on', x === t); });
        $$('.tab').forEach(function (p) { p.classList.toggle('on', p.id === t.getAttribute('data-tab')); });
        history.replaceState(null, '', '#' + t.getAttribute('data-tab'));
      };
    });
    var want = location.hash.slice(1); tabs.forEach(function (t) { if (t.getAttribute('data-tab') === want) t.click(); });

    var interns = [], records = {}, subs = [], progress = {};
    async function loadAll() {
      var r = await Promise.all([S.listInterns(), S.allRecords(), S.allSubmissions(), S.allProgress()]);
      interns = r[0].sort(function (a, b) { return a.name.localeCompare(b.name); }); records = r[1]; subs = r[2]; progress = r[3] || {};
    }
    try { await loadAll(); } catch (e) { msg($('#dash-msg'), e.message, 'err'); return; }

    /* dashboard */
    function rowData(i) {
      var rec = records[i.uid] || {}, a = attendanceStats(rec);
      var latest = latestByAssignment(subs.filter(function (s) { return s.uid === i.uid; }));
      var overdue = content.assignments.filter(function (x) { return isPast(x.due) && !latest[x.id]; });
      var reasons = [];
      if (rec.followUp) reasons.push('flagged by staff');
      if (a.held && a.pct < cfg.attendanceThreshold) reasons.push('attendance below ' + cfg.attendanceThreshold + '%');
      if (overdue.length) reasons.push(overdue.length + ' overdue');
      return { i: i, rec: rec, a: a, submitted: Object.keys(latest).length, tests: countTrue(rec.tests, content.tests.length), reasons: reasons,
        mods: moduleSummary(progress[i.uid] || {}, content.weeks) };
    }
    function drawDash() {
      var rows = interns.map(rowData);
      var flagged = rows.filter(function (r) { return r.reasons.length; }).length;
      $('#dash-summary').textContent = interns.length + ' intern' + (interns.length === 1 ? '' : 's') + ', ' + flagged + ' need follow-up. Week ' + weeksHeld() + ' of ' + cfg.weeks + '.';
      $('#dash-table').innerHTML = '<tr><th>Intern</th><th>Attendance</th><th>Submissions</th><th>Modules done</th><th>Tests passed</th><th>Follow up</th><th></th></tr>' +
        (rows.length ? rows.map(function (r) {
          return '<tr><td>' + esc(r.i.name) + '<br><span class="muted">' + esc(r.i.email) + '</span></td><td>' + (r.a.held ? r.a.pct + '%' : '–') +
            '</td><td>' + r.submitted + ' of ' + content.assignments.length + '</td><td>' + r.mods.complete + ' of ' + content.weeks.length +
            (r.mods.quizPct != null ? '<br><span class="muted">quiz avg ' + r.mods.quizPct + '%</span>' : '') + '</td><td>' + r.tests + ' of ' + content.tests.length + '</td><td>' +
            (r.reasons.length ? pill('Yes', 'bad') + '<br><span class="muted">' + esc(r.reasons.join(', ')) + '</span>' : pill('No', 'ok')) +
            '</td><td><button class="secondary" data-edit="' + esc(r.i.uid) + '">Edit</button></td></tr>';
        }).join('') : '<tr><td colspan="7" class="muted">No interns have created accounts yet. Ask them to use "Create account" on the Sign in page.</td></tr>');
    }
    drawDash();

    /* Send a pseudonymous, current-data snapshot to the styled interactive report. */
    var opsFrame = $('#operations-frame'), drawOperations = function () {
      if (!opsFrame || !opsFrame.contentWindow) return;
      var peopleDemo = null;
      try { peopleDemo = JSON.parse(localStorage.getItem('mrpHubPeopleAssignments_v1') || 'null'); } catch (e) {}
      var taDirectory = peopleDemo && peopleDemo.staff ? peopleDemo.staff.filter(function (p) { return p.role === 'Teaching Assistant'; }) : [{ id: 'staff-ta-demo', name: 'Demo Teaching Assistant', role: 'Teaching Assistant' }];
      var taAssignments = peopleDemo && peopleDemo.assignments ? peopleDemo.assignments.filter(function (a) { return a.cohortId === 'cohort-13' && a.status !== 'Ended' && a.status !== 'Reassigned'; }) : [
        { cohortId: 'cohort-13', internUid: 'u_a', taId: 'staff-ta-demo' }, { cohortId: 'cohort-13', internUid: 'u_b', taId: 'staff-ta-demo' }
      ];
      var taForIntern = {};
      taAssignments.forEach(function (a) { if (a.internUid && a.taId && !taForIntern[a.internUid]) taForIntern[a.internUid] = a.taId; });
      var byInternAssignment = {}, latest = {};
      subs.forEach(function (s) {
        var key = s.uid + '|' + s.assignmentId;
        if (!byInternAssignment[key] || byInternAssignment[key].submittedAt < s.submittedAt) byInternAssignment[key] = s;
        if (!latest[s.assignmentId]) latest[s.assignmentId] = s;
      });
      var roster = interns.map(function (i, index) {
        var row = rowData(i), p = progress[i.uid] || {}, rec = records[i.uid] || {};
        var qs = [], ts = [];
        content.weeks.forEach(function (_, w) { var q = (((p.modules || {})[w + 1]) || {}).quiz; if (q && q.total) { qs.push(q.best); ts.push(q.total); } });
        var quiz = ts.length ? Math.round(qs.reduce(function (a,b) { return a + b; }, 0) * 100 / ts.reduce(function (a,b) { return a + b; }, 0)) : null;
        var assignedTA = taDirectory.filter(function (t) { return t.id === taForIntern[i.uid]; })[0];
        var weekCompletion = content.weeks.map(function (_, w) { return !!(((p.modules || {})[w + 1] || {}).complete); });
        return { id: 'Intern ' + String(index + 1).padStart(2, '0'), taId: assignedTA ? assignedTA.id : '', taName: assignedTA ? assignedTA.name : 'Unassigned', attendance: row.a.held ? row.a.pct : null,
          attended: row.a.attended, held: row.a.held, submitted: row.submitted, modules: row.mods.complete, moduleTotal: content.weeks.length,
          quiz: quiz, follow: !!row.reasons.length, tests: row.tests, milestones: content.tests.map(function (_, ti) { return !!((rec.tests || {})[ti]); }), weekCompletion: weekCompletion, wpm: (p.wpm || []).map(function (x) { return { wpm: +x.wpm, date: x.date || '' }; }) };
      });
      var due = content.assignments.filter(function (a) { return isPast(a.due); }), dueExpected = due.length * interns.length, dueSubmitted = 0, onTime = 0, overdue = 0;
      due.forEach(function (a) { interns.forEach(function (i) { var s = byInternAssignment[i.uid + '|' + a.id]; if (!s) { overdue++; return; } dueSubmitted++; var d = parseDate(a.due), sd = parseDate(s.submittedAt); if (d && sd && sd.getTime() <= d.getTime() + DAY) onTime++; }); });
      var assignmentRows = [];
      content.assignments.forEach(function (a) { interns.forEach(function (i, index) {
        var s = byInternAssignment[i.uid + '|' + a.id];
        var assignedTA = taDirectory.filter(function (t) { return t.id === taForIntern[i.uid]; })[0], isDue = isPast(a.due);
        if (s) { var dueDate = parseDate(a.due), subDate = parseDate(s.submittedAt); assignmentRows.push({ intern: 'Intern ' + String(index + 1).padStart(2, '0'), taId: assignedTA ? assignedTA.id : '', taName: assignedTA ? assignedTA.name : 'Unassigned', assignmentId: a.id, course: a.course || 'Unassigned', task: a.task, due: a.due, isDue: isDue, onTime: !!(isDue && dueDate && subDate && subDate.getTime() <= dueDate.getTime() + DAY), submittedAt: s.submittedAt, status: s.status || 'Submitted' }); }
        else if (isDue) assignmentRows.push({ intern: 'Intern ' + String(index + 1).padStart(2, '0'), taId: assignedTA ? assignedTA.id : '', taName: assignedTA ? assignedTA.name : 'Unassigned', assignmentId: a.id, course: a.course || 'Unassigned', task: a.task, due: a.due, isDue: true, onTime: false, submittedAt: '', status: 'Overdue' });
      }); });
      var statusCounts = ['Reviewed', 'Submitted', 'Needs revision', 'Overdue'].map(function (status) { return { name: status, count: assignmentRows.filter(function (x) { return x.status === status; }).length }; });
      var weekCompletion = content.weeks.map(function (_, w) { return interns.length ? Math.round(100 * interns.filter(function (i) { return (((progress[i.uid] || {}).modules || {})[w + 1] || {}).complete; }).length / interns.length) : 0; });
      var milestones = content.tests.map(function (name, index) { var passed = interns.filter(function (i) { return !!((records[i.uid] || {}).tests || {})[index]; }).length; return { name: name, passed: passed, total: interns.length, rate: interns.length ? Math.round(100 * passed / interns.length) : null }; });
      var packet = { type: 'mrp-operations-data', data: { mode: S.mode, interns: roster, tas: taDirectory.map(function (t) { return { id: t.id, name: t.name }; }), assignments: assignmentRows, statuses: statusCounts, weekCompletion: weekCompletion, milestoneNames: content.tests,
        dueExpected: dueExpected, dueSubmitted: dueSubmitted, onTime: onTime, overdue: overdue, milestones: milestones,
        refreshed: new Date().toISOString(), feedbackTracking: false, cohortTracking: false, courseTracking: interns.some(function (i) { return !!i.course; }) } };
      try { opsFrame.contentWindow.postMessage(packet, location.origin); } catch (e) {}
    };
    if (opsFrame) { opsFrame.addEventListener('load', drawOperations); drawOperations(); }

    $('#csv').onclick = function () {
      var lines = [['Intern', 'Email', 'Attendance %', 'Weeks attended', 'Submissions', 'Modules completed', 'Quiz average %', 'Tests passed', 'Follow up', 'Reasons', 'Notes']];
      interns.map(rowData).forEach(function (r) {
        lines.push([r.i.name, r.i.email, r.a.pct, r.a.attended + '/' + r.a.held, r.submitted + '/' + content.assignments.length,
          r.mods.complete + '/' + content.weeks.length, r.mods.quizPct == null ? '' : r.mods.quizPct, r.tests + '/' + content.tests.length, r.reasons.length ? 'Yes' : 'No', r.reasons.join('; '), r.rec.notes || '']);
      });
      var csv = lines.map(function (l) { return l.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
      a.download = 'intern-dashboard-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
    };

    var rd = $('#record-dialog'), rf = $('#record-form'), editing = null;
    $('#dash-table').onclick = function (e) {
      var uid = e.target.getAttribute && e.target.getAttribute('data-edit'); if (!uid) return;
      editing = uid; var rec = records[uid] || {}, intern = interns.filter(function (x) { return x.uid === uid; })[0];
      $('#record-title').textContent = intern.name;
      var g = '';
      for (var w = 1; w <= cfg.weeks; w++) g += '<label><input type="checkbox" name="w" value="' + w + '"' + (rec.attendance && rec.attendance[w] ? ' checked' : '') + '> ' + w + '</label>';
      $('#record-weeks').innerHTML = g;
      $('#record-tests').innerHTML = content.tests.map(function (t, i) {
        return '<label style="font-weight:400"><input type="checkbox" name="t" value="' + i + '"' + (rec.tests && rec.tests[i] ? ' checked' : '') + '> ' + esc(t) + '</label>';
      }).join('');
      rf.followUp.checked = !!rec.followUp; rf.notes.value = rec.notes || ''; msg($('#record-msg'), '');
      rd.showModal();
    };
    $('#record-cancel').onclick = function () { rd.close(); };
    rf.onsubmit = async function (e) {
      e.preventDefault();
      var rec = { attendance: {}, tests: {}, followUp: rf.followUp.checked, notes: rf.notes.value.trim() };
      $$('input[name=w]', rf).forEach(function (c) { if (c.checked) rec.attendance[c.value] = true; });
      $$('input[name=t]', rf).forEach(function (c) { if (c.checked) rec.tests[c.value] = true; });
      try { await S.saveRecord(editing, rec); records[editing] = rec; drawDash(); if (typeof drawOperations === 'function') drawOperations(); rd.close(); }
      catch (err) { msg($('#record-msg'), err.message, 'err'); }
    };

    /* submissions */
    var internName = function (s) { var i = interns.filter(function (x) { return x.uid === s.uid; })[0]; return i ? i.name : s.name; };
    function submissionCourse(s) {
      var a = content.assignments.filter(function (x) { return x.id === s.assignmentId; })[0];
      return a && a.course ? a.course : 'Unassigned';
    }
    var courseSelect = $('#sub-course-filter'), submissionCourses = [];
    content.assignments.forEach(function (a) { if (a.course && submissionCourses.indexOf(a.course) < 0) submissionCourses.push(a.course); });
    submissionCourses.sort().forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; courseSelect.appendChild(o);
    });
    function drawSubs() {
      var f = $('#sub-filter').value, course = courseSelect.value;
      var list = subs.filter(function (s) { return (!f || s.status === f) && (course === 'All' || submissionCourse(s) === course); })
        .sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
      var pending = subs.filter(function (s) { return s.status === 'Submitted' && (course === 'All' || submissionCourse(s) === course); }).length;
      $('#sub-count').textContent = pending + ' awaiting review · ' + list.length + ' submission' + (list.length === 1 ? '' : 's') + ' shown.';
      $('#sub-table').innerHTML = '<tr><th>Intern</th><th>Course</th><th>Assignment</th><th>Submitted</th><th>Work</th><th>Status and feedback</th></tr>' +
        (list.length ? list.map(function (s) {
          return '<tr data-id="' + esc(s.id) + '"><td>' + esc(internName(s)) + '</td><td>' + esc(submissionCourse(s)) + '</td><td>' + esc(assignmentName(content, s.assignmentId)) + '</td><td>' + fmtDate(s.submittedAt, true) +
            '</td><td>' + linkHtml('Open', s.link) + (s.note ? '<br><span class="muted">' + esc(s.note) + '</span>' : '') + '</td><td>' +
            '<select aria-label="Status">' + ['Submitted', 'Reviewed', 'Needs revision'].map(function (o) { return '<option' + (s.status === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>' +
            '<textarea aria-label="Feedback" placeholder="Feedback for the intern" style="min-height:60px;margin-top:6px">' + esc(s.feedback) + '</textarea>' +
            '<button class="save-sub">Save</button> <span class="saved muted"></span></td></tr>';
        }).join('') : '<tr><td colspan="6" class="muted">No submissions match these filters.</td></tr>');
    }
    $('#sub-filter').onchange = drawSubs; courseSelect.onchange = drawSubs; drawSubs();
    $('#sub-table').onclick = async function (e) {
      if (!e.target.classList.contains('save-sub')) return;
      var tr = e.target.closest('tr'), id = tr.getAttribute('data-id');
      var patch = { status: $('select', tr).value, feedback: $('textarea', tr).value.trim() };
      try {
        await S.updateSubmission(id, patch);
        subs.forEach(function (s) { if (s.id === id) Object.assign(s, patch); });
        if (typeof drawOperations === 'function') drawOperations();
        $('.saved', tr).textContent = 'Saved'; drawSubs();
      } catch (err) { $('.saved', tr).textContent = err.message; }
    };

    /* content editor */
    function linksToText(l) { return (l || []).map(function (x) { return x.label + (x.url ? ' | ' + x.url : ''); }).join('\n'); }
    function textToLinks(t) {
      return t.split('\n').map(function (s) { return s.trim(); }).filter(Boolean).map(function (s) {
        var p = s.split('|'); var label = p[0].trim(), url = p.slice(1).join('|').trim();
        if (!url && /^https?:\/\//.test(label)) { url = label; }
        return { label: label, url: url };
      });
    }
    function repeater(el, rows, fields, addLabel) {
      el.innerHTML = '<div class="wrap"><table><thead><tr>' + fields.map(function (f) { return '<th>' + f.label + '</th>'; }).join('') + '<th></th></tr></thead><tbody></tbody></table></div><p><button type="button" class="secondary add">' + (addLabel || 'Add row') + '</button></p>';
      var tb = $('tbody', el);
      function addRow(r) {
        r = r || {}; var tr = document.createElement('tr'); tr._row = r;
        tr.innerHTML = fields.map(function (f) {
          var v = r[f.key];
          if (f.type === 'links') return '<td><textarea placeholder="Label | https://link">' + esc(linksToText(v)) + '</textarea></td>';
          if (f.type === 'textarea') return '<td><textarea>' + esc(v) + '</textarea></td>';
          return '<td><input type="' + (f.type || 'text') + '" value="' + esc(v) + '" aria-label="' + esc(f.label) + '"' + (f.type === 'number' ? ' min="1" max="' + cfg.weeks + '" style="width:5em"' : ' style="width:100%"') + '></td>';
        }).join('') + '<td><button type="button" class="danger" title="Remove" aria-label="Remove">&times;</button></td>';
        $('.danger', tr).onclick = function () { tr.remove(); };
        tb.appendChild(tr);
      }
      rows.forEach(addRow); $('.add', el).onclick = function () { addRow(); };
      return function read() {
        return $$('tr', tb).map(function (tr) {
          var o = Object.assign({}, tr._row);
          fields.forEach(function (f, i) {
            var inp = tr.children[i].firstElementChild, v = inp.value;
            o[f.key] = f.type === 'number' ? (+v || 1) : f.type === 'links' ? textToLinks(v) : v.trim();
          });
          return o;
        });
      };
    }
    var readAnn = repeater($('#ed-ann'), content.announcements, [{ key: 'date', label: 'Date', type: 'date' }, { key: 'text', label: 'Announcement' }], 'Add announcement');
    var readAsg = repeater($('#ed-asg'), content.assignments, [{ key: 'week', label: 'Week', type: 'number' }, { key: 'task', label: 'Task' }, { key: 'course', label: 'Course' }, { key: 'due', label: 'Due', type: 'date' }, { key: 'details', label: 'Instructions', type: 'textarea' }], 'Add assignment');
    var readSched = repeater($('#ed-sched'), content.schedule || [], [{ key: 'day', label: 'Day' }, { key: 'course', label: 'Course (must match the module course name)' }, { key: 'mt', label: 'Mountain Time' }, { key: 'ghanaBefore', label: 'Ghana, before clock change' }, { key: 'ghanaAfter', label: 'Ghana, after clock change' }, { key: 'zoom', label: 'Zoom link', type: 'url' }], 'Add session');
    $('#ed-clock').value = content.clockChange || '';
    var readTests = repeater($('#ed-tests'), content.tests.map(function (t) { return { name: t }; }), [{ key: 'name', label: 'Milestone test' }], 'Add test');
    var readCerts = repeater($('#ed-certs'), content.certifications.map(function (t) { return { name: t }; }), [{ key: 'name', label: 'Certification' }], 'Add certification');
    var readRes = repeater($('#ed-res'), content.resources, [{ key: 'title', label: 'Title' }, { key: 'text', label: 'Description', type: 'textarea' }, { key: 'links', label: 'Links (one per line: Label | https://...)', type: 'links' }], 'Add resource card');
    var readCon = repeater($('#ed-con'), content.contacts, [{ key: 'need', label: 'You need help with' }, { key: 'contact', label: 'Contact' }, { key: 'email', label: 'Email', type: 'email' }], 'Add contact');
    $('#ed-typing').value = content.typingTestUrl || '';

    /* weekly modules editor: each list is one item per line, fields split by | */
    function lines(t) { return String(t || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
    function fields(line, n) { var p = line.split('|').map(function (x) { return x.trim(); }); return p.length > n ? p.slice(0, n - 1).concat([p.slice(n - 1).join(' | ')]) : p; }
    var WF = {
      objectives: { label: 'Learning objectives (one per line)', to: function (w) { return w.objectives.join('\n'); }, from: lines },
      sessions: { label: 'Live sessions (one per line: Course | Topic | point; point; point)', rows: 4,
        to: function (w) { return w.sessions.map(function (x) { return [x.course, x.topic, (x.points || []).join('; ')].join(' | '); }).join('\n'); },
        from: function (t) { return lines(t).map(function (l) { var f = fields(l, 3); return { course: f[0] || '', topic: f[1] || '', points: (f[2] || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean) }; }); } },
      materials: { label: 'Materials (one per line: Type | Label | https://link). Types: Video, Reading, Practice, Slides', rows: 7,
        to: function (w) { return w.materials.map(function (m) { return [m.type || 'Reading', m.label, m.url || ''].join(' | ').replace(/ \| $/, ''); }).join('\n'); },
        from: function (t) { return lines(t).map(function (l) { var f = fields(l, 3); if (f.length === 1) return { type: 'Reading', label: f[0], url: '' }; return { type: f[0], label: f[1] || '', url: f[2] || '' }; }); } },
      study: { label: 'Independent study plan (one per line: Day | Task | minutes)', rows: 6,
        to: function (w) { return w.study.map(function (x) { return [x.day, x.task, x.mins || ''].join(' | '); }).join('\n'); },
        from: function (t) { return lines(t).map(function (l) { var f = fields(l, 3); return { day: f[0] || '', task: f[1] || '', mins: +f[2] || 0 }; }); } },
      terms: { label: 'Key terms (one per line: Term | Definition)', rows: 6,
        to: function (w) { return w.terms.map(function (x) { return x.term + ' | ' + x.def; }).join('\n'); },
        from: function (t) { return lines(t).map(function (l) { var f = fields(l, 2); return { term: f[0] || '', def: f[1] || '' }; }); } },
      quiz: { label: 'Quiz (one per line: Question | option; option; option | number of the correct option | explanation)', rows: 6,
        to: function (w) { return w.quiz.map(function (q) { return [q.q, (q.options || []).join('; '), (+q.answer || 0) + 1, q.explain || ''].join(' | '); }).join('\n'); },
        from: function (t) { return lines(t).map(function (l) { var f = fields(l, 4), opts = (f[1] || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean);
          return { q: f[0] || '', options: opts, answer: Math.max(0, Math.min(opts.length - 1, (parseInt(f[2], 10) || 1) - 1)), explain: f[3] || '' }; }); } }
    };
    var wk = content.weeks.slice(0, cfg.weeks); while (wk.length < cfg.weeks) wk.push(normWeek({}));
    $('#ed-weeks').innerHTML = wk.map(function (w, i) {
      return '<details><summary>Week ' + (i + 1) + ': ' + esc(w.title) + '</summary>' +
        '<p><a href="module.html?week=' + (i + 1) + '" target="_blank">Open the live week ' + (i + 1) + ' page</a> <span class="muted">(shows saved content)</span></p>' +
        '<div class="field"><label>Title</label><input data-w="' + i + '" data-f="title" value="' + esc(w.title) + '"></div>' +
        '<div class="field"><label>Summary</label><textarea data-w="' + i + '" data-f="summary" rows="3">' + esc(w.summary) + '</textarea></div>' +
        Object.keys(WF).map(function (k) { return '<div class="field"><label>' + WF[k].label + '</label><textarea data-w="' + i + '" data-f="' + k + '" rows="' + (WF[k].rows || 5) + '">' + esc(WF[k].to(w)) + '</textarea></div>'; }).join('') +
        '<div class="field"><label>Milestone test notice (leave empty if none)</label><input data-w="' + i + '" data-f="test" value="' + esc(w.test) + '"></div>' +
        '<div class="field"><label>Other notice (leave empty if none)</label><input data-w="' + i + '" data-f="note" value="' + esc(w.note) + '"></div></details>';
    }).join('');

    $('#save-content').onclick = async function () {
      var weeks = wk.map(function (_, i) {
        var get = function (f) { return $('[data-w="' + i + '"][data-f="' + f + '"]').value; }, o = { title: get('title').trim(), summary: get('summary').trim(), test: get('test').trim(), note: get('note').trim() };
        Object.keys(WF).forEach(function (k) { o[k] = WF[k].from(get(k)); });
        return o;
      });
      var assignments = readAsg().filter(function (a) { return a.task; }).map(function (a) {
        if (!a.id) a.id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        return a;
      });
      var next = {
        announcements: readAnn().filter(function (a) { return a.text; }),
        weeks: weeks, assignments: assignments,
        tests: readTests().map(function (t) { return t.name; }).filter(Boolean),
        certifications: readCerts().map(function (t) { return t.name; }).filter(Boolean),
        resources: readRes().filter(function (r) { return r.title; }),
        contacts: readCon().filter(function (c) { return c.need || c.contact; }),
        typingTestUrl: $('#ed-typing').value.trim(),
        schedule: readSched().filter(function (x) { return x.day && x.course; }),
        clockChange: $('#ed-clock').value
      };
      var b = $('#save-content'); b.disabled = true;
      try { await S.saveContent(next); content = Object.assign(content, next); content.weeks = content.weeks.map(normWeek); msg($('#content-msg'), 'Saved. The site now shows these changes.'); drawDash(); drawSubs(); if (typeof drawOperations === 'function') drawOperations(); }
      catch (err) { msg($('#content-msg'), err.message, 'err'); }
      b.disabled = false;
    };

    /* People & Assignments: browser-local workflow demonstration. */
    var PEOPLE_KEY = 'mrpHubPeopleAssignments_v1';
    var peopleState;
    try { peopleState = JSON.parse(localStorage.getItem(PEOPLE_KEY)) || null; } catch (e) {}
    if (!peopleState) peopleState = {
      cohorts: [{ id: 'cohort-13', name: 'Cohort 13', programmeId: 'bookkeeping-accounting', programme: 'Bookkeeping/Accounting', state: 'Historical', curriculumVersion: 'bk-cohort13-v1' }, { id: 'cohort-14', name: 'Cohort 14', programmeId: 'bookkeeping-accounting', programme: 'Bookkeeping/Accounting', state: 'Planning', curriculumVersion: 'bk-template-v1' }, { id: 'cohort-15', name: 'Cohort 15', programmeId: 'bookkeeping-accounting', programme: 'Bookkeeping/Accounting', state: 'Planning', curriculumVersion: 'bk-template-v1' }],
      staff: [{ id: 'staff-coordinator-demo', name: 'Demo Coordinator', email: 'coordinator@demo.test', role: 'Coordinator' },
        { id: 'staff-ta-demo', name: 'Demo Teaching Assistant', email: 'ta@demo.test', role: 'Teaching Assistant' },
        { id: 'staff-accounting-demo', name: 'Doug Barton (Demo)', email: 'accounting.instructor@demo.test', role: 'Instructor' },
        { id: 'staff-byu-accounting-demo', name: 'BYU Accounting Instructor (Demo)', email: 'byu.accounting.instructor@demo.test', role: 'Instructor' },
        { id: 'staff-qb-demo', name: 'Jenny Groberg (Demo)', email: 'quickbooks.instructor@demo.test', role: 'Instructor' },
        { id: 'staff-soft-demo', name: 'Rebecca Archibald (Demo)', email: 'softskills.instructor@demo.test', role: 'Instructor' }],
      roster: { 'cohort-13': ['u_intern', 'u_a', 'u_b', 'u_c'], 'cohort-14': [], 'cohort-15': [] },
      assignments: [{ id: 'assign-c13-a', cohortId: 'cohort-13', internUid: 'u_a', taId: 'staff-ta-demo', effectiveFrom: '2026-09-09', effectiveTo: '2026-12-16' },
        { id: 'assign-c13-b', cohortId: 'cohort-13', internUid: 'u_b', taId: 'staff-ta-demo', effectiveFrom: '2026-09-09', effectiveTo: '2026-12-16' }],
      courseInstructors: [
        { id: 'ci-c13-accounting-doug', cohortId: 'cohort-13', courseId: 'accounting', instructorId: 'staff-accounting-demo' },
        { id: 'ci-c13-accounting-byu', cohortId: 'cohort-13', courseId: 'accounting', instructorId: 'staff-byu-accounting-demo' },
        { id: 'ci-c13-qb', cohortId: 'cohort-13', courseId: 'quickbooks', instructorId: 'staff-qb-demo' },
        { id: 'ci-c13-soft', cohortId: 'cohort-13', courseId: 'soft-skills', instructorId: 'staff-soft-demo' }
      ],
      allowlist: ['staff@demo.test'], invites: []
    };
    peopleState.cohorts = peopleState.cohorts || [];
    if (!peopleState.cohorts.some(function (c) { return c.id === 'cohort-13'; })) peopleState.cohorts.push({ id: 'cohort-13', name: 'Cohort 13', programmeId: 'bookkeeping-accounting', programme: 'Bookkeeping/Accounting', state: 'Historical', curriculumVersion: 'bk-cohort13-v1' });
    if (!peopleState.cohorts.some(function (c) { return c.id === 'cohort-14'; })) peopleState.cohorts.push({ id: 'cohort-14', name: 'Cohort 14', programmeId: 'bookkeeping-accounting', programme: 'Bookkeeping/Accounting', state: 'Planning', curriculumVersion: 'bk-template-v1' });
    if (!peopleState.cohorts.some(function (c) { return c.id === 'cohort-15'; })) peopleState.cohorts.push({ id: 'cohort-15', name: 'Cohort 15', programmeId: 'bookkeeping-accounting', programme: 'Bookkeeping/Accounting', state: 'Planning', curriculumVersion: 'bk-template-v1' });
    peopleState.staff = peopleState.staff || [];
    peopleState.assignments = peopleState.assignments || [];
    if (!peopleState.courseInstructors) {
      var oldInstructorLinks = peopleState.assignments.filter(function (a) { return a.instructorId && a.courseId; }).map(function (a) {
        return { id: 'ci-' + a.id, cohortId: a.cohortId, courseId: a.courseId.indexOf('quick') >= 0 ? 'quickbooks' : a.courseId.indexOf('soft') >= 0 ? 'soft-skills' : 'accounting', instructorId: a.instructorId };
      });
      peopleState.courseInstructors = oldInstructorLinks;
    }
    peopleState.staff = peopleState.staff.filter(function (p) { return p.role !== 'Instructor' || p.id !== 'staff-placeholder-instructor'; });
    [
      { id: 'staff-accounting-demo', name: 'Doug Barton (Demo)', email: 'accounting.instructor@demo.test', role: 'Instructor' },
      { id: 'staff-byu-accounting-demo', name: 'BYU Accounting Instructor (Demo)', email: 'byu.accounting.instructor@demo.test', role: 'Instructor' },
      { id: 'staff-qb-demo', name: 'Jenny Groberg (Demo)', email: 'quickbooks.instructor@demo.test', role: 'Instructor' },
      { id: 'staff-soft-demo', name: 'Rebecca Archibald (Demo)', email: 'softskills.instructor@demo.test', role: 'Instructor' }
    ].forEach(function (person) { if (!peopleState.staff.some(function (p) { return p.id === person.id; })) peopleState.staff.push(person); else Object.assign(peopleState.staff.filter(function (p) { return p.id === person.id; })[0], person); });
    [
      { id: 'ci-c13-accounting-byu', cohortId: 'cohort-13', courseId: 'accounting', instructorId: 'staff-byu-accounting-demo' },
      { id: 'ci-c13-soft', cohortId: 'cohort-13', courseId: 'soft-skills', instructorId: 'staff-soft-demo' }
    ].forEach(function (link) { if (!peopleState.courseInstructors.some(function (x) { return x.id === link.id; })) peopleState.courseInstructors.push(link); });
    [
      { id: 'ci-c14-accounting-doug', cohortId: 'cohort-14', courseId: 'accounting', instructorId: 'staff-accounting-demo' },
      { id: 'ci-c14-accounting-byu', cohortId: 'cohort-14', courseId: 'accounting', instructorId: 'staff-byu-accounting-demo' },
      { id: 'ci-c14-qb', cohortId: 'cohort-14', courseId: 'quickbooks', instructorId: 'staff-qb-demo' },
      { id: 'ci-c14-soft', cohortId: 'cohort-14', courseId: 'soft-skills', instructorId: 'staff-soft-demo' }
    ].forEach(function (link) { if (!peopleState.courseInstructors.some(function (x) { return x.id === link.id; })) peopleState.courseInstructors.push(link); });
    if (!peopleState.courseAssignmentsByCohort) {
      peopleState.courseAssignmentsByCohort = {};
      peopleState.cohorts.forEach(function (c) {
        var seedAssignments = c.programmeId === 'bookkeeping-accounting' ? content.assignments : [];
        peopleState.courseAssignmentsByCohort[c.id] = seedAssignments.map(function (a) {
          var copy = JSON.parse(JSON.stringify(a));
          if (c.id !== 'cohort-13') copy.id = c.id + '-' + a.id;
          copy.cohortId = c.id; copy.programmeId = c.programmeId;
          return copy;
        });
      });
    }
    /* Older prototypes stored a TA/course/instructor row per learner; collapse those into one TA assignment per intern/cohort. */
    var groupedTA = {};
    peopleState.assignments.forEach(function (a) { var k = a.cohortId + '|' + a.internUid; if (!groupedTA[k] || !a.status) groupedTA[k] = { id: a.id, cohortId: a.cohortId, internUid: a.internUid, taId: a.taId, effectiveFrom: a.effectiveFrom, effectiveTo: a.effectiveTo, status: a.status }; });
    peopleState.assignments = Object.keys(groupedTA).map(function (k) { return groupedTA[k]; });
    peopleState.roster = peopleState.roster || { 'cohort-13': ['u_intern', 'u_a', 'u_b', 'u_c'], 'cohort-14': [], 'cohort-15': [] };
    peopleState.roster['cohort-14'] = peopleState.roster['cohort-14'] || [];
    peopleState.roster['cohort-15'] = peopleState.roster['cohort-15'] || [];
    peopleState.allowlist = peopleState.allowlist || ['staff@demo.test'];
    peopleState.invites = peopleState.invites || [];
    function savePeople() { localStorage.setItem(PEOPLE_KEY, JSON.stringify(peopleState)); if (typeof drawOperations === 'function') drawOperations(); }
    savePeople();
    var cohortSelect = $('#people-cohort');
    $('#cohort-create-form').onsubmit = function (e) {
      e.preventDefault(); var f = e.currentTarget, name = f.name.value.trim(), programme = f.programme.value.trim();
      var slug = function (s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
      if (peopleState.cohorts.some(function (c) { return c.name.toLowerCase() === name.toLowerCase() && (c.programme || '').toLowerCase() === programme.toLowerCase(); })) { msg($('#cohort-create-msg'), 'That cohort name already exists for this programme.', 'err'); return; }
      var programmeId = slug(programme), id = slug(name) + '-' + Date.now().toString(36);
      var cohort = { id: id, name: name, programme: programme, programmeId: programmeId, state: 'Planning', curriculumVersion: programmeId + '-template-v1', createdAt: new Date().toISOString() };
      peopleState.cohorts.push(cohort); peopleState.roster[id] = [];
      peopleState.courseAssignmentsByCohort = peopleState.courseAssignmentsByCohort || {};
      peopleState.courseAssignmentsByCohort[id] = programmeId === 'bookkeeping-accounting' ? content.assignments.map(function (a) { var copy = JSON.parse(JSON.stringify(a)); copy.id = id + '-' + a.id; copy.cohortId = id; copy.programmeId = programmeId; return copy; }) : [];
      savePeople(); cohortSelect.innerHTML = peopleState.cohorts.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + ' · ' + esc(c.state) + '</option>'; }).join('');
      cohortSelect.value = id; f.reset(); f.programme.value = programme; renderPeople(); msg($('#cohort-create-msg'), 'Created ' + name + ' as a separate planning workspace. Add course instructors and the roster, then review the programme content before opening it.');
    };
    function renderPeople() {
      var cid = cohortSelect.value, cohort = peopleState.cohorts.filter(function (c) { return c.id === cid; })[0];
      if (!cohort) { cohort = peopleState.cohorts[0]; cohortSelect.value = cohort.id; }
      cohortSelect.innerHTML = peopleState.cohorts.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === cohort.id ? ' selected' : '') + '>' + esc(c.name) + ' · ' + esc(c.state) + ' · ' + esc(c.programme || 'Programme') + '</option>'; }).join('');
      var historical = cohort.state === 'Historical', locked = cohort.state === 'Archived';
      $('#cohort-panel').innerHTML = '<div class="card"><strong>' + esc(cohort.name) + ' · ' + esc(cohort.state) + '</strong><p>Curriculum snapshot: <code>' + esc(cohort.curriculumVersion) + '</code></p>' +
        (locked ? '<p class="muted">' + (historical ? 'Historical cohort' : 'Archived cohort') + '. Its curriculum and assignment history are read-only in this presentation workflow.</p>' : '<p class="muted">Cohort workspace. Add the roster, instructors, and reviewed programme materials before opening it.</p>') +
        '<p class="muted">Cohort ID: <code>' + esc(cohort.id) + '</code>. Cohort records are intended to remain attached to this ID.</p>' +
        (locked ? '<p class="muted">This cohort was explicitly archived. Its records are read-only.</p>' : '<div class="field" style="max-width:320px"><label for="cohort-status">Cohort lifecycle</label><select id="cohort-status"><option value="Planning"' + (cohort.state === 'Planning' ? ' selected' : '') + '>Planning · prepare cohort</option><option value="Active"' + (cohort.state === 'Active' ? ' selected' : '') + '>Active · start cohort</option><option value="Historical"' + (historical ? ' selected' : '') + '>Historical · keep accessible</option><option value="Archived">Archive cohort · lock records</option></select><small class="muted">Cohort 13 remains accessible until a power user explicitly archives it. Archived records become read-only.</small></div>') + '</div>';
      var statusSelect = $('#cohort-status');
      if (statusSelect) statusSelect.onchange = function () { cohort.state = statusSelect.value; savePeople(); renderPeople(); renderActiveCohorts(); };
      var rosterIds = peopleState.roster[cid] || [];
      $('#cohort-roster-table').innerHTML = '<tr><th>Intern</th><th>Account ID</th><th>Membership</th><th></th></tr>' + (rosterIds.length ? rosterIds.map(function (uid) { var i = interns.filter(function (x) { return x.uid === uid; })[0]; return '<tr><td>' + esc(i ? i.name : uid) + '</td><td><code>' + esc(uid) + '</code></td><td>' + (cohort.state === 'Historical' ? 'Historical roster' : 'Enrolled') + '</td><td>' + (locked ? '' : '<button type="button" class="secondary" data-unenroll="' + esc(uid) + '">Unenroll</button>') + '</td></tr>'; }).join('') : '<tr><td colspan="4" class="muted">No interns enrolled in this cohort.</td></tr>');
      $('select[name="intern"]', $('#cohort-roster-form')).innerHTML = interns.filter(function (i) { return rosterIds.indexOf(i.uid) < 0; }).map(function (i) { return '<option value="' + esc(i.uid) + '">' + esc(i.name) + '</option>'; }).join('') || '<option value="">All demo interns are already enrolled</option>';
      $('#cohort-roster-form').hidden = locked || !interns.some(function (i) { return rosterIds.indexOf(i.uid) < 0; });
      $('#cohort-invite-form').hidden = locked;
      var inviteRows = peopleState.invites.filter(function (i) { return i.cohortId === cid; });
      $('#cohort-invites-table').innerHTML = '<tr><th>Email</th><th>Status</th><th>Demo link</th></tr>' + (inviteRows.length ? inviteRows.map(function (i) {
        var href = 'login.html?cohort=' + encodeURIComponent(cid) + '&invite=' + encodeURIComponent(i.token);
        return '<tr><td>' + esc(i.email) + '</td><td>' + esc(i.status) + '</td><td><a href="' + esc(href) + '" target="_blank" rel="noopener">Open sample signup link</a> <button type="button" class="secondary" data-copy-invite="' + esc(i.id) + '">Copy</button></td></tr>';
      }).join('') : '<tr><td colspan="3" class="muted">No invitations created for this cohort.</td></tr>');
      $('#people-staff-table').innerHTML = '<tr><th>Name</th><th>Email</th><th>Role</th><th>Scope</th></tr>' + peopleState.staff.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.email) + '</td><td>' + esc(p.role) + '</td><td>' + (p.role === 'Instructor' ? 'Assigned course(s)' : p.role === 'Teaching Assistant' ? 'Assigned interns / cohorts' : 'Power user') + '</td></tr>'; }).join('');
      var cohortAssignments = peopleState.assignments.filter(function (a) { return a.cohortId === cid; });
      $('#people-assignment-table').innerHTML = '<tr><th>Intern</th><th>Assigned TA</th><th>Effective dates</th><th>Status</th></tr>' + (cohortAssignments.length ? cohortAssignments.map(function (a) {
        var intern = interns.filter(function (i) { return i.uid === a.internUid; })[0], ta = peopleState.staff.filter(function (p) { return p.id === a.taId; })[0];
        return '<tr><td>' + esc(intern ? intern.name : a.internUid) + '</td><td>' + esc(ta ? ta.name : 'Unassigned') + '</td><td>' + esc(a.effectiveFrom || '') + ' – ' + esc(a.effectiveTo || '') + '</td><td>' + esc(a.status || 'Active') + '</td></tr>';
      }).join('') : '<tr><td colspan="4" class="muted">No TA assignments for this cohort yet.</td></tr>');
      var internOptions = interns.filter(function (i) { return rosterIds.indexOf(i.uid) >= 0; }).map(function (i) { return '<option value="' + esc(i.uid) + '">' + esc(i.name) + '</option>'; }).join('');
      $('select[name="intern"]', $('#people-assignment-form')).innerHTML = internOptions || '<option value="">No enrolled interns</option>';
      var tas = peopleState.staff.filter(function (p) { return p.role === 'Teaching Assistant'; }), insts = peopleState.staff.filter(function (p) { return p.role === 'Instructor'; });
      $('select[name="ta"]', $('#people-assignment-form')).innerHTML = tas.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('');
      $('#people-assignment-form').hidden = locked || !interns.length;
      $('#course-instructor-form').hidden = locked;
      var courseNames = { accounting: 'Accounting', quickbooks: 'QuickBooks', 'soft-skills': 'Disciple Soft Skills' };
      var instructorLinks = peopleState.courseInstructors.filter(function (a) { return a.cohortId === cid; });
      $('#course-instructors-table').innerHTML = '<tr><th>Course</th><th>Instructor</th><th>Account</th><th>Status</th></tr>' + (instructorLinks.length ? instructorLinks.map(function (a) {
        var p = peopleState.staff.filter(function (x) { return x.id === a.instructorId; })[0];
        return '<tr><td>' + esc(courseNames[a.courseId] || a.courseId) + '</td><td>' + esc(p ? p.name : 'Unassigned') + '</td><td>' + esc(p && p.email || 'Account/invitation pending') + '</td><td>Assigned</td></tr>';
      }).join('') : '<tr><td colspan="4" class="muted">No course instructors assigned to this cohort yet.</td></tr>');
      $('select[name="instructor"]', $('#course-instructor-form')).innerHTML = insts.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('');
      $('#people-staff-form').hidden = locked;
      $('#staff-emails').value = peopleState.allowlist.join('\n');
    }
    cohortSelect.onchange = renderPeople; renderPeople();
    $('#cohort-roster-table').onclick = function (e) {
      var uid = e.target.getAttribute && e.target.getAttribute('data-unenroll'); if (!uid) return;
      if (!confirm('Unenroll this person from the selected cohort? Their past records and assignment history will be retained.')) return;
      peopleState.roster[cohortSelect.value] = (peopleState.roster[cohortSelect.value] || []).filter(function (x) { return x !== uid; });
      var ended = new Date().toISOString().slice(0, 10);
      peopleState.assignments.forEach(function (a) { if (a.cohortId === cohortSelect.value && a.internUid === uid && a.status !== 'Ended' && a.status !== 'Reassigned') { a.status = 'Ended'; a.effectiveTo = ended; } });
      savePeople(); renderPeople(); msg($('#people-msg'), 'Membership ended. Historical assignment rows were retained.');
    };
    $('#cohort-invites-table').onclick = async function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-copy-invite'); if (!id) return;
      var inv = peopleState.invites.filter(function (x) { return x.id === id; })[0]; if (!inv) return;
      var href = new URL('login.html?cohort=' + encodeURIComponent(inv.cohortId) + '&invite=' + encodeURIComponent(inv.token), location.href).href;
      try { await navigator.clipboard.writeText(href); msg($('#people-msg'), 'Copied the demo link. It is not validated by sign-up and works only as a presentation mockup.'); }
      catch (err) { msg($('#people-msg'), href); }
    };
    $('#cohort-invite-form').onsubmit = function (e) {
      e.preventDefault(); if (cohortSelect.value === 'cohort-13') return;
      var email = e.currentTarget.email.value.trim().toLowerCase();
      if (peopleState.invites.some(function (i) { return i.cohortId === cohortSelect.value && i.email === email && i.status === 'Pending'; })) { msg($('#people-msg'), 'A pending invitation already exists for this email in this cohort.', 'err'); return; }
      var token = 'demo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
      peopleState.invites.push({ id: 'invite-' + Date.now().toString(36), cohortId: cohortSelect.value, email: email, token: token, status: 'Pending', createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 7 * 864e5).toISOString() });
      savePeople(); e.currentTarget.reset(); renderPeople(); msg($('#people-msg'), 'Demo invitation link created. No email was sent; production links must be issued and checked by a trusted server.');
    };
    $('#cohort-roster-form').onsubmit = function (e) {
      e.preventDefault(); if (cohortSelect.value === 'cohort-13') return;
      var uid = $('select[name="intern"]', e.currentTarget).value;
      if (!uid) return;
      peopleState.roster[cohortSelect.value] = peopleState.roster[cohortSelect.value] || [];
      peopleState.roster[cohortSelect.value].push(uid); savePeople(); renderPeople(); msg($('#people-msg'), 'Intern enrolled in this cohort in this browser. Their old cohort membership and records remain unchanged.');
    };
    $('#people-staff-form').onsubmit = function (e) {
      e.preventDefault(); var f = e.currentTarget, email = f.email.value.trim().toLowerCase();
      if (peopleState.staff.some(function (p) { return p.email.toLowerCase() === email; })) { msg($('#people-msg'), 'That staff email is already listed.', 'err'); return; }
      peopleState.staff.push({ id: 'staff-' + Date.now().toString(36), name: f.name.value.trim(), email: email, role: f.role.value }); savePeople(); f.reset(); renderPeople(); msg($('#people-msg'), 'Added to the local prototype directory. This does not create a sign-in account.');
    };
    $('#people-assignment-form').onsubmit = function (e) {
      e.preventDefault(); var f = e.currentTarget;
      if (cohortSelect.value === 'cohort-13') { msg($('#people-msg'), 'Cohort 13 is historical and locked. Create or change TA assignments in an active cohort.', 'err'); return; }
      var today = new Date().toISOString().slice(0, 10), prior = peopleState.assignments.filter(function (a) { return a.cohortId === cohortSelect.value && a.internUid === f.intern.value && a.status !== 'Ended' && a.status !== 'Reassigned'; });
      prior.forEach(function (a) { a.status = 'Reassigned'; a.effectiveTo = today; });
      peopleState.assignments.push({ id: 'assign-' + Date.now().toString(36), cohortId: cohortSelect.value, internUid: f.intern.value, taId: f.ta.value, effectiveFrom: today, effectiveTo: '', status: 'Active' });
      savePeople(); renderPeople(); msg($('#people-msg'), 'TA assignment saved for this intern and cohort.');
    };
    $('#course-instructor-form').onsubmit = function (e) {
      e.preventDefault(); if (cohortSelect.value === 'cohort-13') { msg($('#people-msg'), 'Cohort 13 is historical and locked.', 'err'); return; }
      var f = e.currentTarget, courseName = f.course.value.trim(), courseId = courseName.toLowerCase().indexOf('quickbooks') >= 0 ? 'quickbooks' : courseName.toLowerCase().indexOf('soft') >= 0 ? 'soft-skills' : courseName.toLowerCase().indexOf('account') >= 0 ? 'accounting' : courseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), instructorId = f.instructor.value;
      if (peopleState.courseInstructors.some(function (a) { return a.cohortId === cohortSelect.value && a.courseId === courseId && a.instructorId === instructorId; })) { msg($('#people-msg'), 'This instructor is already assigned to that course in this cohort.', 'err'); return; }
      peopleState.courseInstructors.push({ id: 'ci-' + Date.now().toString(36), cohortId: cohortSelect.value, courseId: courseId, instructorId: instructorId });
      savePeople(); renderPeople(); msg($('#people-msg'), 'Instructor assigned to the course for this cohort. Multiple instructors can share a course.');
    };
    $('#save-staff').onclick = function () {
      var list = $('#staff-emails').value.split(/[\s,;]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
      var me = S.user().email.toLowerCase();
      if (list.indexOf(me) < 0) { msg($('#staff-msg'), 'You cannot remove your own email address in the demo.', 'err'); return; }
      peopleState.allowlist = list; savePeople(); msg($('#staff-msg'), 'Saved to this browser only. Firebase sign-in permissions are unchanged.');
    };
  };

  /* ---------- boot ---------- */
  async function boot() {
    renderChrome();
    try { await S.init(); }
    catch (e) {
      var main = $('main');
      main.insertAdjacentHTML('afterbegin', '<div class="msg err">Could not connect to the database: ' + esc(e.message) + '. Check your internet connection and the Firebase settings in js/config.js.</div>');
    }
    renderChrome();
    var content = await S.getContent();
    content.weeks = (content.weeks || []).slice(0, cfg.weeks).map(normWeek);
    while (content.weeks.length < cfg.weeks) content.weeks.push(normWeek({}));
    if (pages[page]) {
      try { await pages[page](content); }
      catch (e) { console.error(e); $('main').insertAdjacentHTML('afterbegin', '<div class="msg err">' + esc(e.message) + '</div>'); }
    }
  }
  boot();
})();
