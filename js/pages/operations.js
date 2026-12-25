/*
 * Operations tracker for Power Users: the original tracker screen (sidebar views,
 * KPIs, charts, tables) fed by live Hub records for one cohort at a time.
 */
(function () {
  var H = window.Hub, esc = H.esc;
  var VIEWS = [
    ['overview', '&#9673;', 'Overview', 'Leadership overview', 'Live Hub records · operational summary'],
    ['interns', '&#9678;', 'Intern progress', 'Intern progress', 'Pseudonymous learner progress'],
    ['assignments', '&#9636;', 'Assignments', 'Assignment pipeline', 'Current official statuses · open Reviews for individual work'],
    ['milestones', '&#9671;', 'Milestones', 'Milestones', 'Certification results saved by interns'],
    ['typing', '&#9000;', 'Typing log', 'Typing log', 'Saved, self-reported practice scores']
  ];
  var STATUSES = ['accepted', 'submitted', 'revision_required', 'overdue'];
  function name(st) { return st === 'overdue' ? 'Overdue' : H.label(st); }
  function pct(n, d) { return d ? Math.round(100 * n / d) : null; }
  function show(v, unit) { return v === null || v === undefined ? '–' : v + (unit || ''); }
  function median(a) { if (!a.length) return null; a = a.slice().sort(function (x, y) { return x - y; }); var m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
  function kpi(k, v, sub, warn) { return '<article class="ops-kpi' + (warn ? ' warning' : '') + '"><div class="ops-kpi-label">' + esc(k) + '</div><div class="ops-kpi-value">' + esc(v) + '</div><div class="ops-kpi-sub">' + esc(sub || '') + '</div></article>'; }
  function track(p, cls) { return '<div class="ops-track"><div class="ops-fill ' + (cls || '') + '" style="width:' + p + '%"></div></div>'; }
  function panel(title, hint, body, tag) { return '<article class="ops-panel"><div class="ops-title"><h2>' + title + '</h2>' + (tag ? '<span class="ops-pill">' + esc(tag) + '</span>' : '') + '</div><p class="ops-hint">' + hint + '</p>' + body + '</article>'; }

  H.boot(function () {
    return H.get('/api/scope').then(function (scope) {
      var el = H.$('#ops'), d = null, view = 'overview';
      if (!scope.cohorts.length) { el.innerHTML = '<p class="empty">No cohorts are in your scope.</p>'; return; }
      var first = scope.cohorts.filter(function (c) { return c.status === 'active'; })[0] || scope.cohorts[0];
      H.$('#ops-nav').innerHTML = VIEWS.map(function (v) { return '<button type="button" class="secondary ops-nav" data-view="' + v[0] + '"><span class="ops-icon" aria-hidden="true">' + v[1] + '</span> ' + v[2] + '</button>'; }).join('');
      el.innerHTML = '<div class="ops-head"><div><h1 id="ops-title"></h1><p id="ops-sub"></p></div><span class="ops-badge" id="ops-badge"></span></div>' +
        '<div class="ops-toolbar"><label class="ops-filter">Cohort <select id="ops-cohort">' + H.options(scope.cohorts, first.id, 'id', function (c) { return c.programmeName + ' · ' + c.name + ' (' + H.label(c.status) + ')'; }) + '</select></label>' +
        '<label class="ops-filter">Teaching Assistant <select id="ops-ta"></select></label><label class="ops-filter">Assignment course <select id="ops-course"></select></label><span class="ops-spacer"></span>' +
        '<button type="button" class="secondary" id="ops-reset">Reset filters</button><button type="button" id="ops-csv">Download CSV</button></div>' +
        '<p class="ops-hint">TA and course filters narrow the displayed records. TA measures describe caseload and support signals, not staff performance ratings.</p><div id="ops-view"></div>' +
        '<p class="ops-hint">Current Hub snapshot · no names, emails, staff notes or submission links of interns included.</p>';

      function people() { var ta = H.$('#ops-ta').value; return d.interns.filter(function (x) { return !ta || x.taId === ta; }); }
      function byFilters(list) { var ta = H.$('#ops-ta').value, c = H.$('#ops-course').value; return list.filter(function (x) { return (!ta || x.taId === ta) && (!c || x.courseId === c); }); }
      function weeks(p) { return Array.from({ length: d.weeks }, function (_, i) { return pct(p.filter(function (x) { return x.weekCompletion[i]; }).length, p.length) || 0; }); }

      var draw = {
        overview: function (p, a) {
          var due = a.filter(function (x) { return x.isDue; }), hrs = median(byFilters(d.reviewHours).map(function (x) { return x.h; })), follow = p.filter(function (x) { return x.followUp.length; }).length, wk = weeks(p);
          var counts = STATUSES.map(function (st) { return a.filter(function (x) { return x.status === st; }).length; }), max = Math.max.apply(null, counts.concat([1]));
          return '<div class="ops-kpis">' + kpi('Interns in cohort', p.length, 'active and completed') + kpi('On-time submissions', show(pct(due.filter(function (x) { return x.onTime; }).length, due.length), '%'), 'of due assignment items') +
            kpi('Feedback turnaround', hrs === null ? '–' : Math.round(hrs) + ' h', 'median time to first review') + kpi('Open follow-ups', follow, 'attendance, missing or returned work', true) + '</div>' +
            '<div class="ops-two">' + panel('Weekly module completion', 'Select a week to see its recorded completion.', wk.map(function (v, i) { return '<div class="ops-bar"><button type="button" class="link" data-week="' + (i + 1) + '" aria-label="Week ' + (i + 1) + '">' + String(i + 1).padStart(2, '0') + '</button>' + track(v) + '<strong>' + v + '%</strong></div>'; }).join('') || '<p>No modules in this curriculum yet.</p>') +
            panel('Assignment pipeline', 'Official status of the latest submission, and missing past-due work', STATUSES.map(function (st, i) { return '<div class="ops-status"><span>' + name(st) + '</span>' + track(100 * counts[i] / max, st) + '<strong>' + counts[i] + '</strong></div>'; }).join('')) + '</div>' +
            panel('TA caseload and support signals', 'Assigned caseload and follow-up counts. Learner outcomes are context, not a measure of TA effectiveness.', H.table([{ label: 'TA', key: 'name' }, { label: 'Assigned interns', key: 'n', num: true }, { label: 'Interns with follow-up', key: 'f', num: true }, { label: 'Average attendance', num: true, render: function (t) { return t.att === null ? 'Not recorded' : t.att + '%'; } }],
              d.tas.filter(function (t) { return !H.$('#ops-ta').value || t.id === H.$('#ops-ta').value; }).map(function (t) {
                var mine = p.filter(function (x) { return x.taId === t.id; }), at = mine.filter(function (x) { return x.attendance !== null; });
                return { name: t.name, n: mine.length, f: mine.filter(function (x) { return x.followUp.length; }).length, att: at.length ? Math.round(at.reduce(function (n, x) { return n + x.attendance; }, 0) / at.length) : null };
              }), { empty: 'No TA assignments in this cohort.' }), 'Operational view') +
            '<div class="ops-two">' + panel('Signals for leadership review', 'Use these patterns to ask where the process needs support; they are not performance ratings.', H.table([{ label: 'Area', key: 'a' }, { label: 'Signal', key: 's' }, { label: 'Discussion prompt', key: 'q' }], [
              { a: 'Review queue', s: counts[1] + ' waiting for an Instructor', q: 'Review capacity and hand-offs' }, { a: 'Returned work', s: counts[2] + ' need revision', q: 'Is the feedback clear enough to act on?' }, { a: 'Past due', s: counts[3] + ' missing', q: 'Check reminders and access' }]), 'Discussion prompts') +
            panel('How to use this view', 'A leadership summary should guide process questions, not expose private learner details.', '<div class="ops-strip"><span class="ops-mini">Cohort<strong>' + esc(d.cohort.name) + '</strong></span><span class="ops-mini">Last refreshed<strong>' + H.fmtDateTime(d.generatedAt) + '</strong></span></div>') + '</div>';
        },
        interns: function (p) {
          return panel('Intern progress · pseudonymous IDs', 'Interns are identified only by labels in this view.', H.table([{ label: 'Intern ID', key: 'id' }, { label: 'TA', key: 'taName' }, { label: 'Attendance', num: true, render: function (x) { return x.attendance === null ? 'Not recorded' : x.attendance + '%'; } }, { label: 'Assignments', key: 'submitted', num: true },
            { label: 'Modules', num: true, render: function (x) { return x.modules + ' / ' + d.weeks; } }, { label: 'Quiz avg', num: true, render: function (x) { return show(x.quiz, '%'); } },
            { label: 'Follow-up', render: function (x) { return '<span class="ops-pill ' + (x.followUp.length ? 'red' : 'green') + '">' + (x.followUp.length ? 'Follow-up' : 'Clear') + '</span>' + (x.followUp.length ? '<div class="muted">' + esc(x.followUp.join('; ')) + '</div>' : ''); } }], p, { empty: 'No interns for this filter.' }), p.length + ' interns');
        },
        assignments: function (p, a) {
          return panel('Assignment pipeline', 'Latest submission for each intern and assignment. <a href="/reviews.html">Open the review queue</a>.', H.table([{ label: 'Intern ID', key: 'intern' }, { label: 'Teaching Assistant', key: 'taName' }, { label: 'Course', key: 'course' }, { label: 'Assignment', key: 'task' },
            { label: 'Submitted', render: function (x) { return H.fmtDate(x.submittedAt); } }, { label: 'Status', render: function (x) { return '<span class="ops-pill ' + (x.status === 'accepted' ? 'green' : x.status === 'submitted' ? '' : 'red') + '">' + name(x.status) + '</span>'; } }], a, { empty: 'No matching submissions.' }), a.length + ' records');
        },
        milestones: function (p) {
          var rows = d.certifications.map(function (n, i) { var k = p.filter(function (x) { return x.certs[i]; }).length; return { name: n, k: k, rate: pct(k, p.length) }; });
          return (rows.length ? '<div class="ops-kpis">' + rows.map(function (x) { return kpi(x.name, show(x.rate, '%'), x.k + ' / ' + p.length + ' passed'); }).join('') + '</div>' : '') +
            panel('Milestone checks', 'Certification passes are self-reported by interns.' + (d.tests.length ? ' Results of milestone tests (' + esc(d.tests.join(', ')) + ') are not recorded in the Hub yet.' : ''),
              H.table([{ label: 'Checkpoint', key: 'name' }, { label: 'Passed', num: true, render: function (x) { return x.k + ' / ' + p.length; } }, { label: 'Pass rate', num: true, render: function (x) { return show(x.rate, '%'); } }], rows, { empty: 'This programme does not track certifications.' }));
        },
        typing: function (p) {
          if (!d.typing) return panel('Typing practice log', 'This programme does not track typing speed.', '');
          var all = []; p.forEach(function (x) { x.wpm.forEach(function (w) { all.push(w); }); });
          all.sort(function (x, y) { return x.date < y.date ? 1 : -1; });
          return '<div class="ops-kpis">' + kpi('Interns with logs', p.filter(function (x) { return x.wpm.length; }).length + ' / ' + p.length) + kpi('Median recorded WPM', show(median(all.map(function (w) { return w.wpm; })))) + kpi('Logged scores', all.length) + '</div>' +
            panel('Typing practice log', 'The 12 most recent scores. Use as a learning-support signal, not as a performance score.', all.slice(0, 12).map(function (w) { return '<div class="ops-status"><span>' + H.fmtDate(w.date) + '</span>' + track(Math.min(100, w.wpm)) + '<strong>' + w.wpm + ' WPM</strong></div>'; }).join('') || '<p>No typing scores logged.</p>');
        }
      };
      function render() {
        var v = VIEWS.filter(function (x) { return x[0] === view; })[0];
        H.$$('.ops-nav').forEach(function (b) { var on = b.getAttribute('data-view') === view; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
        H.$('#ops-title').textContent = v[3]; H.$('#ops-sub').textContent = v[4];
        H.$('#ops-badge').textContent = d.cohort.name.toUpperCase() + ' · ' + H.label(d.cohort.status).toUpperCase();
        H.$('#ops-view').innerHTML = draw[view](people(), byFilters(d.assignments));
      }
      function load() {
        return H.get('/api/operations?cohortId=' + H.$('#ops-cohort').value).then(function (x) {
          d = x;
          H.$('#ops-ta').innerHTML = H.options(d.tas, '', 'id', null, 'All TAs'); H.$('#ops-course').innerHTML = H.options(d.courses, '', 'id', null, 'All courses');
          render();
        });
      }
      H.$('#ops-nav').onclick = function (e) { var b = e.target.closest('[data-view]'); if (b && d) { view = b.getAttribute('data-view'); render(); } };
      H.$('#ops-cohort').onchange = function () { load().catch(function (e) { H.toast(e.message, 'err'); }); };
      H.$('#ops-ta').onchange = H.$('#ops-course').onchange = render;
      H.$('#ops-reset').onclick = function () { H.$('#ops-ta').value = ''; H.$('#ops-course').value = ''; render(); H.toast('Filters reset.'); };
      H.$('#ops-view').onclick = function (e) {
        var w = +(e.target.getAttribute && e.target.getAttribute('data-week')); if (!w) return;
        H.openDialog('<h2>Week ' + w + ' · module completion</h2><p>' + weeks(people())[w - 1] + '% of the interns shown have marked this module complete. This is a support signal, not proof of why learners progress at this rate.</p>', { title: 'Week detail' });
      };
      H.$('#ops-csv').onclick = function () {
        if (!d) return;
        function safe(v) { v = String(v === null || v === undefined ? '' : v); return /^[=+@-]/.test(v) ? "'" + v : v; }
        var rows = [['Record type', 'Intern ID', 'Teaching Assistant', 'Course', 'Attendance %', 'Assignments', 'Modules completed', 'Quiz average %', 'Follow-up', 'Assignment', 'Submitted date', 'Status']]
          .concat(people().map(function (x) { return ['Intern', x.id, x.taName, '', x.attendance, x.submitted, x.modules + ' of ' + d.weeks, x.quiz, x.followUp.join('; '), '', '', '']; }))
          .concat(byFilters(d.assignments).map(function (x) { return ['Assignment', x.intern, x.taName, x.course, '', '', '', '', '', x.task, x.submittedAt.slice(0, 10), name(x.status)]; }));
        H.csv('mrp-operations-' + H.today() + '.csv', rows.map(function (r) { return r.map(safe); }));
      };
      return load();
    });
  }, { auth: ['admin', 'manager', 'coordinator'] });
})();
