/* Programme landing page: /programmes/<slug>. Content comes from the programme record (editable by Power Users). */
(function () {
  var H = window.Hub, esc = H.esc;
  H.boot(function () {
    var slug = (location.pathname.match(/^\/programmes\/([a-z0-9-]+)/) || [])[1] || H.param('p');
    return H.get('/api/public/programmes/' + encodeURIComponent(slug || '')).then(function (p) {
      document.title = p.name + ' · MRP Internship Hub';
      var cohorts = p.cohorts.filter(function (c) { return c.status !== 'archived'; });
      var html = '<p class="crumb"><a href="/#programmes">&larr; All programmes</a></p><h1 class="page-title">' + esc(p.name) + '</h1>' +
        (p.sample ? '<p class="note"><span class="sample-tag">Sample content</span> The description, curriculum and schedule on this page are placeholders for the demonstration. MRP will supply the official programme details.</p>' : '') +
        '<p class="lead" style="font-size:1.15em">' + esc(p.tagline) + '</p><p>' + esc(p.description) + '</p>' +
        '<dl class="kv card"><dt>Duration</dt><dd>' + esc(p.duration || 'To be confirmed') + '</dd><dt>Courses</dt><dd>' + esc(p.courses.map(function (c) { return c.name; }).join(', ') || 'To be confirmed') + '</dd>' +
        (p.certifications.length ? '<dt>Certifications</dt><dd>' + esc(p.certifications.join(', ')) + '</dd>' : '') + '</dl>' +
        (p.objectives.length ? '<h2>Objectives</h2><ul class="objectives">' + p.objectives.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul>' : '') +
        '<h2>Curriculum overview</h2>' + (p.curriculum && p.curriculum.weeks.length ? '<p class="muted">Current version: ' + esc(p.curriculum.label) + (p.curriculum.sample ? ' (sample)' : '') + '. Each cohort keeps the version it started with.</p>' +
          H.table([{ label: 'Week', key: 'week', num: true }, { label: 'Topic', render: function (w) { return '<strong>' + esc(w.title) + '</strong><div class="muted">' + esc(w.summary) + '</div>'; } }], p.curriculum.weeks) : '<p class="muted">The curriculum will be published here.</p>') +
        '<div id="explainers"></div>' +
        '<h2>Cohorts</h2>' + H.table([{ label: 'Cohort', key: 'name' }, { label: 'Status', render: function (c) { return H.status(c.status); } },
          { label: 'Dates', render: function (c) { return c.startDate ? H.fmtDate(c.startDate) + ' – ' + H.fmtDate(c.endDate) : 'To be confirmed'; } }], cohorts, { empty: 'No cohorts announced yet.' }) +
        '<h2>Admission</h2><p>' + esc(p.admissionInfo) + '</p>' +
        (p.resources.length ? '<h2>Resources</h2><div class="grid">' + p.resources.map(function (r) { return '<div class="card"><h3>' + esc(r.title) + '</h3><p>' + esc(r.text) + '</p><ul>' + r.links.map(function (l) { return '<li>' + H.linkHtml(l.label, l.url) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div>' : '');
      H.$('#programme').innerHTML = html;
      var EX = window.HubExplainers;
      if (EX && slug === 'bookkeeping-accounting') {
        var keys = Object.keys(EX.list), box = H.$('#explainers');
        box.innerHTML = '<h2>Quick explainers</h2><p>Short animated clips that explain a key idea in about 30 seconds. Each one is also on its week\'s module page.</p><div class="explainer-tabs" id="explainer-tabs">' +
          keys.map(function (k, i) { return '<button type="button" data-k="' + k + '"' + (i === 0 ? ' class="on"' : '') + '>Week ' + EX.list[k].week + ': ' + esc(EX.list[k].title) + '</button>'; }).join('') + '</div><div class="explainer-wrap" id="home-explainer"></div>';
        H.$('#explainer-tabs').onclick = function (e) {
          var k = e.target.getAttribute && e.target.getAttribute('data-k'); if (!k) return;
          H.$$('#explainer-tabs button').forEach(function (b) { b.classList.toggle('on', b === e.target); });
          EX.mount(H.$('#home-explainer'), k).play();
        };
        EX.mount(H.$('#home-explainer'), keys[0]);
      }
    }, function (e) {
      H.$('#programme').innerHTML = '<h1 class="page-title">Programme not found</h1><p>' + esc(e.message) + ' <a href="/#programmes">See all programmes</a>.</p>';
    });
  });
})();
