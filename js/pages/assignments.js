/*
 * Published assignments, filtered by course. Interns submit work and read their
 * feedback; staff read the assignments of a cohort in their scope. The QuickBooks
 * Instructor also gets the certification tracker, the Soft Skills Instructor the
 * typing tracker (the server decides which one, if any).
 */
(function () {
  var H = window.Hub, esc = H.esc;

  function reviewsHtml(s) {
    if (!s.reviews.length) return '<p class="muted">No feedback yet.</p>';
    return '<ul class="timeline">' + s.reviews.map(function (r) {
      return '<li class="' + r.role + '"><div class="meta"><strong>' + (r.role === 'ta' ? 'Teaching Assistant' : 'Instructor') + '</strong> · ' + esc(r.reviewerName) + ' · ' + H.fmtDateTime(r.createdAt) + ' · ' + H.status(r.status) + '</div>' +
        '<div class="pre">' + esc(r.comment) + '</div>' + (r.recommendations ? '<div class="pre muted"><strong>Recommendations:</strong> ' + esc(r.recommendations) + '</div>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  function officialText(s) {
    return s.officialStatus === 'submitted' ? 'Waiting for the Instructor\'s decision' : H.label(s.officialStatus) + ' (Instructor decision)';
  }

  function cardHead(a, badge) {
    return '<article class="card" id="a-' + esc(a.id) + '" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><span class="muted">Week ' + esc(a.published.week) + ' · ' + esc(a.courseName) + ' · due ' + (H.fmtDate(a.published.dueDate) || '–') + '</span>' + badge + '</div>' +
      '<h2 style="margin:.3em 0;font-size:1.2rem">' + esc(a.published.title) + '</h2>' + (a.published.instructions ? '<p class="pre">' + esc(a.published.instructions) + '</p>' : '');
  }
  function byCourse(list, course) { return list.filter(function (a) { return !course || a.courseName === course; }); }

  function trackers(cohort) {
    return H.get('/api/trackers?cohortId=' + cohort.id).then(function (t) {
      var html = '';
      if (t.certifications) html += '<section class="card" id="cert-tracker" style="margin-bottom:12px"><h2 style="margin-top:0">Certification tracker</h2><p class="muted">Summary for ' + esc(cohort.name) + ', from the status each intern saves.</p>' + H.table([
        { label: 'Certification', key: 'name' }, { label: 'Interns', key: 'interns', num: true }, { label: 'Not started', key: 'notStarted', num: true }, { label: 'In progress', key: 'inProgress', num: true },
        { label: 'Passed', key: 'passed', num: true }, { label: 'Pass rate', num: true, render: function (x) { return x.passedPct === null ? '' : x.passedPct + '%'; } }
      ], t.certifications, { empty: 'No certifications are set for this programme.' }) + '</section>';
      if (t.typing) html += '<section class="card" id="typing-tracker" style="margin-bottom:12px"><h2 style="margin-top:0">Typing speed tracker</h2><p class="muted">Latest saved score of each intern in ' + esc(cohort.name) + '. Choose a name to see the full typing log.</p>' + H.table([
        { label: 'Intern', render: function (x) { return '<button type="button" class="link" data-typing="' + esc(x.enrolmentId) + '">' + esc(x.name) + '</button>'; } },
        { label: 'Latest score', num: true, render: function (x) { return x.latest ? x.latest.wpm + ' WPM' : ''; } }, { label: 'Saved on', render: function (x) { return x.latest ? H.fmtDate(x.latest.date) : ''; } }, { label: 'Scores saved', key: 'scores', num: true }
      ], t.typing, { empty: 'No interns are enrolled in this cohort yet.' }) + '</section>';
      var el = H.$('#trackers');
      el.innerHTML = html;
      el.onclick = function (ev) {
        var id = ev.target.getAttribute && ev.target.getAttribute('data-typing'); if (!id) return;
        H.get('/api/trackers/typing/' + id).then(function (d) {
          H.openDialog('<h2>Typing log: ' + esc(d.name) + '</h2><p class="muted">' + esc(d.cohortName) + ' · most recent first</p>' + H.table([
            { label: 'Date', render: function (x) { return H.fmtDate(x.date); } }, { label: 'Words per minute', key: 'wpm', num: true }
          ], d.log, { empty: 'No typing scores saved yet.' }), { title: 'Typing log' });
        }, function (err) { H.toast(err.message, 'err'); });
      };
    });
  }

  function staff(ctx) {
    var course = '';
    return Promise.all([H.get('/api/assignments?cohortId=' + ctx.cohort.id), trackers(ctx.cohort)]).then(function (r) {
      var list = r[0].filter(function (a) { return a.status === 'published'; });
      function draw() {
        var shown = byCourse(list, course);
        H.$('#assignments').innerHTML = '<p class="muted">' + esc(ctx.programme.name) + ' · ' + esc(ctx.cohort.name) + '. ' + shown.length + ' published assignment' + (shown.length === 1 ? '' : 's') + (course ? ' in ' + esc(course) : '') + '. <a href="/reviews.html">Open the review queue</a> for submissions.</p>' +
          (shown.length ? shown.map(function (a) { return cardHead(a, '') + '</article>'; }).join('') : '<p class="empty">No assignments have been published for this choice yet.</p>');
      }
      H.courseFilter(H.$('#course-filter'), ctx, function (v) { course = v; draw(); });
      draw();
    });
  }

  H.boot(function (s) {
    return H.learningContext(H.$('#enrol-picker'), s).then(function (ctx) {
      if (ctx.staff) return staff(ctx);
      var e = ctx.enrolment, course = '';
      H.courseFilter(H.$('#course-filter'), ctx, function (v) { course = v; draw(); });
      function draw() {
        return H.get('/api/me/assignments?enrolmentId=' + e.id).then(function (all) {
          var list = byCourse(all, course);
          var t = H.today();
          var head = '<p class="muted">' + esc(e.programme.name) + ' · ' + esc(e.cohort.name) + '. Only published assignments are shown. Submit a link to your work (Google Drive, OneDrive…) or upload a file (up to 5 MB, prototype storage).</p>' +
            (ctx.writable ? '' : '<p class="note">This enrolment is read-only, so new submissions are closed.</p>');
          H.$('#assignments').innerHTML = head + (list.length ? list.map(function (a) {
            var last = a.submissions[0], late = !last && a.published.dueDate && a.published.dueDate < t;
            var badge = last ? H.status(last.officialStatus) : late ? H.pill('Overdue', 'bad') : H.pill('Not submitted', 'muted');
            return cardHead(a, badge) +
              (last ? '<details' + (last.reviews.length ? ' open' : '') + '><summary>Your submissions (' + a.submissions.length + ') and feedback</summary>' + a.submissions.map(function (x) {
                return '<div style="margin:10px 0;padding-top:8px;border-top:1px solid var(--line)"><div><strong>Attempt ' + x.attempt + '</strong> · ' + H.fmtDateTime(x.submittedAt) + '</div>' +
                  '<div class="muted">Official status: ' + esc(officialText(x)) + ' · TA review: ' + esc(H.label(x.taStatus)) + '</div>' +
                  (x.link ? '<div>Link: <a href="' + esc(x.link) + '" target="_blank" rel="noopener">' + esc(x.link) + '</a></div>' : '') +
                  (x.file ? '<div>File: <a href="/api/files/' + esc(x.file.id) + '">' + esc(x.file.name) + '</a></div>' : '') + (x.note ? '<div class="muted pre">Note: ' + esc(x.note) + '</div>' : '') +
                  '<h3 style="font-size:1rem;margin:.6em 0 .2em">Feedback history</h3>' + reviewsHtml(x) + '</div>';
              }).join('') + '</details>' : '') +
              (ctx.writable ? '<p><button type="button" data-submit="' + esc(a.id) + '"' + (last ? ' class="secondary"' : '') + '>' + (last ? 'Resubmit' : 'Submit work') + '</button></p>' : '') + '</article>';
          }).join('') : '<p class="empty">No assignments have been published for this choice yet.</p>');
          var target = location.hash && H.$(location.hash.replace(/[^#\w-]/g, ''));
          if (target) target.scrollIntoView();
          H.$('#assignments').onclick = function (ev) {
            var id = ev.target.getAttribute && ev.target.getAttribute('data-submit'); if (!id) return;
            submitDialog(list.filter(function (x) { return x.id === id; })[0]);
          };
        });
      }
      function submitDialog(a) {
        var d = H.openDialog('<h2>Submit: ' + esc(a.published.title) + '</h2><form id="sub-form" novalidate>' +
          '<div class="field"><label for="sub-link">Link to your work</label><input id="sub-link" type="url" placeholder="https://..." inputmode="url"></div>' +
          '<div class="field"><label for="sub-file">Or upload a file (PDF, Word, Excel, PowerPoint, CSV, text or image; up to 5 MB)</label><input id="sub-file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg"></div>' +
          '<div class="field"><label for="sub-note">Note for your TA and Instructor (optional)</label><textarea id="sub-note" rows="3" maxlength="2000"></textarea></div>' +
          '<p class="muted">Check that your TA and Instructor can open the link. Uploaded files are kept in the prototype\'s local storage.</p>' +
          '<div id="sub-msg" aria-live="polite"></div><p class="row"><button type="submit">Submit</button> <button type="button" class="secondary" id="sub-cancel">Cancel</button></p></form>', { title: 'Submit work' });
        H.$('#sub-cancel', d).onclick = function () { d.close(); };
        H.$('#sub-form', d).onsubmit = function (ev) {
          ev.preventDefault();
          var link = H.$('#sub-link', d).value.trim(), file = H.$('#sub-file', d).files[0], note = H.$('#sub-note', d).value.trim(), b = H.$('button[type=submit]', d);
          if (!link && !file) return H.msg(H.$('#sub-msg', d), 'Add a link or choose a file.', 'err');
          if (link && !/^https?:\/\//i.test(link)) return H.msg(H.$('#sub-msg', d), 'The link must start with https://', 'err');
          if (file && file.size > 5 * 1048576) return H.msg(H.$('#sub-msg', d), 'The file is larger than 5 MB.', 'err');
          b.disabled = true; H.msg(H.$('#sub-msg', d), file ? 'Uploading…' : 'Submitting…');
          var up = file ? H.readFileBase64(file).then(function (data) { return H.post('/api/files', { name: file.name, data: data }); }) : Promise.resolve(null);
          up.then(function (f) { return H.post('/api/submissions', { enrolmentId: e.id, assignmentId: a.id, link: link, note: note, fileId: f ? f.id : null }); })
            .then(function () { d.close(); H.toast('Submitted. Your TA and Instructor have been notified.'); location.hash = 'a-' + a.id; draw(); },
              function (err) { b.disabled = false; H.msg(H.$('#sub-msg', d), err.message, 'err'); });
        };
      }
      return draw();
    });
  }, { auth: ['intern', 'admin', 'manager', 'coordinator', 'instructor', 'ta'] });
})();
