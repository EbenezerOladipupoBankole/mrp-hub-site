/* Admin: organisation policy settings that are still open MRP decisions. */
(function () {
  var H = window.Hub, esc = H.esc;
  H.boot(function () {
    return H.get('/api/settings').then(function (s) {
      var p = s.policy || {};
      H.$('#settings').innerHTML = '<p class="note">These are prototype defaults from the product brief, pending MRP confirmation. Changes are audited.</p><form id="sf" class="card" novalidate>' +
        '<div class="field"><label for="s-exp">Invitation links expire after (days)</label><input id="s-exp" type="number" min="1" max="60" value="' + esc(s.inviteExpiryDays) + '"></div>' +
        '<div class="field"><label for="s-att">Flag interns for follow-up below this attendance (%)</label><input id="s-att" type="number" min="0" max="100" value="' + esc(s.attendanceFollowUpBelow) + '"></div>' +
        '<div class="field"><label for="s-mscope">Manager scope</label><select id="s-mscope">' + H.options([{ id: 'organisation', name: 'Whole organisation' }, { id: 'programmes', name: 'Assigned programmes only' }], p.managerScope) + '</select></div>' +
        '<fieldset><legend>Staffing and review policy</legend><div class="checks">' +
        '<label><input type="checkbox" id="s-mstaff"' + (p.managerCanStaff ? ' checked' : '') + '> Managers can assign Instructors and TAs</label>' +
        '<label><input type="checkbox" id="s-cstaff"' + (p.coordinatorCanStaff ? ' checked' : '') + '> Coordinators can assign Instructors and TAs in their programmes</label>' +
        '<label><input type="checkbox" id="s-prev"' + (p.powerUsersCanReview ? ' checked' : '') + '> Power Users can record Instructor decisions on submissions</label></div></fieldset>' +
        '<dl class="kv"><dt>Email</dt><dd>' + esc(s.emailMode) + ' (no provider or sender approved yet)</dd><dt>LMS integration</dt><dd>' + esc(s.lmsIntegration) + ' (optional, pending MRP approval)</dd></dl>' +
        '<div id="s-msg"></div><p class="row"><button type="submit">Save settings</button></p></form>';
      H.$('#sf').onsubmit = function (e) {
        e.preventDefault();
        H.put('/api/settings', { inviteExpiryDays: +H.$('#s-exp').value, attendanceFollowUpBelow: +H.$('#s-att').value,
          policy: { managerScope: H.$('#s-mscope').value, managerCanStaff: H.$('#s-mstaff').checked, coordinatorCanStaff: H.$('#s-cstaff').checked, powerUsersCanReview: H.$('#s-prev').checked } })
          .then(function () { H.msg(H.$('#s-msg'), 'Settings saved.'); }, function (err) { H.msg(H.$('#s-msg'), err.message, 'err'); });
      };
    });
  }, { auth: ['admin'] });
})();
