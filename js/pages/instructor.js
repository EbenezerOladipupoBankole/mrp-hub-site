/* Instructor workspace: assigned course/cohort, assignment drafts and proposals, link to reviews. */
(function () {
  var H = window.Hub, esc = H.esc;

  function editor(title, fields, onSave, onSubmit) {
    fields = fields || { title: '', instructions: '', week: 1, dueDate: '' };
    var d = H.openDialog('<h2>' + esc(title) + '</h2><form id="ed" novalidate>' +
      '<div class="field"><label for="ed-title">Title</label><input id="ed-title" maxlength="200" required value="' + esc(fields.title) + '"></div>' +
      '<div class="row"><div class="field" style="flex:1 1 120px"><label for="ed-week">Week</label><input id="ed-week" type="number" min="1" max="60" value="' + esc(fields.week) + '"></div>' +
      '<div class="field" style="flex:1 1 180px"><label for="ed-due">Due date</label><input id="ed-due" type="date" value="' + esc(fields.dueDate) + '"></div></div>' +
      '<div class="field"><label for="ed-ins">Instructions</label><textarea id="ed-ins" rows="7" maxlength="6000">' + esc(fields.instructions) + '</textarea></div>' +
      '<p class="muted">Saving keeps a draft only you and Power Users can see. Interns see the assignment only after a Power User approves and publishes it.</p>' +
      '<div id="ed-msg" aria-live="polite"></div><p class="row"><button type="button" id="ed-save">Save draft</button> <button type="button" id="ed-submit" class="secondary">Save and submit for approval</button> <button type="button" class="secondary" id="ed-cancel">Cancel</button></p></form>', { wide: true, title: title });
    var initial = JSON.stringify(read());
    function read() { return { title: H.$('#ed-title', d).value.trim(), week: +H.$('#ed-week', d).value || 1, dueDate: H.$('#ed-due', d).value, instructions: H.$('#ed-ins', d).value.trim() }; }
    function go(fn) {
      var f = read(); if (!f.title) return H.msg(H.$('#ed-msg', d), 'Add a title.', 'err');
      H.$$('button', d).forEach(function (b) { b.disabled = true; });
      fn(f).then(function () { initial = JSON.stringify(read()); d.close(); }, function (e) { H.$$('button', d).forEach(function (b) { b.disabled = false; }); H.msg(H.$('#ed-msg', d), e.message, 'err'); });
    }
    H.$('#ed-save', d).onclick = function () { go(onSave); };
    H.$('#ed-submit', d).onclick = function () { go(onSubmit); };
    H.$('#ed-cancel', d).onclick = function () {
      if (JSON.stringify(read()) === initial) return d.close();
      H.confirmDialog({ title: 'Discard your unsaved changes?', confirm: 'Discard changes', danger: true }).then(function (r) { if (r.ok) d.close(); });
    };
    d.addEventListener('cancel', function (e) { if (JSON.stringify(read()) !== initial) { e.preventDefault(); H.$('#ed-cancel', d).click(); } });
  }

  H.boot(function () {
    return H.get('/api/scope').then(function (scope) {
      var el = H.$('#inst');
      var cname = {}, crs = {}; scope.cohorts.forEach(function (c) { cname[c.id] = c; }); scope.courses.forEach(function (c) { crs[c.id] = c.name; });
      var pairs = scope.instructorPairs.filter(function (p) { return cname[p.cohortId]; }).sort(function (a, b) { return (cname[a.cohortId].status === 'active' ? 0 : 1) - (cname[b.cohortId].status === 'active' ? 0 : 1); });
      if (!pairs.length) { el.innerHTML = '<p class="empty">You are not assigned to any course yet. A Coordinator assigns Instructors to courses in each cohort.</p>'; return; }
      el.innerHTML = '<div class="toolbar"><div class="field" style="max-width:560px"><label for="pair">Course and cohort</label><select id="pair">' + pairs.map(function (p, i) {
        var c = cname[p.cohortId]; return '<option value="' + i + '">' + esc(crs[p.courseId] + ' · ' + c.programmeName + ' · ' + c.name + ' (' + H.label(c.status) + ')') + '</option>';
      }).join('') + '</select></div></div><div id="pair-view"></div>';
      function load() {
        var p = pairs[+H.$('#pair').value], c = cname[p.cohortId], writable = c.status === 'planning' || c.status === 'active';
        return H.get('/api/assignments?cohortId=' + p.cohortId + '&courseId=' + p.courseId).then(function (list) {
          var html = '<div class="section-head"><h2>Assignments</h2>' + (writable ? '<button type="button" id="new-asg">New assignment draft</button>' : '') + '</div>' +
            (writable ? '' : '<p class="note">' + esc(c.name) + ' is ' + esc(H.label(c.status)) + ': assignments are read-only.</p>') +
            '<p class="muted"><a href="/reviews.html">Open the review queue</a> to see every intern\'s submissions for this course, whatever their TA assignment.</p>' +
            H.table([
              { label: 'Week', num: true, render: function (a) { return esc((a.published || (a.openVersion || a.versions[0]).fields).week); } },
              { label: 'Assignment', render: function (a) { var f = a.published || (a.openVersion || a.versions[0]).fields; return '<strong>' + esc(f.title) + '</strong><div class="muted">Due ' + (H.fmtDate(f.dueDate) || '–') + '</div>'; } },
              { label: 'Published', render: function (a) { return H.status(a.status); } },
              { label: 'Open proposal', render: function (a) { var v = a.openVersion; return v ? H.status(v.state) + ' <span class="muted">' + (v.kind === 'removal' ? 'removal request' : v.kind === 'edit' ? 'change' : 'new') + '</span>' + (v.decision && v.decision.comment ? '<div class="muted">"' + esc(v.decision.comment) + '"</div>' : '') : ''; } },
              { label: '', render: function (a) {
                if (!writable) return '<button type="button" class="link" data-hist="' + esc(a.id) + '">History</button>';
                var v = a.openVersion, b = [];
                if (v && (v.state === 'draft' || v.state === 'changes_requested') && v.kind !== 'removal') b.push('<button type="button" data-edit="' + esc(a.id) + '">Edit draft</button>', '<button type="button" class="secondary" data-submit="' + esc(a.id) + '">Submit for approval</button>', '<button type="button" class="danger" data-discard="' + esc(a.id) + '">Discard</button>');
                else if (v && v.state === 'pending') b.push('<button type="button" class="secondary" data-withdraw="' + esc(a.id) + '">Withdraw proposal</button>');
                else if (a.status === 'published') b.push('<button type="button" class="secondary" data-edit="' + esc(a.id) + '">Propose change</button>', '<button type="button" class="danger" data-remove="' + esc(a.id) + '">Request removal</button>');
                b.push('<button type="button" class="link" data-hist="' + esc(a.id) + '">History</button>');
                return '<div class="actions">' + b.join('') + '</div>';
              } }
            ], list, { empty: 'No assignments yet for this course and cohort.' });
          H.$('#pair-view').innerHTML = html;
          var byId = {}; list.forEach(function (a) { byId[a.id] = a; });
          var nb = H.$('#new-asg');
          if (nb) nb.onclick = function () {
            var created = null;
            function create(f) { return created ? H.put('/api/assignments/' + created.id + '/draft', { fields: f }) : H.post('/api/assignments', { cohortId: p.cohortId, courseId: p.courseId, fields: f }).then(function (a) { created = a; return a; }); }
            editor('New assignment draft', null, function (f) { return create(f).then(function () { H.toast('Draft saved.'); load(); }); },
              function (f) { return create(f).then(function (a) { return H.post('/api/assignments/' + a.id + '/submit'); }).then(function () { H.toast('Submitted for approval.'); load(); }); });
          };
          H.$('#pair-view').onclick = function (e) {
            var t = e.target, id;
            if ((id = t.getAttribute('data-edit'))) {
              var a = byId[id], f = a.openVersion ? a.openVersion.fields : a.published;
              editor(a.openVersion ? 'Edit draft' : 'Propose a change', f,
                function (ff) { return H.put('/api/assignments/' + id + '/draft', { fields: ff }).then(function () { H.toast('Draft saved. The published version is unchanged.'); load(); }); },
                function (ff) { return H.put('/api/assignments/' + id + '/draft', { fields: ff }).then(function () { return H.post('/api/assignments/' + id + '/submit'); }).then(function () { H.toast('Submitted for approval.'); load(); }); });
            } else if ((id = t.getAttribute('data-submit'))) {
              H.post('/api/assignments/' + id + '/submit').then(function () { H.toast('Submitted for approval.'); load(); }, function (err) { H.toast(err.message, 'err'); });
            } else if ((id = t.getAttribute('data-withdraw'))) {
              H.post('/api/assignments/' + id + '/withdraw').then(function () { H.toast('Proposal withdrawn.'); load(); }, function (err) { H.toast(err.message, 'err'); });
            } else if ((id = t.getAttribute('data-discard'))) {
              H.confirmDialog({ title: 'Discard this draft?', body: 'The published version (if any) is not affected.', confirm: 'Discard draft', danger: true }).then(function (r) {
                if (r.ok) H.del('/api/assignments/' + id + '/draft').then(function () { H.toast('Draft discarded.'); load(); }, function (err) { H.toast(err.message, 'err'); });
              });
            } else if ((id = t.getAttribute('data-remove'))) {
              H.confirmDialog({ title: 'Request removal of this assignment?', body: 'A Power User must approve the removal. Submissions and feedback are kept.', confirm: 'Send removal request', danger: true, input: { label: 'Reason', required: true } }).then(function (r) {
                if (r.ok) H.post('/api/assignments/' + id + '/removal', { reason: r.value }).then(function () { H.toast('Removal request sent for approval.'); load(); }, function (err) { H.toast(err.message, 'err'); });
              });
            } else if ((id = t.getAttribute('data-hist'))) {
              var x = byId[id];
              H.openDialog('<h2>Version history</h2>' + H.table([{ label: 'Version', render: function (v) { return 'v' + v.n + ' · ' + esc(v.kind); } }, { label: 'Title', render: function (v) { return esc(v.fields.title); } },
                { label: 'State', render: function (v) { return H.status(v.state) + (v.superseded ? ' <span class="muted">(superseded)</span>' : ''); } }, { label: 'Author', key: 'authorName' },
                { label: 'Decision', render: function (v) { return v.decision ? esc(v.decidedByName) + ', ' + H.fmtDate(v.decision.at) + (v.decision.comment ? '<div class="muted">' + esc(v.decision.comment) + '</div>' : '') : ''; } }], x.versions.slice().reverse()), { wide: true });
            }
          };
        });
      }
      H.$('#pair').onchange = load;
      return load();
    });
  }, { auth: ['instructor'] });
})();
