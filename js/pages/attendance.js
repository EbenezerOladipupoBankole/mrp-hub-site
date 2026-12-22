/* Record attendance per cohort, course and session date. Changes are staged until Save. */
(function () {
  var H = window.Hub, esc = H.esc;
  H.boot(function (s) {
    return H.get('/api/scope').then(function (scope) {
      var el = H.$('#attendance');
      var cohorts = scope.cohorts;
      if (!cohorts.length) { el.innerHTML = '<p class="empty">No cohorts are in your scope.</p>'; return; }
      var first = cohorts.filter(function (c) { return c.status === 'active'; })[0] || cohorts[0];
      el.innerHTML = '<p class="muted">' + (s.role === 'ta' ? 'You can record attendance for your assigned interns.' : s.role === 'instructor' ? 'You can record attendance for your courses.' : 'You can record attendance for cohorts in your programmes.') + ' Historical and archived cohorts are read-only.</p>' +
        '<form class="toolbar" id="att-f"><div class="field"><label for="att-cohort">Cohort</label><select id="att-cohort">' + H.options(cohorts, first.id, 'id', function (c) { return c.programmeName + ' · ' + c.name + ' (' + H.label(c.status) + ')'; }) + '</select></div>' +
        '<div class="field"><label for="att-course">Course</label><select id="att-course"></select></div>' +
        '<div class="field"><label for="att-date">Session date</label><input id="att-date" type="date" value="' + H.today() + '"></div></form><div id="att-table"></div>';
      var state = null, dirty = false;
      H.guardUnsaved(function () { return dirty; });
      function courses() {
        var cid = H.$('#att-cohort').value, c = cohorts.filter(function (x) { return x.id === cid; })[0];
        var list = scope.courses.filter(function (x) { return x.programmeId === c.programmeId; });
        if (s.role === 'instructor') list = list.filter(function (x) { return scope.instructorPairs.some(function (p) { return p.cohortId === cid && p.courseId === x.id; }); });
        H.$('#att-course').innerHTML = H.options(list, list[0] && list[0].id);
      }
      function load() {
        if (!H.$('#att-course').value) { H.$('#att-table').innerHTML = '<p class="empty">No courses available.</p>'; return; }
        return H.get('/api/attendance?cohortId=' + H.$('#att-cohort').value + '&courseId=' + H.$('#att-course').value + '&date=' + H.$('#att-date').value).then(function (d) {
          state = d; dirty = false; draw();
        }, function (e) { H.$('#att-table').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
      }
      function draw() {
        var any = state.rows.some(function (r) { return r.canRecord; });
        H.$('#att-table').innerHTML = (state.writable ? '' : '<p class="note">This cohort is read-only.</p>') + H.table([
          { label: 'Intern', key: 'name' },
          { label: 'Attendance', render: function (r) {
            if (!r.canRecord) return r.status ? H.status(r.status) : '<span class="muted">Not recorded</span>';
            return '<div class="row" role="radiogroup" aria-label="Attendance for ' + esc(r.name) + '">' + [['present', 'Present'], ['absent', 'Absent'], ['excused', 'Excused'], ['', 'Not recorded']].map(function (o) {
              return '<label style="font-weight:400;margin:0;display:flex;gap:4px;align-items:center"><input type="radio" name="a-' + esc(r.internId) + '" value="' + o[0] + '"' + (r.status === o[0] ? ' checked' : '') + ' data-intern="' + esc(r.internId) + '"> ' + o[1] + '</label>';
            }).join('') + '</div>';
          } },
          { label: 'Recorded by', key: 'recordedBy' },
          { label: 'Cohort attendance', num: true, render: function (r) { return r.stats.pct === null ? '–' : r.stats.pct + '% (' + r.stats.present + '/' + r.stats.counted + ')'; } }
        ], state.rows, { empty: 'No interns you can see in this cohort.' }) +
          (any ? '<div class="notice-bar" id="att-bar" hidden><span>Unsaved attendance changes</span><span class="row"><button type="button" id="att-save">Save</button> <button type="button" class="secondary" id="att-cancel">Cancel</button></span></div>' : '');
        H.$('#att-table').onchange = function (e) {
          var id = e.target.getAttribute('data-intern'); if (!id) return;
          state.rows.forEach(function (r) { if (r.internId === id) r.next = e.target.value; });
          dirty = state.rows.some(function (r) { return r.next !== undefined && r.next !== r.status; });
          H.$('#att-bar').hidden = !dirty;
        };
        var sv = H.$('#att-save');
        if (sv) {
          sv.onclick = function () {
            var entries = state.rows.filter(function (r) { return r.next !== undefined && r.next !== r.status; }).map(function (r) { return { internId: r.internId, status: r.next }; });
            sv.disabled = true;
            H.put('/api/attendance', { cohortId: state.cohortId, courseId: state.courseId, date: state.date, entries: entries }).then(function (res) { H.toast('Saved ' + res.changed + ' change(s).'); dirty = false; load(); },
              function (e) { sv.disabled = false; H.toast(e.message, 'err'); });
          };
          H.$('#att-cancel').onclick = function () { dirty = false; load(); };
        }
      }
      var prev = {};
      function remember() { ['#att-cohort', '#att-course', '#att-date'].forEach(function (k) { prev[k] = H.$(k).value; }); }
      function change(fn) {
        if (!dirty) { fn(); remember(); return; }
        H.confirmDialog({ title: 'Discard unsaved attendance?', confirm: 'Discard', danger: true }).then(function (r) {
          if (r.ok) { dirty = false; fn(); remember(); }
          else Object.keys(prev).forEach(function (k) { H.$(k).value = prev[k]; });
        });
      }
      H.$('#att-cohort').onchange = function () { change(function () { courses(); load(); }); };
      H.$('#att-course').onchange = function () { change(load); };
      H.$('#att-date').onchange = function () { change(load); };
      courses(); remember();
      return load();
    });
  }, { auth: ['ta', 'instructor', 'admin', 'manager', 'coordinator'] });
})();
