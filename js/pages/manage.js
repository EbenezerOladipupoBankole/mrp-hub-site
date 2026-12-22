/*
 * Power Users: programmes (details, courses, curriculum versions), cohorts
 * (details and schedule, lifecycle, roster, TA and Instructor staffing).
 * Edits are staged: nothing is saved until Save; Cancel discards; leaving
 * with unsaved changes asks first.
 */
(function () {
  var H = window.Hub, esc = H.esc, S, dirty = {};
  var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var METRICS = [['modules', 'Weekly module completion'], ['quizzes', 'Quiz scores'], ['milestoneTests', 'Milestone tests'], ['certifications', 'Certifications'], ['typingWpm', 'Typing speed'], ['attendance', 'Attendance']];
  function isDirty() { return Object.keys(dirty).some(function (k) { return dirty[k]; }); }
  function lines(t) { return String(t || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
  function qs(o) { return '?' + Object.keys(o).filter(function (k) { return o[k]; }).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&'); }
  function go(o) {
    var f = function () { dirty = {}; location.search = qs(o); };
    if (!isDirty()) return f();
    H.confirmDialog({ title: 'Discard unsaved changes?', confirm: 'Discard and continue', danger: true }).then(function (r) { if (r.ok) f(); });
  }
  /* Staged editing bar for a form. */
  function staged(form, key, save, reset) {
    var bar = document.createElement('div'); bar.className = 'notice-bar'; bar.hidden = true;
    bar.innerHTML = '<span>Unsaved changes</span><span class="row"><button type="button" class="save">Save changes</button> <button type="button" class="secondary cancel">Cancel</button></span>';
    form.appendChild(bar);
    var mark = function () { dirty[key] = true; bar.hidden = false; };
    form.addEventListener('input', mark); form.addEventListener('change', mark);
    form.onsubmit = function (e) { e.preventDefault(); };
    H.$('.cancel', bar).onclick = function () { dirty[key] = false; bar.hidden = true; reset(); };
    H.$('.save', bar).onclick = function () {
      var b = this; b.disabled = true;
      Promise.resolve(save()).then(function () { dirty[key] = false; bar.hidden = true; b.disabled = false; }, function (e) { b.disabled = false; H.toast(e.message, 'err'); });
    };
    return { mark: mark };
  }

  /* ---------------- programme ---------------- */
  function programmeView(p, el) {
    var canEditStatus = S.role === 'admin' || S.role === 'manager';
    el.innerHTML = '<div class="section-head"><h2>' + esc(p.name) + '</h2><a href="/programmes/' + esc(p.slug) + '" target="_blank" rel="noopener">View public page</a></div>' +
      '<div class="tabs" id="ptabs"><button type="button" data-tab="p-cohorts">Cohorts</button><button type="button" data-tab="p-details">Programme details</button><button type="button" data-tab="p-courses">Courses</button><button type="button" data-tab="p-curricula">Curriculum versions</button></div>' +
      '<section class="tab" id="p-cohorts"></section><section class="tab" id="p-details"></section><section class="tab" id="p-courses"></section><section class="tab" id="p-curricula"></section>';
    // Cohorts
    H.$('#p-cohorts').innerHTML = '<div class="section-head"><h3>Cohorts</h3><button type="button" id="new-cohort">New cohort</button></div>' + H.table([
      { label: 'Cohort', render: function (c) { return '<a href="' + qs({ programme: p.id, cohort: c.id }) + '">' + esc(c.name) + '</a>'; } },
      { label: 'Status', render: function (c) { return H.status(c.status); } }, { label: 'Dates', render: function (c) { return H.fmtDate(c.startDate) + ' – ' + H.fmtDate(c.endDate); } },
      { label: 'Active interns', num: true, key: 'activeEnrolments' }, { label: 'Curriculum', render: function (c) { var v = p.curricula.filter(function (x) { return x.id === c.curriculumId; })[0]; return esc(v ? v.label : ''); } }
    ], p.cohorts.sort(function (a, b) { return a.startDate < b.startDate ? 1 : -1; }), { empty: 'No cohorts yet.' });
    H.$('#new-cohort').onclick = function () {
      var pub = p.curricula.filter(function (c) { return c.status === 'published'; });
      var d = H.openDialog('<h2>New cohort in ' + esc(p.name) + '</h2><form id="nc" novalidate><div class="field"><label for="nc-name">Name</label><input id="nc-name" required maxlength="120"></div>' +
        '<div class="row"><div class="field" style="flex:1"><label for="nc-start">Start date</label><input id="nc-start" type="date"></div><div class="field" style="flex:1"><label for="nc-end">End date</label><input id="nc-end" type="date"></div></div>' +
        '<div class="field"><label for="nc-cur">Curriculum version (snapshot)</label><select id="nc-cur">' + H.options(pub, pub.length ? pub[pub.length - 1].id : '', 'id', function (c) { return c.label + (c.sample ? ' (sample)' : ''); }) + '</select></div>' +
        '<p class="muted">The cohort starts in Planning. Its assignments are copied from this curriculum version and published; later template changes do not alter it.</p><div id="nc-msg"></div><p class="row"><button type="submit">Create cohort</button> <button type="button" class="secondary" id="nc-cancel">Cancel</button></p></form>');
      H.$('#nc-cancel', d).onclick = function () { d.close(); };
      H.$('#nc', d).onsubmit = function (e) {
        e.preventDefault();
        H.post('/api/cohorts', { programmeId: p.id, name: H.$('#nc-name', d).value, startDate: H.$('#nc-start', d).value, endDate: H.$('#nc-end', d).value, curriculumId: H.$('#nc-cur', d).value, schedule: [] })
          .then(function (c) { d.close(); go({ programme: p.id, cohort: c.id }); }, function (err) { H.msg(H.$('#nc-msg', d), err.message, 'err'); });
      };
    };
    // Details (staged)
    function detailsForm() {
      var r = (p.resources || []).map(function (x) { return x.title + ' | ' + x.text + ' | ' + (x.public ? 'public' : 'interns') + '\n' + x.links.map(function (l) { return '  ' + l.label + (l.url ? ' | ' + l.url : ''); }).join('\n'); }).join('\n');
      H.$('#p-details').innerHTML = '<form id="pd" class="card" novalidate>' +
        '<div class="field"><label for="pd-name">Programme name</label><input id="pd-name" value="' + esc(p.name) + '" maxlength="120"></div>' +
        '<div class="field"><label for="pd-tag">Tagline</label><input id="pd-tag" value="' + esc(p.tagline) + '" maxlength="200"></div>' +
        '<div class="field"><label for="pd-desc">Description</label><textarea id="pd-desc" rows="4">' + esc(p.description) + '</textarea></div>' +
        '<div class="field"><label for="pd-obj">Objectives (one per line)</label><textarea id="pd-obj" rows="3">' + esc((p.objectives || []).join('\n')) + '</textarea></div>' +
        '<div class="field"><label for="pd-dur">Duration</label><input id="pd-dur" value="' + esc(p.duration) + '"></div>' +
        '<div class="field"><label for="pd-adm">Admission information</label><textarea id="pd-adm" rows="3">' + esc(p.admissionInfo) + '</textarea></div>' +
        '<div class="field"><label for="pd-certs">Certifications (one per line)</label><textarea id="pd-certs" rows="2">' + esc((p.certifications || []).join('\n')) + '</textarea></div>' +
        '<div class="field"><label for="pd-tests">Milestone tests (one per line)</label><textarea id="pd-tests" rows="2">' + esc((p.tests || []).join('\n')) + '</textarea></div>' +
        '<fieldset><legend>Progress metrics tracked for this programme</legend><div class="checks">' + METRICS.map(function (m) { return '<label><input type="checkbox" data-metric="' + m[0] + '"' + ((p.metrics || {})[m[0]] ? ' checked' : '') + '> ' + m[1] + '</label>'; }).join('') + '</div></fieldset>' +
        '<div class="field"><label for="pd-res">Resources: a line "Title | description | public or interns", then indented lines "Label | https://link"</label><textarea id="pd-res" rows="5">' + esc(r) + '</textarea></div>' +
        (canEditStatus ? '<div class="field" style="max-width:240px"><label for="pd-status">Status</label><select id="pd-status">' + H.options(['active', 'inactive'], p.status, null, function (x) { return x === 'active' ? 'Active (listed)' : 'Inactive (hidden)'; }) + '</select></div>' : '') +
        '</form>';
      staged(H.$('#pd'), 'details', function () {
        var resources = [], cur = null;
        H.$('#pd-res').value.split('\n').forEach(function (line) {
          if (!line.trim()) return;
          var parts = line.trim().split('|').map(function (x) { return x.trim(); });
          if (/^\s/.test(line) && cur) cur.links.push({ label: parts[0], url: parts[1] || '' });
          else { cur = { title: parts[0], text: parts[1] || '', public: /public/i.test(parts[2] || ''), links: [] }; resources.push(cur); }
        });
        var metrics = {}; H.$$('[data-metric]').forEach(function (c) { metrics[c.getAttribute('data-metric')] = c.checked; });
        return H.put('/api/programmes/' + p.id, { name: H.$('#pd-name').value, tagline: H.$('#pd-tag').value, description: H.$('#pd-desc').value, objectives: lines(H.$('#pd-obj').value),
          duration: H.$('#pd-dur').value, admissionInfo: H.$('#pd-adm').value, certifications: lines(H.$('#pd-certs').value), tests: lines(H.$('#pd-tests').value), metrics: metrics, resources: resources,
          status: H.$('#pd-status') ? H.$('#pd-status').value : undefined }).then(function (np) { Object.assign(p, np); H.toast('Programme saved.'); });
      }, detailsForm);
    }
    detailsForm();
    // Courses
    H.$('#p-courses').innerHTML = H.table([{ label: 'Course', key: 'name' }, { label: 'Status', render: function (c) { return H.status(c.status === 'retired' ? 'retired' : 'active'); } },
      { label: '', render: function (c) { return '<button type="button" class="secondary" data-course="' + esc(c.id) + '">Edit</button>'; } }], p.courses) +
      '<form id="add-course" class="row" style="margin-top:10px" novalidate><label for="ac-name" class="muted" style="margin:0">New course</label><input id="ac-name" maxlength="120"> <button type="submit">Add course</button></form>';
    H.$('#add-course').onsubmit = function (e) { e.preventDefault(); H.post('/api/programmes/' + p.id + '/courses', { name: H.$('#ac-name').value }).then(function () { H.toast('Course added.'); location.hash = 'p-courses'; location.reload(); }, function (err) { H.toast(err.message, 'err'); }); };
    H.$('#p-courses').onclick = function (e) {
      var id = e.target.getAttribute('data-course'); if (!id) return;
      var c = p.courses.filter(function (x) { return x.id === id; })[0];
      var d = H.openDialog('<h2>Edit course</h2><div class="field"><label for="ec-name">Name</label><input id="ec-name" value="' + esc(c.name) + '"></div><div class="field"><label for="ec-desc">Description</label><textarea id="ec-desc">' + esc(c.description) + '</textarea></div>' +
        '<div class="field"><label for="ec-st">Status</label><select id="ec-st">' + H.options(['active', 'retired'], c.status) + '</select></div><div id="ec-msg"></div><p class="row"><button type="button" id="ec-save">Save</button> <button type="button" class="secondary" id="ec-cancel">Cancel</button></p>');
      H.$('#ec-cancel', d).onclick = function () { d.close(); };
      H.$('#ec-save', d).onclick = function () { H.put('/api/courses/' + id, { name: H.$('#ec-name', d).value, description: H.$('#ec-desc', d).value, status: H.$('#ec-st', d).value }).then(function () { d.close(); location.hash = 'p-courses'; location.reload(); }, function (err) { H.msg(H.$('#ec-msg', d), err.message, 'err'); }); };
    };
    // Curricula
    var draft = p.curricula.filter(function (c) { return c.status === 'draft'; })[0];
    H.$('#p-curricula').innerHTML = '<p class="muted">Published versions are frozen: each cohort keeps the snapshot it was created with. To change the curriculum, create a draft, edit it and publish it as a new version for future cohorts.</p>' +
      H.table([{ label: 'Version', render: function (c) { return esc(c.label) + (c.sample ? ' <span class="sample-tag">Sample</span>' : ''); } }, { label: 'Status', render: function (c) { return H.status(c.status); } },
        { label: 'Weeks', num: true, key: 'weeks' }, { label: 'Assignments', num: true, key: 'assignments' }, { label: 'Used by', render: function (c) { return esc(c.usedBy.join(', ')); } },
        { label: 'Published', render: function (c) { return c.publishedAt ? H.fmtDate(c.publishedAt) : ''; } },
        { label: '', render: function (c) { return c.status === 'draft' ? '<div class="actions"><button type="button" data-cur-edit="' + esc(c.id) + '">Edit draft</button><button type="button" class="secondary" data-cur-pub="' + esc(c.id) + '">Publish</button><button type="button" class="danger" data-cur-del="' + esc(c.id) + '">Delete draft</button></div>' : ''; } }], p.curricula) +
      (draft ? '' : '<p><button type="button" id="cur-new">Create a draft from the latest version</button></p>') + '<div id="cur-editor"></div>';
    var cn = H.$('#cur-new'); if (cn) cn.onclick = function () { H.post('/api/programmes/' + p.id + '/curricula', {}).then(function () { location.hash = 'p-curricula'; location.reload(); }, function (err) { H.toast(err.message, 'err'); }); };
    H.$('#p-curricula').onclick = function (e) {
      var t = e.target, id;
      if ((id = t.getAttribute('data-cur-edit'))) H.get('/api/curricula/' + id).then(function (c) { curriculumEditor(c, p); });
      else if ((id = t.getAttribute('data-cur-pub'))) H.confirmDialog({ title: 'Publish this curriculum version?', body: 'It becomes available for new cohorts and is then frozen. Existing cohorts keep their own version.', confirm: 'Publish' })
        .then(function (r) { if (r.ok) H.post('/api/curricula/' + id + '/publish').then(function () { location.hash = 'p-curricula'; location.reload(); }, function (err) { H.toast(err.message, 'err'); }); });
      else if ((id = t.getAttribute('data-cur-del'))) H.confirmDialog({ title: 'Delete this draft?', confirm: 'Delete draft', danger: true })
        .then(function (r) { if (r.ok) H.del('/api/curricula/' + id).then(function () { location.hash = 'p-curricula'; location.reload(); }, function (err) { H.toast(err.message, 'err'); }); });
    };
    H.tabs(H.$('#ptabs'));
  }

  /* Curriculum draft editor (one item per line, fields split by |), as in the original prototype. */
  function curriculumEditor(c, p) {
    var box = H.$('#cur-editor');
    function fields(line, n) { var q = line.split('|').map(function (x) { return x.trim(); }); return q.length > n ? q.slice(0, n - 1).concat([q.slice(n - 1).join(' | ')]) : q; }
    var WF = {
      objectives: ['Learning objectives (one per line)', function (w) { return (w.objectives || []).join('\n'); }, lines],
      sessions: ['Live sessions (Course | Topic | point; point)', function (w) { return (w.sessions || []).map(function (x) { return [x.course, x.topic, (x.points || []).join('; ')].join(' | '); }).join('\n'); },
        function (t) { return lines(t).map(function (l) { var f = fields(l, 3); return { course: f[0] || '', topic: f[1] || '', points: (f[2] || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean) }; }); }],
      materials: ['Materials (Type | Label | https://link)', function (w) { return (w.materials || []).map(function (m) { return [m.type || 'Reading', m.label, m.url || ''].join(' | ').replace(/ \| $/, ''); }).join('\n'); },
        function (t) { return lines(t).map(function (l) { var f = fields(l, 3); return f.length === 1 ? { type: 'Reading', label: f[0], url: '' } : { type: f[0], label: f[1] || '', url: f[2] || '' }; }); }],
      study: ['Study plan (Day | Task | minutes)', function (w) { return (w.study || []).map(function (x) { return [x.day, x.task, x.mins || ''].join(' | '); }).join('\n'); },
        function (t) { return lines(t).map(function (l) { var f = fields(l, 3); return { day: f[0] || '', task: f[1] || '', mins: +f[2] || 0 }; }); }],
      terms: ['Key terms (Term | Definition)', function (w) { return (w.terms || []).map(function (x) { return x.term + ' | ' + x.def; }).join('\n'); }, function (t) { return lines(t).map(function (l) { var f = fields(l, 2); return { term: f[0] || '', def: f[1] || '' }; }); }],
      quiz: ['Quiz (Question | option; option | number of correct option | explanation)', function (w) { return (w.quiz || []).map(function (q) { return [q.q, (q.options || []).join('; '), (+q.answer || 0) + 1, q.explain || ''].join(' | '); }).join('\n'); },
        function (t) { return lines(t).map(function (l) { var f = fields(l, 4), o = (f[1] || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean); return { q: f[0] || '', options: o, answer: Math.max(0, Math.min(o.length - 1, (parseInt(f[2], 10) || 1) - 1)), explain: f[3] || '' }; }); }]
    };
    var weeks = c.weeks.slice();
    function weekHtml(w, i) {
      return '<details data-w="' + i + '"><summary>Week ' + (i + 1) + ': ' + esc(w.title) + '</summary>' +
        '<div class="field"><label>Title</label><input data-f="title" value="' + esc(w.title) + '"></div><div class="field"><label>Summary</label><textarea data-f="summary" rows="2">' + esc(w.summary) + '</textarea></div>' +
        Object.keys(WF).map(function (k) { return '<div class="field"><label>' + WF[k][0] + '</label><textarea data-f="' + k + '" rows="4">' + esc(WF[k][1](w)) + '</textarea></div>'; }).join('') +
        '<div class="field"><label>Milestone test notice</label><input data-f="test" value="' + esc(w.test || '') + '"></div><div class="field"><label>Other notice</label><input data-f="note" value="' + esc(w.note || '') + '"></div>' +
        '<p><button type="button" class="danger" data-delweek="' + i + '">Remove week ' + (i + 1) + '</button></p></details>';
    }
    box.innerHTML = '<h3>Editing draft ' + esc(c.label) + '</h3><form id="cur-form" novalidate><div class="checks"><label><input type="checkbox" id="cur-sample"' + (c.sample ? ' checked' : '') + '> Label this version as sample content</label></div>' +
      '<div id="cur-weeks">' + weeks.map(weekHtml).join('') + '</div><p><button type="button" class="secondary" id="cur-addweek">Add a week</button></p>' +
      '<h4>Assignments copied into new cohorts</h4><div class="field"><label for="cur-asg">One per line: Week | Course | Title | Instructions</label><textarea id="cur-asg" rows="6">' +
      esc(c.assignments.map(function (a) { var co = c.courses.filter(function (x) { return x.id === a.courseId; })[0]; return [a.week, co ? co.name : '', a.title, a.instructions].join(' | '); }).join('\n')) + '</textarea></div></form>';
    var bar = staged(H.$('#cur-form'), 'curriculum', function () {
      var ws = H.$$('#cur-weeks details').map(function (d) {
        var get = function (f) { return H.$('[data-f="' + f + '"]', d).value; }, o = { title: get('title').trim(), summary: get('summary').trim(), test: get('test').trim(), note: get('note').trim() };
        Object.keys(WF).forEach(function (k) { o[k] = WF[k][2](get(k)); }); return o;
      });
      var asg = lines(H.$('#cur-asg').value).map(function (l) {
        var f = fields(l, 4), co = c.courses.filter(function (x) { return x.name.toLowerCase() === String(f[1] || '').toLowerCase(); })[0];
        if (!co) throw new Error('Unknown course "' + (f[1] || '') + '" in: ' + l);
        return { week: +f[0] || 1, courseId: co.id, title: f[2] || '', instructions: f[3] || '' };
      });
      return H.put('/api/curricula/' + c.id, { weeks: ws, assignments: asg, sample: H.$('#cur-sample').checked }).then(function () { H.toast('Draft saved.'); });
    }, function () { curriculumEditor(c, p); });
    H.$('#cur-addweek').onclick = function () { var n = H.$$('#cur-weeks details').length; H.$('#cur-weeks').insertAdjacentHTML('beforeend', weekHtml({ title: 'New week', summary: '' }, n)); bar.mark(); };
    H.$('#cur-weeks').onclick = function (e) { var i = e.target.getAttribute('data-delweek'); if (i !== null) { e.target.closest('details').remove(); bar.mark(); } };
    box.scrollIntoView();
  }

  /* ---------------- cohort ---------------- */
  function cohortView(c, p, el) {
    var writable = c.writable;
    el.innerHTML = '<p class="crumb"><a href="' + qs({ programme: p.id }) + '">&larr; ' + esc(p.name) + '</a></p>' +
      '<div class="section-head"><h2>' + esc(c.name) + ' ' + H.status(c.status) + '</h2></div>' +
      (writable ? '' : '<p class="note">' + esc(H.label(c.status)) + ' cohorts are read-only for normal operations. Records are kept. ' + (c.canManage ? 'Change the lifecycle status below to reopen it.' : '') + '</p>') +
      '<div class="tabs" id="ctabs"><button type="button" data-tab="c-details">Details and schedule</button><button type="button" data-tab="c-life">Lifecycle</button><button type="button" data-tab="c-roster">Roster</button><button type="button" data-tab="c-staff">Staffing</button></div>' +
      '<section class="tab" id="c-details"></section><section class="tab" id="c-life"></section><section class="tab" id="c-roster"></section><section class="tab" id="c-staff"></section>';

    // Details and schedule (staged)
    function details() {
      var dis = writable ? '' : ' disabled';
      H.$('#c-details').innerHTML = '<form id="cd" class="card" novalidate>' +
        '<div class="field"><label for="cd-name">Name</label><input id="cd-name" value="' + esc(c.name) + '"' + dis + '></div>' +
        '<div class="row"><div class="field" style="flex:1"><label for="cd-start">Start date</label><input id="cd-start" type="date" value="' + esc(c.startDate) + '"' + dis + '></div><div class="field" style="flex:1"><label for="cd-end">End date</label><input id="cd-end" type="date" value="' + esc(c.endDate) + '"' + dis + '></div></div>' +
        '<div class="field"><label for="cd-cur">Curriculum version</label><select id="cd-cur"' + (c.status === 'planning' ? '' : ' disabled') + '>' + H.options(c.curricula, c.curriculumId, 'id', function (x) { return x.label; }) + '</select><div class="muted">Can change only while the cohort is in Planning.</div></div>' +
        '<h3>Live sessions</h3><div class="wrap"><table id="cd-sched"><thead><tr><th>Course</th><th>Day</th><th>Time</th><th>Zoom link</th><th>Note</th><th></th></tr></thead><tbody></tbody></table></div>' +
        (writable ? '<p><button type="button" class="secondary" id="cd-add">Add a session</button></p>' : '') +
        '<div class="field"><label for="cd-tz">Time-zone note shown to interns</label><textarea id="cd-tz" rows="2"' + dis + '>' + esc(c.timezoneNote) + '</textarea></div></form>';
      var tb = H.$('#cd-sched tbody');
      function row(s) {
        s = s || {};
        var tr = document.createElement('tr');
        tr.innerHTML = '<td><select aria-label="Course"' + dis + '>' + H.options(c.courses.filter(function (x) { return x.status !== 'retired' || x.id === s.courseId; }), s.courseId) + '</select></td>' +
          '<td><select aria-label="Day"' + dis + '>' + H.options(DAYS.map(function (d) { return { id: d, name: d }; }), s.day || 'Monday') + '</select></td>' +
          '<td><input aria-label="Time" value="' + esc(s.time || '') + '" placeholder="10:00 am MT"' + dis + '></td><td><input aria-label="Zoom link" type="url" value="' + esc(s.zoom || '') + '" placeholder="https://"' + dis + '></td>' +
          '<td><input aria-label="Note" value="' + esc(s.note || '') + '"' + dis + '></td><td>' + (writable ? '<button type="button" class="danger" aria-label="Remove session">&times;</button>' : '') + '</td>';
        var rb = H.$('button', tr); if (rb) rb.onclick = function () { tr.remove(); H.$('#cd').dispatchEvent(new Event('change')); };
        tb.appendChild(tr);
      }
      (c.schedule || []).forEach(row);
      var ab = H.$('#cd-add'); if (ab) ab.onclick = function () { row(); H.$('#cd').dispatchEvent(new Event('change')); };
      if (writable) staged(H.$('#cd'), 'cohort', function () {
        var sched = H.$$('tr', tb).map(function (tr) { var f = H.$$('select,input', tr); return { courseId: f[0].value, day: f[1].value, time: f[2].value, zoom: f[3].value, note: f[4].value }; });
        return H.put('/api/cohorts/' + c.id, { name: H.$('#cd-name').value, startDate: H.$('#cd-start').value, endDate: H.$('#cd-end').value, curriculumId: H.$('#cd-cur').value, schedule: sched, timezoneNote: H.$('#cd-tz').value })
          .then(function (r) { H.toast(r.changed.length ? 'Saved: ' + r.changed.join(', ') + '.' : 'No changes.'); return H.get('/api/cohorts/' + c.id).then(function (nc) { Object.assign(c, nc); }); });
      }, details);
    }
    details();

    // Lifecycle
    var TEXT = { planning: 'Planning: prepare the cohort', active: 'Active: cohort running', historical: 'Historical: finished, kept accessible (read-only)', archived: 'Archived: restricted, records kept (read-only)' };
    H.$('#c-life').innerHTML = '<p>Current status: ' + H.status(c.status) + ' ' + esc(TEXT[c.status]) + '</p>' +
      (c.transitions && c.transitions.length ? '<p class="actions">' + c.transitions.map(function (t) { return '<button type="button" class="' + (t === 'archived' ? 'danger' : 'secondary') + '" data-to="' + t + '">' + (c.status === 'archived' ? 'Reopen as ' : 'Move to ') + H.label(t) + '</button>'; }).join('') + '</p>' : '') +
      '<h3>Status history</h3>' + H.table([{ label: 'When', render: function (x) { return H.fmtDateTime(x.at); } }, { label: 'By', key: 'by' }, { label: 'Change', render: function (x) { return H.status(x.from) + ' &rarr; ' + H.status(x.to); } }, { label: 'Reason', key: 'reason' }], (c.statusHistory || []).slice().reverse(), { empty: 'No status changes recorded.' });
    H.$('#c-life').onclick = function (e) {
      var to = e.target.getAttribute('data-to'); if (!to) return;
      var need = to === 'archived' || c.status === 'archived';
      H.confirmDialog({ title: (c.status === 'archived' ? 'Reopen ' : 'Move ') + esc(c.name) + ' to ' + H.label(to) + '?', danger: to === 'archived',
        body: to === 'archived' ? 'Archiving restricts normal operations. No records are deleted, and the cohort can be reopened later.' : to === 'historical' ? 'Historical cohorts are read-only for normal operations.' : 'This change is recorded in the audit log.',
        confirm: 'Change status', input: { label: need ? 'Reason (required)' : 'Reason (optional)', required: need } })
        .then(function (r) { if (r.ok) H.post('/api/cohorts/' + c.id + '/status', { status: to, reason: r.value }).then(function () { H.toast('Status changed.'); location.reload(); }, function (err) { H.toast(err.message, 'err'); }); });
    };

    // Roster
    var roster = c.roster || [];
    H.$('#c-roster').innerHTML = '<p class="muted">Interns join through invitation and admission. You can also enrol a person who has already been admitted to a programme (for example a second programme). One person can hold enrolments in several programmes; a second active enrolment in the same cohort is blocked.</p>' +
      H.table([{ label: 'Intern', render: function (x) { return esc(x.name) + '<div class="muted">' + esc(x.email) + '</div>'; } }, { label: 'Enrolment', render: function (x) { return H.status(x.status); } },
        { label: 'Started', render: function (x) { return H.fmtDate(x.startedAt); } }, { label: 'TA', key: 'taName' },
        { label: '', render: function (x) { return writable && x.status === 'active' ? '<button type="button" class="danger" data-end="' + esc(x.enrolmentId) + '" data-name="' + esc(x.name) + '">End enrolment</button>' : ''; } }], roster, { empty: 'No interns enrolled yet.' }) +
      (writable ? '<form id="enrol-form" class="toolbar" novalidate><div class="field" style="max-width:420px"><label for="en-q">Enrol an admitted person (search name or email)</label><input id="en-q" type="search"></div><div class="field"><label for="en-who">Person</label><select id="en-who"><option value="">Search first</option></select></div><button type="submit">Enrol</button></form>' : '');
    H.$('#c-roster').onclick = function (e) {
      var id = e.target.getAttribute('data-end'); if (!id) return;
      var d = H.openDialog('<h2>End enrolment: ' + esc(e.target.getAttribute('data-name')) + '</h2><p>Their submissions, feedback, attendance and progress are kept. Their TA assignment in this cohort ends.</p>' +
        '<div class="field"><label for="ee-st">New status</label><select id="ee-st">' + H.options(['withdrawn', 'completed', 'suspended'], 'withdrawn') + '</select></div><div class="field"><label for="ee-r">Reason</label><textarea id="ee-r" rows="2"></textarea></div>' +
        '<div id="ee-msg"></div><p class="row"><button type="button" class="danger" id="ee-ok">End enrolment</button> <button type="button" class="secondary" id="ee-cancel">Cancel</button></p>');
      H.$('#ee-cancel', d).onclick = function () { d.close(); };
      H.$('#ee-ok', d).onclick = function () { H.post('/api/enrolments/' + id + '/end', { status: H.$('#ee-st', d).value, reason: H.$('#ee-r', d).value }).then(function () { location.hash = 'c-roster'; location.reload(); }, function (err) { H.msg(H.$('#ee-msg', d), err.message, 'err'); }); };
    };
    var ef = H.$('#enrol-form');
    if (ef) {
      var t;
      H.$('#en-q').oninput = function () {
        clearTimeout(t); var q = this.value.trim(); if (q.length < 2) return;
        t = setTimeout(function () { H.get('/api/people?q=' + encodeURIComponent(q)).then(function (list) {
          var ok = list.filter(function (x) { return x.role === 'intern' || x.role === 'applicant'; });
          H.$('#en-who').innerHTML = H.options(ok, '', 'id', function (x) { return x.name + ' (' + x.email + ')'; }, ok.length ? 'Choose a person' : 'No admitted people found');
        }); }, 250);
      };
      ef.onsubmit = function (e) {
        e.preventDefault(); var who = H.$('#en-who').value; if (!who) return H.toast('Choose a person.', 'err');
        H.post('/api/cohorts/' + c.id + '/enrolments', { userId: who }).then(function () { location.hash = 'c-roster'; location.reload(); }, function (err) { H.toast(err.message, 'err'); });
      };
    }

    // Staffing (staged)
    function staffing() {
      var dis = writable && c.canStaff ? '' : ' disabled';
      var active = roster.filter(function (x) { return x.status === 'active'; });
      var current = {}; (c.courseInstructors || []).filter(function (x) { return x.status === 'active'; }).forEach(function (x) { (current[x.courseId] = current[x.courseId] || []).push(x.instructorId); });
      H.$('#c-staff').innerHTML = (c.canStaff ? '' : '<p class="note">Your role cannot change staffing (organisation setting).</p>') +
        '<form id="sf" novalidate><h3>Course Instructors</h3><p class="muted">Instructors see every intern\'s submissions in their course for this cohort, whatever the TA assignment. A course can have several Instructors.</p>' +
        H.table([{ label: 'Course', key: 'name' }, { label: 'Instructors', render: function (co) {
          return '<div class="checks">' + c.staffOptions.instructors.map(function (i) { return '<label><input type="checkbox" data-ci="' + esc(co.id) + '" value="' + esc(i.id) + '"' + ((current[co.id] || []).indexOf(i.id) >= 0 ? ' checked' : '') + dis + '> ' + esc(i.name) + '</label>'; }).join('') + '</div>';
        } }], c.courses.filter(function (x) { return x.status !== 'retired'; })) +
        '<h3>Teaching Assistant per intern</h3><p class="muted">A TA sees and reviews their assigned interns\' submissions in this cohort, across courses.</p>' +
        H.table([{ label: 'Intern', key: 'name' }, { label: 'Teaching Assistant', render: function (x) {
          return '<select data-ta="' + esc(x.userId) + '" aria-label="TA for ' + esc(x.name) + '"' + dis + '>' + H.options(c.staffOptions.tas, x.taId || '', 'id', null, 'No TA') + '</select>';
        } }], active, { empty: 'No active interns.' }) + '</form>' +
        '<details><summary>TA assignment history</summary>' + H.table([{ label: 'Intern', key: 'internName' }, { label: 'TA', key: 'taName' }, { label: 'From', key: 'from' }, { label: 'To', key: 'to' }, { label: 'Status', render: function (x) { return H.status(x.status === 'active' ? 'active' : x.status); } }], (c.taHistory || []).slice().reverse()) + '</details>';
      if (!dis) staged(H.$('#sf'), 'staffing', function () {
        var ta = H.$$('[data-ta]').map(function (s) { return { internId: s.getAttribute('data-ta'), taId: s.value || null }; });
        var changedTa = ta.filter(function (x) { var r = active.filter(function (y) { return y.userId === x.internId; })[0]; return (r.taId || null) !== x.taId; });
        var ci = c.courses.map(function (co) { return { courseId: co.id, instructorIds: H.$$('[data-ci="' + co.id + '"]').filter(function (b) { return b.checked; }).map(function (b) { return b.value; }) }; });
        var reassign = changedTa.filter(function (x) { var r = active.filter(function (y) { return y.userId === x.internId; })[0]; return r.taId; }).length;
        var proceed = reassign ? H.confirmDialog({ title: 'Confirm reassignment', body: reassign + ' intern(s) will move to a different TA (or have their TA removed). Previous assignments stay in the history.', confirm: 'Save staffing' }) : Promise.resolve({ ok: true });
        return proceed.then(function (r) {
          if (!r.ok) throw new Error('Not saved.');
          return H.put('/api/cohorts/' + c.id + '/staffing', { taAssignments: changedTa, courseInstructors: ci }).then(function (res) { H.toast(res.changes + ' staffing change(s) saved.'); location.hash = 'c-staff'; location.reload(); });
        });
      }, staffing);
    }
    staffing();
    H.tabs(H.$('#ctabs'));
  }

  H.boot(function (s) {
    S = s;
    H.guardUnsaved(isDirty);
    return H.get('/api/programmes').then(function (progs) {
      var el = H.$('#manage');
      if (!progs.length) { el.innerHTML = '<p class="empty">No programmes are in your scope.</p>'; return; }
      var pid = H.param('programme'), p = progs.filter(function (x) { return x.id === pid; })[0] || progs[0];
      el.innerHTML = '<div class="toolbar"><div class="field" style="max-width:420px"><label for="prog-pick">Programme</label><select id="prog-pick">' + H.options(progs, p.id, 'id', function (x) { return x.name + (x.status === 'inactive' ? ' (inactive)' : ''); }) + '</select></div>' +
        (s.role === 'admin' || s.role === 'manager' ? '<button type="button" class="secondary" id="add-prog">Add a programme</button>' : '') + '</div><div id="view"></div>';
      H.$('#prog-pick').onchange = function () { go({ programme: this.value }); };
      var ap = H.$('#add-prog');
      if (ap) ap.onclick = function () {
        var d = H.openDialog('<h2>Add a programme</h2><p class="muted">New programmes are labelled as sample content until MRP confirms the details. No code change is needed.</p><form id="np" novalidate>' +
          '<div class="field"><label for="np-name">Programme name</label><input id="np-name" required maxlength="120"></div><div class="field"><label for="np-tag">Tagline</label><input id="np-tag" maxlength="200"></div>' +
          '<div class="field"><label for="np-dur">Duration</label><input id="np-dur" placeholder="12 weeks"></div><div class="field"><label for="np-courses">Courses (one per line)</label><textarea id="np-courses" rows="3"></textarea></div>' +
          '<div class="field"><label for="np-desc">Description</label><textarea id="np-desc" rows="3"></textarea></div><div id="np-msg"></div><p class="row"><button type="submit">Add programme</button> <button type="button" class="secondary" id="np-cancel">Cancel</button></p></form>');
        H.$('#np-cancel', d).onclick = function () { d.close(); };
        H.$('#np', d).onsubmit = function (e) {
          e.preventDefault();
          H.post('/api/programmes', { name: H.$('#np-name', d).value, tagline: H.$('#np-tag', d).value, duration: H.$('#np-dur', d).value, description: H.$('#np-desc', d).value, courses: lines(H.$('#np-courses', d).value),
            admissionInfo: 'Admission is by invitation only.', objectives: [] }).then(function (np) { d.close(); go({ programme: np.id }); }, function (err) { H.msg(H.$('#np-msg', d), err.message, 'err'); });
        };
      };
      var cid = H.param('cohort');
      if (cid) return H.get('/api/cohorts/' + encodeURIComponent(cid)).then(function (c) { cohortView(c, p, H.$('#view')); });
      programmeView(p, H.$('#view'));
    });
  }, { auth: ['admin', 'manager', 'coordinator'] });
})();
