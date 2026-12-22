/* Who to contact. */
(function () {
  var H = window.Hub, esc = H.esc;
  H.boot(function () {
    return H.get('/api/content').then(function (c) {
      H.$('#support').innerHTML = '<p>Not sure who to ask? Use the table below. For anything urgent, contact your Teaching Assistant first.</p>' +
        H.table([{ label: 'You need help with', key: 'need' }, { label: 'Contact', key: 'contact' },
          { label: 'Email', render: function (x) { return x.email ? '<a href="mailto:' + esc(x.email) + '">' + esc(x.email) + '</a>' : ''; } }], c.contacts || []) +
        '<h2>About the Hub</h2><p>The MRP Internship Hub is invitation-only. Admission, cohorts, assignments and feedback are managed here. MRP\'s public website and Fellows learning platform are separate, self-directed resources.</p>';
    });
  });
})();
