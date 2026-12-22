/* Power Users: invitations (individual and bulk), invitation management, admission queue, decisions, simulated outbox. */
(function () {
  var H = window.Hub, esc = H.esc, scope;
  var OUTCOME_KIND = { 'Sent': 'ok', 'Existing Account': 'info', 'New': 'ok', 'Already Invited': 'warn', 'Already Enrolled': 'warn', 'Invalid Email': 'bad', 'Duplicate in batch': 'warn', 'Failed': 'bad' };
  function outcome(o) { return H.pill(o, OUTCOME_KIND[o] || ''); }
  function cohortLabel(c) { return c.name + ' (' + H.label(c.status) + ')'; }
  function progOptions(sel, placeholder) { return H.options(scope.programmes, sel, 'id', null, placeholder); }
  function cohortsOf(pid, writableOnly) { return scope.cohorts.filter(function (c) { return c.programmeId === pid && (!writableOnly || c.status === 'planning' || c.status === 'active'); }); }

  /* ---------------- Invite ---------------- */
  function inviteTab() {
    var el = H.$('#invite');
    el.innerHTML = '<p class="muted">Invitations go to the simulated outbox: no real email is sent until MRP approves an email provider and sender. Each person gets a unique, single-use link that expires after the configured number of days.</p>' +
      '<form id="inv-form" class="card" novalidate><div class="row" style="align-items:flex-end">' +
      '<div class="field" style="flex:1 1 220px"><label for="inv-prog">Programme</label><select id="inv-prog" required>' + progOptions('', 'Choose a programme') + '</select></div>' +
      '<div class="field" style="flex:1 1 220px"><label for="inv-cohort">Cohort (Planning or Active)</label><select id="inv-cohort" required></select></div></div>' +
      '<div class="field"><label for="inv-emails">Email addresses: one address, or a list separated by new lines, commas or semicolons</label><textarea id="inv-emails" rows="5" placeholder="name@example.test"></textarea></div>' +
      '<div class="field"><label for="inv-csv">Or load a CSV file (every email address in the file is used)</label><input id="inv-csv" type="file" accept=".csv,text/csv,.txt"></div>' +
      '<div id="inv-msg" aria-live="polite"></div><p class="row"><button type="submit">Preview</button></p></form><div id="inv-preview"></div><h2>Recent batches</h2><div id="batches"></div>';
    var prog = H.$('#inv-prog'), coh = H.$('#inv-cohort'), source = 'pasted list';
    prog.onchange = function () { coh.innerHTML = H.options(cohortsOf(prog.value, true), '', 'id', cohortLabel, 'Choose a cohort'); };
    prog.onchange();
    H.$('#inv-csv').onchange = function () {
      var f = this.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var found = String(r.result).match(/[^\s,;"'<>]+@[^\s,;"'<>]+/g) || [];
        H.$('#inv-emails').value = found.join('\n'); source = 'csv';
        H.msg(H.$('#inv-msg'), found.length + ' address(es) loaded from ' + f.name + '. Check them, then Preview.');
      };
      r.readAsText(f);
    };
    H.$('#inv-emails').oninput = function () { source = 'pasted list'; };
    H.$('#inv-form').onsubmit = function (e) {
      e.preventDefault();
      var body = { programmeId: prog.value, cohortId: coh.value, emails: H.$('#inv-emails').value, source: source };
      if (!body.programmeId || !body.cohortId) return H.msg(H.$('#inv-msg'), 'Choose a programme and cohort.', 'err');
      H.msg(H.$('#inv-msg'), '');
      H.post('/api/invitations/preview', body).then(function (p) {
        H.$('#inv-preview').innerHTML = '<h2>Preview</h2><p><strong>' + p.toSend + '</strong> invitation(s) will be sent; <strong>' + p.skipped + '</strong> address(es) will be skipped.</p>' +
          H.table([{ label: 'Email', render: function (r) { return esc(r.email || r.input); } }, { label: 'Result', render: function (r) { return outcome(r.send ? (r.outcome === 'New' ? 'Will send' : r.outcome) : r.outcome); } }, { label: 'Detail', key: 'reason' }], p.rows) +
          '<p class="row"><button type="button" id="inv-send"' + (p.toSend ? '' : ' disabled') + '>Confirm and send ' + p.toSend + ' invitation(s)</button> <button type="button" class="secondary" id="inv-back">Edit list</button></p>';
        H.$('#inv-back').onclick = function () { H.$('#inv-preview').innerHTML = ''; H.$('#inv-emails').focus(); };
        H.$('#inv-send').onclick = function () {
          this.disabled = true;
          H.post('/api/invitations/batch', body).then(function (b) { H.$('#inv-emails').value = ''; showBatch(b, H.$('#inv-preview')); loadBatches(); }, function (err) { H.msg(H.$('#inv-msg'), err.message, 'err'); });
        };
      }, function (err) { H.msg(H.$('#inv-msg'), err.message, 'err'); });
    };
    loadBatches();
  }
  function showBatch(b, box) {
    var failed = b.results.filter(function (r) { return r.outcome === 'Failed'; }).length;
    var counts = {}; b.results.forEach(function (r) { counts[r.outcome] = (counts[r.outcome] || 0) + 1; });
    box.innerHTML = '<h2>Batch result</h2><p>' + Object.keys(counts).map(function (k) { return outcome(k) + ' ' + counts[k]; }).join(' &nbsp; ') + '</p>' +
      H.table([{ label: 'Email', key: 'email' }, { label: 'Outcome', render: function (r) { return outcome(r.outcome); } }, { label: 'Detail', key: 'reason' }], b.results) +
      (failed ? '<p><button type="button" data-retry="' + esc(b.id) + '">Retry the ' + failed + ' failed only</button></p>' : '');
  }
  function loadBatches() {
    return H.get('/api/invitations/batches').then(function (list) {
      var box = H.$('#batches');
      box.innerHTML = H.table([{ label: 'When', render: function (b) { return H.fmtDateTime(b.createdAt); } }, { label: 'Cohort', key: 'cohortName' }, { label: 'By', key: 'createdByName' }, { label: 'Source', key: 'source' },
        { label: 'Outcomes', render: function (b) { var c = {}; b.results.forEach(function (r) { c[r.outcome] = (c[r.outcome] || 0) + 1; }); return Object.keys(c).map(function (k) { return outcome(k) + ' ' + c[k]; }).join(' '); } },
        { label: '', render: function (b) { return '<button type="button" class="secondary" data-batch="' + esc(b.id) + '">Details</button>'; } }], list.slice(0, 15), { empty: 'No batches yet.' });
      box.onclick = function (e) {
        var id = e.target.getAttribute('data-batch'); if (!id) return;
        var b = list.filter(function (x) { return x.id === id; })[0], d = H.openDialog('<div id="bd"></div>', { wide: true }); showBatch(b, H.$('#bd', d));
      };
    });
  }
  document.addEventListener('click', function (e) {
    var id = e.target.getAttribute && e.target.getAttribute('data-retry'); if (!id) return;
    e.target.disabled = true;
    H.post('/api/invitations/batches/' + id + '/retry-failed').then(function (b) { H.toast('Retried ' + b.retried + ' failed invitation(s).'); showBatch(b, e.target.closest('#inv-preview, #bd') || H.$('#inv-preview')); loadBatches(); },
      function (err) { H.toast(err.message, 'err'); });
  });

  /* ---------------- Invitations ---------------- */
  function invitationsTab() {
    var el = H.$('#invitations');
    el.innerHTML = '<form class="toolbar" id="il-f"><div class="field"><label for="il-prog">Programme</label><select id="il-prog">' + progOptions('', 'All programmes') + '</select></div>' +
      '<div class="field"><label for="il-status">Status</label><select id="il-status">' + H.options(['sent', 'accepted', 'expired', 'revoked', 'failed'], '', null, null, 'All statuses') + '</select></div>' +
      '<div class="field"><label for="il-q">Email</label><input id="il-q" type="search"></div></form><div id="il-list"></div>';
    var data = [];
    function load() {
      var q = '/api/invitations?' + (H.$('#il-prog').value ? 'programmeId=' + H.$('#il-prog').value + '&' : '') + (H.$('#il-status').value ? 'status=' + H.$('#il-status').value : '');
      return H.get(q).then(function (list) { data = list; draw(); });
    }
    function draw() {
      var t = H.$('#il-q').value.trim().toLowerCase();
      H.$('#il-list').innerHTML = H.table([
        { label: 'Email', render: function (i) { return esc(i.email) + (i.kind === 'staff' ? ' ' + H.pill('Staff: ' + (H.ROLE[i.role] || i.role), 'info') : ''); } },
        { label: 'Cohort', render: function (i) { return esc(i.cohortName ? i.programmeName + ' · ' + i.cohortName : '–'); } },
        { label: 'Status', render: function (i) { return H.status(i.status); } }, { label: 'Expires', render: function (i) { return i.status === 'sent' || i.status === 'expired' ? H.fmtDate(i.expiresAt) : ''; } },
        { label: 'Invited by', key: 'invitedBy' },
        { label: 'Actions', render: function (i) {
          var b = [];
          if (i.status === 'sent') b.push('<button type="button" data-act="copy" data-id="' + esc(i.id) + '">Copy link</button>');
          if (['sent', 'expired', 'failed'].indexOf(i.status) >= 0) b.push('<button type="button" class="secondary" data-act="regen" data-id="' + esc(i.id) + '">Regenerate link</button>');
          if (['sent', 'failed', 'expired'].indexOf(i.status) >= 0) b.push('<button type="button" class="danger" data-act="revoke" data-id="' + esc(i.id) + '">Revoke</button>');
          if (['revoked', 'expired', 'failed'].indexOf(i.status) >= 0) b.push('<button type="button" class="secondary" data-act="reinvite" data-id="' + esc(i.id) + '">Re-invite</button>');
          b.push('<button type="button" class="link" data-act="hist" data-id="' + esc(i.id) + '">History</button>');
          return '<div class="actions">' + b.join('') + '</div>';
        } }
      ], data.filter(function (i) { return !t || i.email.indexOf(t) >= 0; }), { empty: 'No invitations match.' });
    }
    H.$('#il-f').onchange = load; H.$('#il-q').oninput = draw; H.$('#il-f').onsubmit = function (e) { e.preventDefault(); };
    H.$('#il-list').onclick = function (e) {
      var act = e.target.getAttribute('data-act'), id = e.target.getAttribute('data-id'); if (!act) return;
      var inv = data.filter(function (x) { return x.id === id; })[0];
      if (act === 'copy') {
        H.get('/api/invitations/' + id + '/link').then(function (r) {
          (navigator.clipboard ? navigator.clipboard.writeText(r.link) : Promise.reject()).then(function () { H.toast('Link copied. The same link stays active until ' + H.fmtDate(r.expiresAt) + '.'); },
            function () { H.openDialog('<h2>Invitation link</h2><p>Copy this link (it stays active; nothing was changed):</p><p class="pre" style="user-select:all">' + esc(r.link) + '</p>'); });
        }, function (err) { H.toast(err.message, 'err'); });
      } else if (act === 'regen') {
        H.confirmDialog({ title: 'Regenerate the invitation link?', body: 'The current link for <strong>' + esc(inv.email) + '</strong> will stop working immediately. A new link is created and sent to the simulated outbox. The invitation\'s history is kept.', confirm: 'Regenerate link', danger: true })
          .then(function (r) { if (r.ok) H.post('/api/invitations/' + id + '/regenerate', { confirm: true }).then(function () { H.toast('New link created; the old link no longer works.'); load(); }, function (err) { H.toast(err.message, 'err'); }); });
      } else if (act === 'revoke') {
        H.confirmDialog({ title: 'Revoke this invitation?', body: 'The link for ' + esc(inv.email) + ' will stop working. You can re-invite later; the history is kept.', confirm: 'Revoke', danger: true, input: { label: 'Reason (optional)' } })
          .then(function (r) { if (r.ok) H.post('/api/invitations/' + id + '/revoke', { reason: r.value }).then(function () { H.toast('Invitation revoked.'); load(); }, function (err) { H.toast(err.message, 'err'); }); });
      } else if (act === 'reinvite') {
        H.post('/api/invitations/' + id + '/reinvite').then(function () { H.toast('New invitation sent. The previous one stays in the history.'); load(); }, function (err) { H.toast(err.message, 'err'); });
      } else if (act === 'hist') {
        H.openDialog('<h2>History: ' + esc(inv.email) + '</h2>' + (inv.previousInvitationId ? '<p class="muted">Re-issued from an earlier invitation.</p>' : '') +
          H.table([{ label: 'When', render: function (h) { return H.fmtDateTime(h.at); } }, { label: 'Event', render: function (h) { return esc(h.action.replace(/_/g, ' ')); } }, { label: 'Detail', render: function (h) { return esc(h.reason || (h.attempt ? 'attempt ' + h.attempt : '')); } }], inv.history));
      }
    };
    return load();
  }

  /* ---------------- Pending admissions ---------------- */
  function queueTab() {
    var el = H.$('#queue');
    el.innerHTML = '<p class="muted">Registration never grants access by itself. Approving places the applicant in a cohort and activates their access. You can change the cohort within the same programme.</p>' +
      '<form class="toolbar" id="q-f"><div class="field"><label for="q-prog">Programme</label><select id="q-prog">' + progOptions('', 'All programmes') + '</select></div>' +
      '<div class="field"><label for="q-cohort">Invited cohort</label><select id="q-cohort"></select></div>' +
      '<div class="field"><label for="q-from">Registered from</label><input id="q-from" type="date"></div><div class="field"><label for="q-to">to</label><input id="q-to" type="date"></div></form>' +
      '<div class="row" style="margin-bottom:8px"><button type="button" id="q-approve" disabled>Approve selected</button> <button type="button" class="danger" id="q-reject" disabled>Reject selected</button> <span class="muted" id="q-count"></span></div><div id="q-list"></div>';
    var data = [], sel = {}, place = {};
    function fillCohorts() { var p = H.$('#q-prog').value; H.$('#q-cohort').innerHTML = H.options(p ? cohortsOf(p) : scope.cohorts, '', 'id', function (c) { return (p ? '' : c.programmeName + ' · ') + cohortLabel(c); }, 'All cohorts'); }
    fillCohorts();
    function load() {
      var q = '/api/admissions?status=pending' + (H.$('#q-prog').value ? '&programmeId=' + H.$('#q-prog').value : '') + (H.$('#q-cohort').value ? '&cohortId=' + H.$('#q-cohort').value : '') +
        (H.$('#q-from').value ? '&from=' + H.$('#q-from').value : '') + (H.$('#q-to').value ? '&to=' + H.$('#q-to').value : '');
      return H.get(q).then(function (list) { data = list; sel = {}; draw(); });
    }
    function draw() {
      H.$('#q-list').innerHTML = H.table([
        { label: '<input type="checkbox" id="q-all" aria-label="Select all">', render: function (a) { return '<input type="checkbox" data-sel="' + esc(a.id) + '" aria-label="Select ' + esc(a.name) + '"' + (sel[a.id] ? ' checked' : '') + '>'; } },
        { label: 'Applicant', render: function (a) { return '<strong>' + esc(a.name) + '</strong><div class="muted">' + esc(a.email) + '</div>' + (a.emailVerified ? '' : H.pill('Email not verified', 'bad')); } },
        { label: 'Programme', key: 'programmeName' },
        { label: 'Invited to', render: function (a) { return esc(a.cohortName); } },
        { label: 'Place in', render: function (a) {
          var list = cohortsOf(a.programmeId, true), cur = place[a.id] || (list.some(function (c) { return c.id === a.cohortId; }) ? a.cohortId : '');
          return '<select data-place="' + esc(a.id) + '" aria-label="Cohort for ' + esc(a.name) + '">' + H.options(list, cur, 'id', cohortLabel, 'Choose a cohort') + '</select>';
        } },
        { label: 'Registered', render: function (a) { return H.fmtDate(a.registeredAt); } },
        { label: 'Other enrolments', render: function (a) { return a.otherEnrolments.length ? esc(a.otherEnrolments.map(function (e) { return e.programmeName + ' · ' + e.cohortName + ' (' + H.label(e.status) + ')'; }).join('; ')) : ''; } },
        { label: '', render: function (a) { return '<div class="actions"><button type="button" data-one="approve" data-id="' + esc(a.id) + '">Approve</button><button type="button" class="danger" data-one="reject" data-id="' + esc(a.id) + '">Reject</button></div>'; } }
      ], data, { empty: 'No pending admissions match these filters.' });
      update();
    }
    function update() {
      var n = Object.keys(sel).filter(function (k) { return sel[k]; }).length;
      H.$('#q-approve').disabled = H.$('#q-reject').disabled = !n; H.$('#q-count').textContent = n ? n + ' selected' : '';
    }
    H.$('#q-prog').onchange = function () { fillCohorts(); load(); };
    ['#q-cohort', '#q-from', '#q-to'].forEach(function (k) { H.$(k).onchange = load; });
    H.$('#q-f').onsubmit = function (e) { e.preventDefault(); };
    H.$('#q-list').onchange = function (e) {
      var t = e.target;
      if (t.id === 'q-all') { data.forEach(function (a) { sel[a.id] = t.checked; }); H.$$('[data-sel]').forEach(function (c) { c.checked = t.checked; }); }
      else if (t.getAttribute('data-sel')) sel[t.getAttribute('data-sel')] = t.checked;
      else if (t.getAttribute('data-place')) place[t.getAttribute('data-place')] = t.value;
      update();
    };
    H.$('#q-list').onclick = function (e) { var a = e.target.getAttribute('data-one'); if (a) decide(a, [e.target.getAttribute('data-id')]); };
    H.$('#q-approve').onclick = function () { decide('approve', Object.keys(sel).filter(function (k) { return sel[k]; })); };
    H.$('#q-reject').onclick = function () { decide('reject', Object.keys(sel).filter(function (k) { return sel[k]; })); };

    var CAT = { eligible: ['Eligible', 'ok'], needs_information: ['Needs information', 'warn'], rejected: ['Cannot process', 'bad'], skipped: ['Skipped', 'muted'] };
    function decide(action, ids) {
      var items = ids.map(function (id) { var s = H.$('[data-place="' + id + '"]'); return { id: id, cohortId: action === 'approve' && s ? s.value : undefined }; });
      function preflight(reason) {
        return H.post('/api/admissions/preflight', { action: action, items: items, reason: reason }).then(function (p) {
          var ok = p.rows.filter(function (r) { return r.category === 'eligible'; }).length;
          var d = H.openDialog('<h2>' + (action === 'approve' ? 'Approve' : 'Reject') + ' ' + ids.length + ' applicant(s): check before processing</h2>' +
            '<p>' + Object.keys(CAT).map(function (k) { return H.pill(CAT[k][0], CAT[k][1]) + ' ' + (p.counts[k] || 0); }).join(' &nbsp; ') + '</p>' +
            H.table([{ label: 'Applicant', render: function (r) { return esc(r.name) + '<div class="muted">' + esc(r.email) + '</div>'; } }, { label: 'Check', render: function (r) { return H.pill(CAT[r.category][0], CAT[r.category][1]); } },
              { label: 'Reason or placement', render: function (r) { return esc(r.reason || (r.cohortName ? 'Placement: ' + r.cohortName : '')); } }], p.rows) +
            (action === 'reject' ? '<div class="field"><label for="dec-reason">Reason for rejection (recorded and shown in the audit log)</label><textarea id="dec-reason" rows="3">' + esc(reason || '') + '</textarea></div>' :
              '<div class="field"><label for="dec-reason">Note (optional)</label><textarea id="dec-reason" rows="2">' + esc(reason || '') + '</textarea></div>') +
            '<p class="muted">Only eligible records are processed. Others are reported with their reason.</p><div id="dec-msg"></div><p class="row"><button type="button" id="dec-ok"' + (ok || action === 'reject' ? '' : ' disabled') + '>' + (action === 'approve' ? 'Approve ' + ok + ' eligible' : 'Reject eligible') + '</button>' +
            (action === 'reject' ? ' <button type="button" class="secondary" id="dec-recheck">Re-check with this reason</button>' : '') + ' <button type="button" class="secondary" id="dec-cancel">Cancel</button></p>', { wide: true });
          H.$('#dec-cancel', d).onclick = function () { d.close(); };
          var rc = H.$('#dec-recheck', d); if (rc) rc.onclick = function () { var v = H.$('#dec-reason', d).value.trim(); d.close(); preflight(v); };
          H.$('#dec-ok', d).onclick = function () {
            var v = H.$('#dec-reason', d).value.trim();
            if (action === 'reject' && !v) return H.msg(H.$('#dec-msg', d), 'Give a reason for the rejection.', 'err');
            this.disabled = true;
            H.post('/api/admissions/decide', { action: action, items: items, reason: v }).then(function (res) {
              d.close();
              var OUT = { success: ['Done', 'ok'], rejected: ['Not processed', 'bad'], skipped: ['Skipped', 'muted'], failed: ['Failed', 'bad'] };
              H.openDialog('<h2>Results</h2><p>' + Object.keys(OUT).map(function (k) { return H.pill(OUT[k][0], OUT[k][1]) + ' ' + (res.counts[k] || 0); }).join(' &nbsp; ') + '</p>' +
                H.table([{ label: 'Applicant', render: function (r) { return esc(r.name) + '<div class="muted">' + esc(r.email) + '</div>'; } }, { label: 'Outcome', render: function (r) { return H.pill(OUT[r.outcome][0], OUT[r.outcome][1]); } },
                  { label: 'Detail', render: function (r) { return esc(r.outcome === 'success' ? (action === 'approve' ? 'Approved and enrolled in ' + r.cohortName : 'Rejected') : r.reason); } }], res.results), { wide: true });
              load();
            }, function (err) { H.msg(H.$('#dec-msg', d), err.message, 'err'); });
          };
        }, function (err) { H.toast(err.message, 'err'); });
      }
      preflight('');
    }
    return load();
  }

  /* ---------------- Decided ---------------- */
  function decidedTab() {
    var el = H.$('#decided');
    el.innerHTML = '<form class="toolbar" id="d-f"><div class="field"><label for="d-status">Status</label><select id="d-status">' + H.options(['approved', 'rejected', 'withdrawn', 'suspended'], 'approved') + '</select></div>' +
      '<div class="field"><label for="d-prog">Programme</label><select id="d-prog">' + progOptions('', 'All programmes') + '</select></div></form><div id="d-list"></div>';
    var data = [];
    function load() {
      return H.get('/api/admissions?status=' + H.$('#d-status').value + (H.$('#d-prog').value ? '&programmeId=' + H.$('#d-prog').value : '')).then(function (list) {
        data = list;
        H.$('#d-list').innerHTML = H.table([
          { label: 'Applicant', render: function (a) { return '<strong>' + esc(a.name) + '</strong><div class="muted">' + esc(a.email) + '</div>'; } },
          { label: 'Programme', key: 'programmeName' },
          { label: 'Cohort', render: function (a) { return esc(a.placementCohortName || a.cohortName) + (a.placementCohortName && a.placementCohortName !== a.cohortName ? '<div class="muted">Invited to ' + esc(a.cohortName) + '</div>' : ''); } },
          { label: 'Status', render: function (a) { return H.status(a.status) + (a.reason ? '<div class="muted">' + esc(a.reason) + '</div>' : ''); } },
          { label: 'Decided', render: function (a) { return a.decidedAt ? H.fmtDate(a.decidedAt) + '<div class="muted">' + esc(a.decidedBy) + '</div>' : ''; } },
          { label: '', render: function (a) {
            return '<div class="actions">' + (a.status === 'approved' ? '<button type="button" class="danger" data-st="suspended" data-id="' + esc(a.id) + '">Suspend</button>' : a.status === 'suspended' ? '<button type="button" data-st="approved" data-id="' + esc(a.id) + '">Reinstate</button>' : '') +
              '<button type="button" class="link" data-hist="' + esc(a.id) + '">History</button></div>';
          } }
        ], list, { empty: 'Nothing here.' });
      });
    }
    H.$('#d-f').onchange = load;
    H.$('#d-list').onclick = function (e) {
      var id = e.target.getAttribute('data-id'), st = e.target.getAttribute('data-st'), h = e.target.getAttribute('data-hist');
      if (h) { var a = data.filter(function (x) { return x.id === h; })[0]; H.openDialog('<h2>Admission history: ' + esc(a.name) + '</h2>' + H.table([{ label: 'When', render: function (x) { return H.fmtDateTime(x.at); } }, { label: 'Status', render: function (x) { return H.status(x.status); } }, { label: 'Note', key: 'note' }], a.history)); return; }
      if (!st) return;
      H.confirmDialog({ title: st === 'suspended' ? 'Suspend this intern\'s access?' : 'Reinstate access?', body: st === 'suspended' ? 'Their enrolment becomes suspended. Records are kept.' : 'Their enrolment becomes active again.', confirm: st === 'suspended' ? 'Suspend' : 'Reinstate', danger: st === 'suspended', input: { label: 'Reason', required: true } })
        .then(function (r) { if (r.ok) H.post('/api/admissions/' + id + '/status', { status: st, reason: r.value }).then(function () { H.toast('Saved.'); load(); }, function (err) { H.toast(err.message, 'err'); }); });
    };
    return load();
  }

  /* ---------------- Outbox ---------------- */
  function outboxTab() {
    return H.get('/api/outbox').then(function (list) {
      H.$('#outbox').innerHTML = '<p class="note"><strong>Simulated email.</strong> Nothing in this list was delivered to a real inbox. Personal invitation links are not stored in messages; use Copy Link on the Invitations tab.</p>' +
        H.table([{ label: 'When', render: function (m) { return H.fmtDateTime(m.createdAt); } }, { label: 'To', key: 'to' }, { label: 'Subject', key: 'subject' },
          { label: 'Delivery', render: function (m) { return m.status === 'failed' ? H.pill('Failed (simulated)', 'bad') + '<div class="muted">' + esc(m.error) + '</div>' : H.pill('Simulated', 'info'); } },
          { label: 'Invitation', render: function (m) { return m.invitationStatus ? H.status(m.invitationStatus) : ''; } },
          { label: '', render: function (m) { return '<button type="button" class="secondary" data-msg="' + esc(m.id) + '">View</button>'; } }], list, { empty: 'The outbox is empty.' });
      H.$('#outbox').onclick = function (e) {
        var id = e.target.getAttribute('data-msg'); if (!id) return;
        var m = list.filter(function (x) { return x.id === id; })[0];
        H.openDialog('<h2>' + esc(m.subject) + '</h2><p class="muted">To ' + esc(m.to) + ' · ' + H.fmtDateTime(m.createdAt) + ' · simulated</p><div class="card pre">' + esc(m.bodyText) + '</div>');
      };
    });
  }

  H.boot(function () {
    return H.get('/api/scope').then(function (sc) {
      scope = sc;
      var loaded = {};
      var loaders = { invite: inviteTab, invitations: invitationsTab, queue: queueTab, decided: decidedTab, outbox: outboxTab };
      H.tabs(H.$('#tabs'), function (id) {
        if (id === 'invitations' || id === 'queue' || id === 'decided' || id === 'outbox' || !loaded[id]) { loaded[id] = 1; Promise.resolve(loaders[id]()).catch(function (e) { H.$('#' + id).innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; }); }
      });
    });
  }, { auth: ['admin', 'manager', 'coordinator'] });
})();
