/*
 * Shared front-end code for every page: API calls, layout and navigation,
 * demo role switcher, dialogs, responsive tables and small helpers.
 * The server enforces every permission; this file only decides what to show.
 */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { u = String(u || '').trim(); return /^(https?:\/\/|mailto:)/i.test(u) ? u : ''; }
  function linkHtml(label, url) {
    var u = safeUrl(url);
    return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(label) + '</a>' : esc(label) + ' <span class="muted">(link coming soon)</span>';
  }
  function parseDate(iso) { if (!iso) return null; var d = new Date(iso.length === 10 ? iso + 'T00:00:00Z' : iso); return isNaN(d) ? null : d; }
  function fmtDate(iso) { var d = parseDate(iso); return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: iso.length === 10 ? 'UTC' : undefined }) : ''; }
  function fmtDateTime(iso) { var d = parseDate(iso); return d ? d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; }
  function today() { return new Date().toISOString().slice(0, 10); }
  function param(k) { return new URLSearchParams(location.search).get(k); }

  /* ---------------- API ---------------- */
  function api(method, path, body) {
    var opts = { method: method, headers: { 'X-Hub-Request': '1' }, credentials: 'same-origin' };
    if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(path, opts).then(function (r) {
      return r.text().then(function (t) {
        var data = null; try { data = t ? JSON.parse(t) : null; } catch (e) { data = null; }
        if (!r.ok) { var err = new Error((data && data.error) || ('Request failed (' + r.status + ').')); err.status = r.status; err.data = data; throw err; }
        return data;
      });
    }, function () { throw new Error('Could not reach the Hub server. Check that it is running and try again.'); });
  }
  var get = function (p) { return api('GET', p); };
  var post = function (p, b) { return api('POST', p, b || {}); };
  var put = function (p, b) { return api('PUT', p, b || {}); };
  var del = function (p) { return api('DELETE', p); };

  /* ---------------- labels ---------------- */
  var ROLE = { admin: 'Admin', manager: 'Manager', coordinator: 'Coordinator', instructor: 'Instructor', ta: 'Teaching Assistant', intern: 'Intern', applicant: 'Applicant' };
  var LABEL = {
    planning: 'Planning', active: 'Active', historical: 'Historical', archived: 'Archived',
    sent: 'Sent', accepted: 'Accepted', revoked: 'Revoked', expired: 'Expired', failed: 'Failed',
    pending: 'Pending', approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn', suspended: 'Suspended', completed: 'Completed',
    submitted: 'Submitted', reviewed: 'Reviewed', needs_revision: 'Needs revision', revision_required: 'Revision required',
    draft: 'Draft', changes_requested: 'Changes requested', published: 'Published', unpublished: 'Not published', retired: 'Removed', discarded: 'Discarded',
    present: 'Present', absent: 'Absent', excused: 'Excused'
  };
  var KIND = { active: 'ok', approved: 'ok', accepted: 'ok', reviewed: 'ok', published: 'ok', present: 'ok', completed: 'ok', sent: 'info',
    planning: 'info', pending: 'warn', submitted: 'warn', draft: 'muted', changes_requested: 'warn', historical: 'muted', archived: 'muted', unpublished: 'muted',
    rejected: 'bad', revoked: 'bad', expired: 'bad', failed: 'bad', needs_revision: 'bad', revision_required: 'bad', suspended: 'bad', absent: 'bad', withdrawn: 'muted', retired: 'muted', excused: 'info' };
  function label(v) { return LABEL[v] || String(v || '').replace(/_/g, ' '); }
  function pill(text, kind) { return '<span class="pill ' + (kind || '') + '">' + esc(text) + '</span>'; }
  function status(v) { return pill(label(v), KIND[v] || ''); }
  function msg(el, text, kind) { if (el) el.innerHTML = text ? '<div class="msg ' + (kind || 'ok') + '" role="' + (kind === 'err' ? 'alert' : 'status') + '">' + esc(text) + '</div>' : ''; }

  /* ---------------- dialogs ---------------- */
  function openDialog(html, opts) {
    opts = opts || {};
    var d = document.createElement('dialog');
    d.className = opts.wide ? 'wide' : '';
    d.setAttribute('aria-label', opts.title || 'Dialog');
    d.innerHTML = '<button type="button" class="close-x" aria-label="Close">&times;</button>' + html;
    document.body.appendChild(d);
    var close = function () { if (d.open) d.close(); };
    $('.close-x', d).onclick = close;
    d.addEventListener('close', function () { d.remove(); if (opts.onClose) opts.onClose(); });
    d.showModal();
    var f = $('[autofocus]', d) || $('input,select,textarea,button:not(.close-x)', d); if (f) f.focus();
    return d;
  }
  /* confirmDialog({title, body, confirm, danger, input: {label, required, value}}) -> Promise<{ok, value}> */
  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var done = false;
      var d = openDialog('<h2>' + esc(o.title) + '</h2>' + (o.body ? '<p>' + o.body + '</p>' : '') +
        (o.input ? '<div class="field"><label for="cd-input">' + esc(o.input.label) + '</label><textarea id="cd-input" rows="3">' + esc(o.input.value || '') + '</textarea></div>' : '') +
        '<div class="msg-slot"></div><p class="row"><button type="button" class="' + (o.danger ? 'danger' : '') + '" id="cd-ok">' + esc(o.confirm || 'Confirm') + '</button> <button type="button" class="secondary" id="cd-cancel">Cancel</button></p>',
        { title: o.title, onClose: function () { if (!done) resolve({ ok: false }); } });
      $('#cd-cancel', d).onclick = function () { d.close(); };
      $('#cd-ok', d).onclick = function () {
        var v = o.input ? $('#cd-input', d).value.trim() : '';
        if (o.input && o.input.required && !v) { msg($('.msg-slot', d), o.input.label + ' is required.', 'err'); return; }
        done = true; d.close(); resolve({ ok: true, value: v });
      };
    });
  }
  var toastTimer;
  function toast(text, kind) {
    var t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--navy);color:#fff;padding:10px 18px;border-radius:8px;z-index:200;max-width:90vw;box-shadow:0 8px 24px rgba(0,0,0,.25)'; document.body.appendChild(t); }
    t.textContent = text; t.style.background = kind === 'err' ? 'var(--bad)' : 'var(--navy)'; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 3500);
  }

  /* ---------------- responsive table ---------------- */
  /* cols: [{label, key | render(row), num, full}] */
  function table(cols, rows, opts) {
    opts = opts || {};
    if (!rows.length) return '<p class="empty">' + esc(opts.empty || 'Nothing to show.') + '</p>';
    return '<div class="wrap"><table class="rt' + (opts.cls ? ' ' + opts.cls : '') + '"><thead><tr>' + cols.map(function (c) {
      return '<th scope="col"' + (c.num ? ' class="num"' : '') + '>' + c.label + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows.map(function (r, i) {
      return '<tr' + (opts.rowAttr ? ' ' + opts.rowAttr(r, i) : '') + '>' + cols.map(function (c) {
        var v = c.render ? c.render(r, i) : esc(r[c.key]);
        return '<td data-label="' + esc(c.label.replace(/<[^>]+>/g, '')) + '"' + (c.num ? ' class="num"' : c.full ? ' class="full"' : '') + '><div class="cv">' + (v === '' || v == null ? '<span class="muted">–</span>' : v) + '</div></td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody></table></div>';
  }
  function options(list, value, valueKey, textFn, placeholder) {
    return (placeholder ? '<option value="">' + esc(placeholder) + '</option>' : '') + list.map(function (x) {
      var v = typeof x === 'string' ? x : x[valueKey || 'id'];
      return '<option value="' + esc(v) + '"' + (v === value ? ' selected' : '') + '>' + esc(textFn ? textFn(x) : typeof x === 'string' ? label(x) : x.name) + '</option>';
    }).join('');
  }
  function csv(filename, rows) {
    var text = rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  }
  /* Warn before leaving with unsaved changes. */
  function guardUnsaved(isDirty) {
    window.addEventListener('beforeunload', function (e) { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });
  }

  /* ---------------- layout ---------------- */
  var S = { session: null };
  var NAV = {
    anon: [['/', 'Home'], ['/#programmes', 'Programmes'], ['/about.html', 'About'], ['/support.html', 'Support']],
    applicant: [['/', 'Home'], ['/dashboard.html', 'My admission'], ['/#programmes', 'Programmes'], ['/support.html', 'Support']],
    intern: [['/', 'Home'], ['/dashboard.html', 'Dashboard'], ['/learning.html', 'Learning'], ['/assignments.html', 'Assignments'], ['/schedule.html', 'Schedule'], ['/progress.html', 'Progress'], ['/resources.html', 'Resources']],
    ta: [['/', 'Home'], ['/dashboard.html', 'Dashboard'], ['/ta.html', 'TA workspace'], ['/learning.html', 'Learning'], ['/assignments.html', 'Assignments'], ['/reviews.html', 'Reviews'], ['/attendance.html', 'Attendance']],
    instructor: [['/', 'Home'], ['/dashboard.html', 'Dashboard'], ['/instructor.html', 'My courses'], ['/learning.html', 'Learning'], ['/assignments.html', 'Assignments'], ['/reviews.html', 'Reviews'], ['/attendance.html', 'Attendance']],
    power: [['/', 'Home'], ['/dashboard.html', 'Dashboard'], ['/operations.html', 'Operations'], ['/learning.html', 'Learning'], ['/assignments.html', 'Assignments'], ['/admissions.html', 'Admissions'], ['/manage.html', 'Programmes &amp; cohorts']]
  };
  function navFor(s) {
    var r = s.user ? s.role : 'anon';
    var main = (['admin', 'manager', 'coordinator'].indexOf(r) >= 0 ? NAV.power : NAV[r] || NAV.anon).slice();
    var more = [];
    if (s.user) {
      if (['admin', 'manager', 'coordinator'].indexOf(r) >= 0) {
        more.push(['/approvals.html', 'Approvals'], ['/people.html', 'People'], ['/reports.html', 'Reports'], ['/attendance.html', 'Attendance'], ['/audit.html', 'Audit log']);
        if (r === 'admin' || r === 'manager') more.push(['/content.html', 'Site content']);
        if (r === 'admin') more.push(['/settings.html', 'Settings']);
      }
      if (r === 'ta' || r === 'instructor') more.push(['/resources.html', 'Resources']);
      if (r === 'intern') more.push(['/support.html', 'Support']);
      more.push(['/notifications.html', 'Notifications' + (s.unread ? '<span class="count" aria-label="' + s.unread + ' unread">' + s.unread + '</span>' : '')], ['/account.html', 'My account']);
    }
    return { main: main, more: more };
  }
  function isOn(href) {
    var p = location.pathname === '/' ? '/' : location.pathname;
    return href === p || (href === '/learning.html' && p === '/module.html');
  }
  function renderChrome() {
    var s = S.session || {};
    var n = navFor(s);
    var link = function (l) { return '<a href="' + l[0] + '"' + (isOn(l[0]) ? ' class="on" aria-current="page"' : '') + '>' + l[1] + '</a>'; };
    var html = n.main.map(link).join(''), account = '';
    if (s.user) {
      var names = s.user.name.trim().split(/\s+/), initials = names[0].charAt(0) + (names.length > 1 ? names[names.length - 1].charAt(0) : '');
      account = '<div class="menu"><button type="button" class="menu-btn' + (n.more.some(function (l) { return isOn(l[0]); }) ? ' on' : '') + '" aria-expanded="false" aria-controls="menu-more" aria-label="Account menu for ' + esc(s.user.name) + '">' +
        '<span class="avatar" aria-hidden="true">' + esc(initials.toUpperCase()) + '</span><span class="menu-name">' + esc(names[0]) + '</span> &#9662;</button><div class="menu-list" id="menu-more">' +
        '<div class="who">' + esc(s.user.name) + '<br>' + esc(ROLE[s.role] || s.role) + '</div>' + n.more.map(link).join('') + '<a href="#" id="signout">Sign out</a></div></div>';
    } else html += '<a href="/login.html" class="account' + (isOn('/login.html') ? ' on' : '') + '">Sign in</a>';
    var header = $('#site-header');
    header.innerHTML = '<a class="brand" href="/"><img src="/assets/logo.png" alt="Mountain River Partners: MRP Internship Hub home" width="145" height="48"></a>' +
      '<button type="button" class="nav-toggle" aria-expanded="false" aria-controls="main-nav">Menu</button><nav id="main-nav" aria-label="Main">' + html + '</nav>' + account;
    if (!$('.skip-link')) document.body.insertAdjacentHTML('afterbegin', '<a class="skip-link" href="#main">Skip to content</a>');
    var main = $('main'); if (main && !main.id) main.id = 'main';
    var tg = $('.nav-toggle', header), nav = $('#main-nav');
    tg.onclick = function () { var o = nav.classList.toggle('open'); tg.setAttribute('aria-expanded', o); };
    var mb = $('.menu-btn', header), ml = $('.menu-list', header);
    if (mb) {
      mb.onclick = function (e) { e.stopPropagation(); var o = ml.classList.toggle('open'); mb.setAttribute('aria-expanded', o); };
      document.addEventListener('click', function (e) { if (!e.target.closest('.menu')) { ml.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); } });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ml.classList.contains('open')) { ml.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); mb.focus(); } });
    }
    var so = $('#signout');
    if (so) so.onclick = function (e) { e.preventDefault(); post('/api/auth/logout').then(function () { location.href = '/'; }); };
    renderBanner();
    var f = $('#site-footer');
    if (f) f.innerHTML = esc((s.organisationName || 'Mountain River Partners') + ' · MRP Internship Hub') + (s.demoMode ? ' · Stakeholder demonstration prototype: not an approved MRP production service.' : '');
  }
  function renderBanner() {
    var s = S.session || {}, old = $('#banners'); if (old) old.remove();
    if (!s.demoMode) return;
    var b = document.createElement('div'); b.id = 'banners'; b.className = 'demo-banner';
    b.innerHTML = '<span><strong>Demonstration prototype.</strong> Fictional sample data; email is simulated (nothing is sent).</span>' +
      '<label class="row" style="margin:0;font-weight:400;gap:6px"><span>View as</span><select id="role-switch" aria-label="Switch to a demo account"><option value="">Choose a demo role…</option></select></label>' +
      (s.role === 'admin' ? '<button type="button" class="danger" id="demo-reset">Reset demo data</button>' : '');
    $('#site-header').after(b);
    get('/api/demo/accounts').then(function (list) {
      var sel = $('#role-switch'); if (!sel) return;
      sel.innerHTML = '<option value="">Choose a demo role…</option>' + list.map(function (a) {
        return '<option value="' + esc(a.id) + '"' + (s.user && s.user.id === a.id ? ' selected' : '') + '>' + esc(a.label + ': ' + a.name) + '</option>';
      }).join('');
      sel.onchange = function () {
        if (!sel.value) return;
        post('/api/demo/switch', { userId: sel.value }).then(function () { location.href = '/'; }, function (e) { toast(e.message, 'err'); });
      };
    }).catch(function () {});
    var rb = $('#demo-reset');
    if (rb) rb.onclick = function () {
      confirmDialog({ title: 'Reset all demo data?', body: 'This deletes every change made in the demonstration and reloads the fictional sample data. Everyone is signed out.', confirm: 'Reset demo data', danger: true })
        .then(function (r) { if (r.ok) post('/api/demo/reset').then(function () { location.href = '/login.html'; }, function (e) { toast(e.message, 'err'); }); });
    };
  }

  /* gate: true = any signed-in user; array = allowed roles. */
  function denied(title, text) {
    $('main').innerHTML = '<div class="auth-box card"><h1 style="font-size:1.4rem">' + esc(title) + '</h1><p>' + text + '</p><p><a class="btn" href="/dashboard.html">Go to your dashboard</a></p></div>';
  }
  function boot(run, opts) {
    opts = opts || {};
    return get('/api/session').then(function (s) {
      S.session = s;
      renderChrome();
      if (opts.auth) {
        if (!s.user) { location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search); return; }
        if (Array.isArray(opts.auth) && opts.auth.indexOf(s.role) < 0) {
          denied('Not available for your role', 'This page is for ' + opts.auth.map(function (r) { return ROLE[r]; }).join(', ') + '. You are signed in as ' + esc(ROLE[s.role] || s.role) + '.');
          return;
        }
      }
      return Promise.resolve(run(s)).catch(function (e) { console.error(e); $('main').insertAdjacentHTML('afterbegin', '<div class="msg err" role="alert">' + esc(e.message) + '</div>'); });
    }, function (e) {
      $('main').innerHTML = '<div class="msg err" role="alert">' + esc(e.message) + '</div>';
    });
  }
  function isPower(s) { return ['admin', 'manager', 'coordinator'].indexOf(s.role) >= 0; }

  /* Tabs: buttons[data-tab] toggle .tab sections; hash keeps the choice. */
  function tabs(container, onShow) {
    var btns = $$('[data-tab]', container);
    function show(id, focus) {
      btns.forEach(function (b) { var on = b.getAttribute('data-tab') === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      $$('.tab').forEach(function (t) { t.classList.toggle('on', t.id === id); });
      if (history.replaceState) history.replaceState(null, '', '#' + id);
      if (onShow) onShow(id);
      if (focus) { var b = btns.filter(function (x) { return x.getAttribute('data-tab') === id; })[0]; if (b) b.focus(); }
    }
    btns.forEach(function (b) { b.setAttribute('role', 'tab'); b.onclick = function () { show(b.getAttribute('data-tab')); }; });
    container.setAttribute('role', 'tablist');
    window.addEventListener('hashchange', function () {
      var id = location.hash.slice(1);
      if (btns.some(function (b) { return b.getAttribute('data-tab') === id; })) show(id);
    });
    var h = location.hash.slice(1);
    show(btns.some(function (b) { return b.getAttribute('data-tab') === h; }) ? h : btns[0].getAttribute('data-tab'));
    return show;
  }

  function readFileBase64(file) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { rej(new Error('Could not read the file.')); };
      r.readAsDataURL(file);
    });
  }

  /*
   * Which enrolment (intern) or cohort (staff preview) a learning page shows.
   * Renders a picker into el when there is more than one choice.
   * Resolves to { enrolment, cohort, curriculumId, programme, writable, staff }.
   */
  function learningContext(el, s) {
    var key = 'hubCtx_' + s.user.id;
    function pick(list, idParam) {
      var want = H.param(idParam) || sessionStorage.getItem(key);
      return list.filter(function (x) { return x.id === want; })[0] || list[0];
    }
    if (s.role === 'intern') {
      return get('/api/me/enrolments').then(function (list) {
        if (!list.length) throw new Error('You have no enrolments yet.');
        list = list.filter(function (e) { return e.status !== 'suspended'; });
        if (!list.length) throw new Error('Your internship access is suspended. Contact your Coordinator.');
        var cur = pick(list, 'enrolment');
        sessionStorage.setItem(key, cur.id);
        if (list.length > 1 && el) {
          el.innerHTML = '<div class="field" style="max-width:520px"><label for="ctx-pick">Programme and cohort</label><select id="ctx-pick">' + list.map(function (e) {
            return '<option value="' + esc(e.id) + '"' + (e.id === cur.id ? ' selected' : '') + '>' + esc(e.programme.name + ' · ' + e.cohort.name + (e.status !== 'active' ? ' (' + label(e.status) + ')' : '')) + '</option>';
          }).join('') + '</select></div>';
          $('#ctx-pick').onchange = function () { sessionStorage.setItem(key, this.value); location.search = '?enrolment=' + encodeURIComponent(this.value); };
        }
        return { enrolment: cur, cohort: cur.cohort, curriculumId: cur.cohort.curriculumId, programme: cur.programme, writable: cur.status === 'active' && cur.cohort.writable, staff: false };
      });
    }
    return get('/api/scope').then(function (sc) {
      if (!sc.cohorts.length) throw new Error('No cohorts are in your scope.');
      // Open on a current cohort, preferring one with a tracker for this Instructor.
      var rank = function (c) { return c.status !== 'active' ? 2 : c.hasTracker ? 0 : 1; };
      var cur = pick(sc.cohorts.slice().sort(function (a, b) { return rank(a) - rank(b); }), 'cohort');
      sessionStorage.setItem(key, cur.id);
      if (el) {
        el.innerHTML = '<div class="field" style="max-width:520px"><label for="ctx-pick">Cohort (staff preview)</label><select id="ctx-pick">' + sc.cohorts.map(function (c) {
          return '<option value="' + esc(c.id) + '"' + (c.id === cur.id ? ' selected' : '') + '>' + esc(c.programmeName + ' · ' + c.name + ' (' + label(c.status) + ')') + '</option>';
        }).join('') + '</select></div>';
        $('#ctx-pick').onchange = function () { sessionStorage.setItem(key, this.value); location.search = '?cohort=' + encodeURIComponent(this.value); };
      }
      return get('/api/cohorts/' + cur.id).then(function (c) {
        return { enrolment: null, cohort: c, curriculumId: c.curriculumId, programme: { id: c.programmeId, name: c.programmeName, slug: c.programmeSlug, metrics: c.metrics }, writable: false, staff: true };
      });
    });
  }
  /* Course filter for a learning page: every course in the programme. onChange gets '' for all courses. */
  function courseFilter(el, ctx, onChange) {
    var names = (ctx.staff ? ctx.cohort.courses.filter(function (c) { return c.status !== 'retired'; }).map(function (c) { return c.name; }) : ctx.programme.courses || []);
    el.innerHTML = '<div class="field" style="max-width:520px"><label for="course-pick">Course</label><select id="course-pick">' + options(names, '', null, String, 'All courses') + '</select></div>';
    $('#course-pick').onchange = function () { onChange(this.value); };
  }
  /* Curriculum sessions use short course names ("QuickBooks" for "QuickBooks Online"). */
  function sameCourse(a, b) { a = String(a).toLowerCase(); b = String(b).toLowerCase(); return a.indexOf(b) >= 0 || b.indexOf(a) >= 0; }
  var H = { param: param };

  window.Hub = {
    learningContext: learningContext, courseFilter: courseFilter, sameCourse: sameCourse,
    $: $, $$: $$, esc: esc, safeUrl: safeUrl, linkHtml: linkHtml, fmtDate: fmtDate, fmtDateTime: fmtDateTime, today: today, param: param,
    api: api, get: get, post: post, put: put, del: del, ROLE: ROLE, label: label, pill: pill, status: status, msg: msg,
    openDialog: openDialog, confirmDialog: confirmDialog, toast: toast, table: table, options: options, csv: csv, guardUnsaved: guardUnsaved,
    boot: boot, isPower: isPower, tabs: tabs, readFileBase64: readFileBase64, state: S, renderChrome: renderChrome
  };
})();
