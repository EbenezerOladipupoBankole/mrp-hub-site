/* Shared resources plus the resources of the programmes the person belongs to. */
(function () {
  var H = window.Hub, esc = H.esc;
  function cards(list) {
    return '<div class="grid">' + list.map(function (r) {
      return '<div class="card"><h3>' + esc(r.title) + '</h3>' + (r.text ? '<p>' + esc(r.text) + '</p>' : '') + ((r.links || []).length ? '<ul>' + r.links.map(function (l) { return '<li>' + H.linkHtml(l.label, l.url) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    }).join('') + '</div>';
  }
  H.boot(function (s) {
    return Promise.all([H.get('/api/content'), s.role === 'intern' ? H.get('/api/me/enrolments') : Promise.resolve([])]).then(function (r) {
      var html = '<h2>For everyone</h2>' + cards(r[0].resources || []);
      var seen = {};
      r[1].forEach(function (e) {
        if (seen[e.programme.id] || !(e.programme.resources || []).length) return; seen[e.programme.id] = 1;
        html += '<h2>' + esc(e.programme.name) + '</h2>' + cards(e.programme.resources);
      });
      H.$('#resources').innerHTML = html;
    });
  }, { auth: true });
})();
