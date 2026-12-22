/* Review queue for TAs (assigned interns), Instructors (assigned courses) and Power Users (read-only by default). */
(function () {
  var H = window.Hub, esc = H.esc;

  function timeline(list) {
    if (!list.length) return '<p class="muted">No reviews yet.</p>';
    return '<ul class="timeline">' + list.map(function (r) {
      return '<li class="' + r.role + '"><div class="meta"><strong>' + (r.role === 'ta' ? 'TA review' : 'Instructor decision') + '</strong> · ' + esc(r.reviewerName) + ' · ' + H.fmtDateTime(r.createdAt) + ' · ' + H.status(r.status) + '</div>' +
        '<div class="pre">' + esc(r.comment) + '</div>' + (r.recommendations ? '<div class="pre muted"><strong>Recommendations:</strong> ' + esc(r.recommendations) + '</div>' : '') + '</li>';
    }).join('') + '</ul>';
  }

  function openSubmission(id, onChange) {
    return H.get('/api/submissions/' + encodeURIComponent(id)).then(function (s) {
      var form = '';
      if (s.canReview) {
        var opts = s.reviewAs === 'ta' ? [['reviewed', 'Reviewed'], ['needs_revision', 'Needs revision']] : [['accepted', 'Accept'], ['revision_required', 'Revision required']];
        form = '<h3>' + (s.reviewAs === 'ta' ? 'Add your TA review' : 'Record your Instructor decision') + '</h3>' +
          '<p class="muted">' + (s.reviewAs === 'ta' ? 'Your review is kept in the history and shown to the intern and Instructor. The Instructor\'s decision sets the official status.' : 'Your decision becomes the official status. TA feedback stays in the history.') + '</p>' +
          '<form id="rv-form" novalidate><fieldset><legend>' + (s.reviewAs === 'ta' ? 'TA review status' : 'Decision') + '</legend><div class="checks">' + opts.map(function (o, i) {
            return '<label><input type="radio" name="status" value="' + o[0] + '"' + (i === 0 ? ' required' : '') + '> ' + o[1] + '</label>';
          }).join('') + '</div></fieldset>' +
          '<div class="field"><label for="rv-comment">Written feedback</label><textarea id="rv-comment" rows="5" maxlength="6000" required></textarea></div>' +
          '<div class="field"><label for="rv-rec">Improvement recommendations (optional)</label><textarea id="rv-rec" rows="3" maxlength="4000"></textarea></div>' +
          '<div id="rv-msg" aria-live="polite"></div><p class="row"><button type="submit">Save review</button> <button type="button" class="secondary" id="rv-cancel">Cancel</button></p></form>';
      } else form = '<p class="note">You can read this submission but not review it (role, scope, or the cohort is read-only).</p>';
      var d = H.openDialog('<h2>' + esc(s.assignmentTitle) + '</h2>' +
        '<dl class="kv"><dt>Intern</dt><dd>' + esc(s.internName || '') + '</dd><dt>Course</dt><dd>' + esc(s.courseName) + ' · Week ' + esc(s.week) + '</dd><dt>Cohort</dt><dd>' + esc(s.cohortName) + '</dd>' +
        '<dt>Submitted</dt><dd>' + H.fmtDateTime(s.submittedAt) + ' (attempt ' + s.attempt + ')' + (s.dueDate && s.submittedAt.slice(0, 10) > s.dueDate ? ' ' + H.pill('Late', 'bad') : '') + '</dd>' +
        '<dt>Official status</dt><dd>' + H.status(s.officialStatus) + '</dd><dt>TA review</dt><dd>' + H.status(s.taStatus) + '</dd>' +
        (s.link ? '<dt>Link</dt><dd><a href="' + esc(s.link) + '" target="_blank" rel="noopener">' + esc(s.link) + '</a></dd>' : '') +
        (s.file ? '<dt>File</dt><dd><a href="/api/files/' + esc(s.file.id) + '">' + esc(s.file.name) + '</a> (' + Math.ceil(s.file.size / 1024) + ' KB)</dd>' : '') + '</dl>' +
        (s.note ? '<p class="pre"><strong>Intern note:</strong> ' + esc(s.note) + '</p>' : '') +
        (s.instructions ? '<details><summary>Assignment instructions</summary><p class="pre">' + esc(s.instructions) + '</p></details>' : '') +
        (s.attempts.length > 1 ? '<p class="muted">Attempts: ' + s.attempts.map(function (a) { return a.id === s.id ? '<strong>' + a.attempt + '</strong>' : '<button type="button" class="link" data-open="' + esc(a.id) + '">' + a.attempt + '</button>'; }).join(' · ') + '</p>' : '') +
        '<h3>Review history</h3>' + timeline(s.reviews) + form, { wide: true, title: 'Submission' });
      d.addEventListener('click', function (e) { var o = e.target.getAttribute && e.target.getAttribute('data-open'); if (o) { d.close(); openSubmission(o, onChange); } });
      var f = H.$('#rv-form', d);
      if (f) {
        H.$('#rv-cancel', d).onclick = function () { d.close(); };
        f.onsubmit = function (e) {
          e.preventDefault();
          var st = H.$('input[name=status]:checked', f), comment = H.$('#rv-comment', d).value.trim();
          if (!st) return H.msg(H.$('#rv-msg', d), 'Choose a status.', 'err');
          if (!comment) return H.msg(H.$('#rv-msg', d), 'Write your feedback.', 'err');
          H.$('button[type=submit]', f).disabled = true;
          H.post('/api/submissions/' + s.id + '/reviews', { status: st.value, comment: comment, recommendations: H.$('#rv-rec', d).value.trim() })
            .then(function () { d.close(); H.toast('Review saved. The intern has been notified.'); if (onChange) onChange(); },
              function (err) { H.$('button[type=submit]', f).disabled = false; H.msg(H.$('#rv-msg', d), err.message, 'err'); });
        };
      }
    }, function (e) { H.toast(e.message, 'err'); });
  }
  window.HubReviews = { open: openSubmission };

  H.boot(function (s) {
    return H.get('/api/scope').then(function (scope) {
      var el = H.$('#reviews');
      var def = s.role === 'ta' ? 'needs_ta' : s.role === 'instructor' ? 'needs_decision' : '';
      el.innerHTML = '<p class="muted">' + (s.role === 'ta' ? 'Submissions from your assigned interns in your assigned cohorts, across their courses.' : s.role === 'instructor' ? 'Every intern\'s submissions in the courses and cohorts you teach, whatever their TA assignment.' : 'Submissions in your programmes (read-only unless policy allows Power User reviews).') + '</p>' +
        '<form class="toolbar" id="filters"><div class="field"><label for="f-cohort">Cohort</label><select id="f-cohort">' + H.options(scope.cohorts, '', 'id', function (c) { return c.programmeName + ' · ' + c.name + ' (' + H.label(c.status) + ')'; }, 'All my cohorts') + '</select></div>' +
        '<div class="field"><label for="f-status">Show</label><select id="f-status">' + H.options([['', 'All submissions'], ['needs_ta', 'Waiting for TA review'], ['needs_decision', 'Waiting for Instructor decision'], ['revision_required', 'Revision required'], ['accepted', 'Accepted']].map(function (o) { return { id: o[0], name: o[1] }; }), def) + '</select></div>' +
        '<div class="field"><label for="f-q">Intern or assignment</label><input id="f-q" type="search"></div>' +
        '<div class="field checks" style="flex:0 1 auto"><label><input type="checkbox" id="f-latest" checked> Latest attempt only</label></div></form><div id="queue"></div>';
      var data = [];
      function load() {
        var q = '/api/submissions?latest=' + (H.$('#f-latest').checked ? '1' : '0') + (H.$('#f-cohort').value ? '&cohortId=' + H.$('#f-cohort').value : '') + (H.$('#f-status').value ? '&status=' + H.$('#f-status').value : '');
        return H.get(q).then(function (list) { data = list; draw(); });
      }
      function draw() {
        var t = H.$('#f-q').value.trim().toLowerCase();
        var rows = data.filter(function (x) { return !t || (x.internName + ' ' + x.assignmentTitle).toLowerCase().indexOf(t) >= 0; });
        H.$('#queue').innerHTML = '<p class="muted">' + rows.length + ' submission' + (rows.length === 1 ? '' : 's') + '</p>' + H.table([
          { label: 'Intern', render: function (x) { return esc(x.internName); } },
          { label: 'Assignment', render: function (x) { return esc(x.assignmentTitle) + '<div class="muted">Week ' + esc(x.week) + ' · ' + esc(x.courseName) + (x.attempt > 1 ? ' · attempt ' + x.attempt : '') + '</div>'; } },
          { label: 'Cohort', key: 'cohortName' }, { label: 'Submitted', render: function (x) { return H.fmtDate(x.submittedAt); } },
          { label: 'TA review', render: function (x) { return H.status(x.taStatus); } }, { label: 'Official', render: function (x) { return H.status(x.officialStatus); } },
          { label: '', render: function (x) { return '<button type="button" class="secondary" data-open="' + esc(x.id) + '">Open</button>'; } }
        ], rows, { empty: 'No submissions match these filters.' });
      }
      H.$('#filters').onchange = load; H.$('#f-q').oninput = draw;
      H.$('#filters').onsubmit = function (e) { e.preventDefault(); };
      el.addEventListener('click', function (e) { var id = e.target.getAttribute && e.target.getAttribute('data-open'); if (id) openSubmission(id, load); });
      return load().then(function () { if (H.param('submission')) openSubmission(H.param('submission'), load); });
    });
  }, { auth: ['ta', 'instructor', 'admin', 'manager', 'coordinator'] });
})();
