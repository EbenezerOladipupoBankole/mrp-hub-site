/* Power Users: compare a proposed assignment version with the published one; approve and publish, reject, or request changes. */
(function () {
  var H = window.Hub, esc = H.esc;
  var KIND = { create: 'New assignment', edit: 'Change to a published assignment', removal: 'Removal request' };
  function side(title, f, other) {
    if (!f) return '<div class="card"><h4>' + title + '</h4><p class="muted">Nothing published yet.</p></div>';
    function v(k, text) { var changed = other && String(other[k] || '') !== String(f[k] || ''); return '<span class="' + (changed ? 'changed' : '') + '">' + text + '</span>'; }
    return '<div class="card"><h4>' + title + '</h4><dl class="kv"><dt>Title</dt><dd>' + v('title', esc(f.title)) + '</dd><dt>Week</dt><dd>' + v('week', esc(f.week)) + '</dd><dt>Due</dt><dd>' + v('dueDate', H.fmtDate(f.dueDate) || '–') + '</dd></dl>' +
      '<p class="pre">' + v('instructions', esc(f.instructions || '')) + '</p></div>';
  }
  function draw() {
    return H.get('/api/approvals').then(function (list) {
      var el = H.$('#approvals');
      if (!list.length) { el.innerHTML = '<p class="empty">No proposals are waiting for approval.</p>'; return; }
      el.innerHTML = list.map(function (x, i) {
        var v = x.version;
        return '<article class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between"><strong>' + esc(KIND[v.kind]) + '</strong>' + H.status('pending') + '</div>' +
          '<div class="muted">' + esc(x.programmeName) + ' · ' + esc(x.cohortName) + ' · ' + esc(x.courseName) + ' · proposed by ' + esc(v.authorName) + ' on ' + H.fmtDateTime(v.submittedAt) + '</div>' +
          (v.reason ? '<p><strong>Reason:</strong> ' + esc(v.reason) + '</p>' : '') +
          (v.kind === 'removal' ? side('Assignment to remove', x.published) : '<div class="compare" style="margin-top:10px">' + side('Currently published', x.published, null) + side('Proposed (version ' + v.n + ', changes highlighted)', v.fields, x.published) + '</div>') +
          (x.cohortWritable ? '<div class="field"><label for="c-' + i + '">Comment (required to reject or request changes)</label><textarea id="c-' + i + '" rows="2"></textarea></div>' +
            '<p class="actions"><button type="button" data-i="' + i + '" data-act="approve">' + (v.kind === 'removal' ? 'Approve removal' : 'Approve and publish') + '</button><button type="button" class="secondary" data-i="' + i + '" data-act="request_changes">Request changes</button><button type="button" class="danger" data-i="' + i + '" data-act="reject">Reject</button></p>'
            : '<p class="note">The cohort is read-only, so this proposal cannot be decided until it is reopened.</p>') + '</article>';
      }).join('');
      el.onclick = function (e) {
        var act = e.target.getAttribute('data-act'); if (!act) return;
        var i = +e.target.getAttribute('data-i'), x = list[i], comment = H.$('#c-' + i).value.trim();
        if (act !== 'approve' && !comment) { H.toast('Add a comment for the Instructor.', 'err'); H.$('#c-' + i).focus(); return; }
        e.target.disabled = true;
        H.post('/api/assignments/' + x.assignmentId + '/decision', { versionId: x.version.id, action: act, comment: comment }).then(function () {
          H.toast(act === 'approve' ? (x.version.kind === 'removal' ? 'Assignment removed from the interns\' view (records kept).' : 'Published. Interns in the cohort were notified.') : 'Decision sent to the Instructor.');
          draw();
        }, function (err) { e.target.disabled = false; H.toast(err.message, 'err'); });
      };
    });
  }
  H.boot(draw, { auth: ['admin', 'manager', 'coordinator'] });
})();
