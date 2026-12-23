/* People in scope; staff roles (Admin only, staged Save/Cancel); staff invitations (Admin only). */
(function () {
  var H = window.Hub, esc = H.esc;
  var ROLES = ['admin', 'manager', 'coordinator', 'instructor', 'ta'];
  H.boot(function (s) {
    var admin = s.role === 'admin', changes = {};
    H.guardUnsaved(function () { return Object.keys(changes).length > 0; });
    return Promise.all([H.get('/api/people'), H.get('/api/scope')]).then(function (r) {
      var people = r[0], progs = r[1].programmes, el = H.$('#people');
      el.innerHTML = '<p class="muted">' + (admin ? 'Only an Admin can grant, change or revoke staff roles. Changes are staged until you save them.' : 'You can see people in your programmes. Only an Admin can change staff roles.') + '</p>' +
        '<form class="toolbar" id="pf"><div class="field"><label for="pf-q">Search</label><input id="pf-q" type="search" placeholder="Name or email"></div><div class="field"><label for="pf-role">Role</label><select id="pf-role">' + H.options(ROLES.concat(['intern', 'applicant']), '', null, function (x) { return H.ROLE[x]; }, 'All roles') + '</select></div></form>' +
        '<div id="plist"></div>' + (admin ? '<div class="notice-bar" id="pbar" hidden><span id="pbar-text"></span><span class="row"><button type="button" id="psave">Save role changes</button> <button type="button" class="secondary" id="pcancel">Cancel</button></span></div>' +
        '<h2>Invite a staff member</h2><form id="si" class="card" novalidate><div class="row" style="align-items:flex-end"><div class="field" style="flex:1 1 220px"><label for="si-email">Email</label><input id="si-email" type="email"></div>' +
        '<div class="field" style="flex:1 1 160px"><label for="si-role">Role</label><select id="si-role">' + H.options(ROLES, 'instructor', null, function (x) { return H.ROLE[x]; }) + '</select></div></div>' +
        '<fieldset><legend>Programmes (Coordinators)</legend><div class="checks">' + progs.map(function (p) { return '<label><input type="checkbox" name="si-prog" value="' + esc(p.id) + '"> ' + esc(p.name) + '</label>'; }).join('') + '</div></fieldset>' +
        '<div id="si-msg"></div><p><button type="submit">Send staff invitation (simulated email)</button></p></form>' : '');
      function draw() {
        var q = H.$('#pf-q').value.trim().toLowerCase(), role = H.$('#pf-role').value;
        var rows = people.filter(function (p) { return (!q || (p.name + ' ' + p.email).toLowerCase().indexOf(q) >= 0) && (!role || p.role === role); });
        H.$('#plist').innerHTML = H.table([
          { label: 'Person', render: function (p) { return '<strong>' + esc(p.name) + '</strong><div class="muted">' + esc(p.email) + '</div>'; } },
          { label: 'Role', render: function (p) {
            var c = changes[p.id], cur = c ? c.role || '' : (ROLES.indexOf(p.role) >= 0 ? p.role : '');
            if (!admin || p.id === s.user.id || p.enrolments.some(function (e) { return e.status === 'active'; })) return esc(H.ROLE[p.role] || p.role) + (p.id === s.user.id ? ' <span class="muted">(you)</span>' : '');
            return '<select data-role="' + esc(p.id) + '" aria-label="Role for ' + esc(p.name) + '">' + H.options(ROLES, cur, null, function (x) { return H.ROLE[x]; }, p.role === 'intern' || p.role === 'applicant' ? H.ROLE[p.role] + ' (no staff role)' : 'No staff role') + '</select>' +
              ((c ? c.role : p.role) === 'coordinator' ? '<div class="checks">' + progs.map(function (pr) { var ids = c ? c.programmeIds : p.programmeIds; return '<label><input type="checkbox" data-prog="' + esc(p.id) + '" value="' + esc(pr.id) + '"' + (ids.indexOf(pr.id) >= 0 ? ' checked' : '') + '> ' + esc(pr.name) + '</label>'; }).join('') + '</div>' : '');
          } },
          { label: 'Programmes', render: function (p) { return p.programmeIds.length ? esc(p.programmeIds.map(function (id) { var x = progs.filter(function (pr) { return pr.id === id; })[0]; return x ? x.name : ''; }).join(', ')) : ''; } },
          { label: 'Enrolments', render: function (p) { return esc(p.enrolments.map(function (e) { return e.programmeName + ' · ' + e.cohortName + ' (' + H.label(e.status) + ')'; }).join('; ')); } }
        ], rows, { empty: 'No people match.' });
        if (admin) { var n = Object.keys(changes).length; H.$('#pbar').hidden = !n; H.$('#pbar-text').textContent = n + ' unsaved role change(s)'; }
      }
      H.$('#pf').oninput = draw; H.$('#pf').onsubmit = function (e) { e.preventDefault(); };
      draw();
      if (!admin) return;
      H.$('#plist').onchange = function (e) {
        var t = e.target, id = t.getAttribute('data-role') || t.getAttribute('data-prog'); if (!id) return;
        var p = people.filter(function (x) { return x.id === id; })[0];
        var c = changes[id] || { userId: id, role: ROLES.indexOf(p.role) >= 0 ? p.role : null, programmeIds: p.programmeIds.slice() };
        if (t.getAttribute('data-role')) c.role = t.value || null;
        else c.programmeIds = H.$$('[data-prog="' + id + '"]').filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
        var same = (c.role || null) === (ROLES.indexOf(p.role) >= 0 ? p.role : null) && JSON.stringify(c.programmeIds) === JSON.stringify(p.programmeIds);
        if (same) delete changes[id]; else changes[id] = c;
        draw();
      };
      H.$('#pcancel').onclick = function () { changes = {}; draw(); };
      H.$('#psave').onclick = function () {
        var list = Object.keys(changes).map(function (k) { return changes[k]; });
        var revokes = list.filter(function (c) { return !c.role; }).length;
        H.confirmDialog({ title: 'Save ' + list.length + ' role change(s)?', body: (revokes ? revokes + ' person(s) will lose their staff role. ' : '') + 'Changing or removing a TA or Instructor role also ends their current intern or course assignments. Every change is recorded in the audit log.', confirm: 'Save role changes', danger: !!revokes })
          .then(function (r) { if (r.ok) H.put('/api/staff-roles', { changes: list }).then(function () { changes = {}; H.toast('Roles saved.'); location.reload(); }, function (err) { H.toast(err.message, 'err'); }); });
      };
      H.$('#si').onsubmit = function (e) {
        e.preventDefault();
        H.post('/api/staff-invitations', { email: H.$('#si-email').value, role: H.$('#si-role').value, programmeIds: H.$$('[name=si-prog]').filter(function (b) { return b.checked; }).map(function (b) { return b.value; }) })
          .then(function () { H.msg(H.$('#si-msg'), 'Staff invitation created in the simulated outbox. Use Copy Link under Admissions → Invitations to share it.'); e.target.reset(); }, function (err) { H.msg(H.$('#si-msg'), err.message, 'err'); });
      };
    });
  }, { auth: ['admin', 'manager', 'coordinator'] });
})();
