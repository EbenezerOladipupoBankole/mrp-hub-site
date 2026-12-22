/* Shared home page: programmes, how admission works, clips, announcements. */
(function () {
  var H = window.Hub, esc = H.esc;
  function clips(list) {
    var box = H.$('#clips');
    if (!list.length) { H.$('#clips-section').hidden = true; return; }
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.innerHTML = list.map(function (c, i) {
      return '<figure class="clip-card"><video muted loop playsinline preload="none" poster="' + esc(H.safeUrl(c.poster)) + '" src="' + esc(H.safeUrl(c.src)) + '" aria-label="' + esc(c.alt || c.label) + '"></video>' +
        '<button type="button" class="clip-toggle" data-i="' + i + '" aria-label="Play or pause the ' + esc(c.label) + ' video">' + (reduce ? '&#9654;' : '&#10074;&#10074;') + '</button>' +
        '<figcaption><b>' + esc(c.label) + '</b>' + esc(c.text) + '</figcaption></figure>';
    }).join('');
    var vids = H.$$('video', box), userPaused = vids.map(function () { return reduce; });
    function setBtn(i) { H.$$('.clip-toggle', box)[i].innerHTML = vids[i].paused ? '&#9654;' : '&#10074;&#10074;'; }
    vids.forEach(function (v, i) { v.addEventListener('play', function () { setBtn(i); }); v.addEventListener('pause', function () { setBtn(i); }); });
    box.onclick = function (e) {
      var b = e.target.closest && e.target.closest('.clip-toggle'); if (!b) return;
      var i = +b.getAttribute('data-i'), v = vids[i];
      if (v.paused) { userPaused[i] = false; v.play().catch(function () {}); } else { userPaused[i] = true; v.pause(); }
    };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { var i = vids.indexOf(en.target); if (en.isIntersecting && !userPaused[i]) en.target.play().catch(function () {}); else en.target.pause(); });
      }, { threshold: 0.4 });
      vids.forEach(function (v) { io.observe(v); });
    }
  }
  H.boot(function (s) {
    if (s.user) H.$('#hero-cta').innerHTML = '<a class="btn gold" href="/dashboard.html">Go to your dashboard</a> <a class="btn ghost" href="#programmes">Programmes</a>';
    return H.get('/api/public/home').then(function (d) {
      H.$('#programme-list').innerHTML = d.programmes.map(function (p) {
        var active = p.cohorts.filter(function (c) { return c.status === 'active'; }), planning = p.cohorts.filter(function (c) { return c.status === 'planning'; });
        return '<a class="card programme-card" href="/programmes/' + esc(p.slug) + '"><h3>' + esc(p.name) + '</h3>' +
          (p.sample ? '<div><span class="sample-tag">Sample content</span></div>' : '') +
          '<p class="muted" style="margin:0">' + esc(p.tagline) + '</p><p style="margin:0" class="muted">' + esc(p.duration) + '</p>' +
          '<div class="row">' + (active.length ? H.pill(active.length + ' active cohort' + (active.length > 1 ? 's' : ''), 'ok') : '') +
          (planning.length ? H.pill(planning.length + ' in planning', 'info') : '') + '</div></a>';
      }).join('');
      clips(d.homeClips || []);
      H.$('#announcements').innerHTML = d.announcements.length ? d.announcements.map(function (a) {
        return '<li class="note">' + (a.date ? '<time datetime="' + esc(a.date) + '">' + H.fmtDate(a.date) + '</time>' : '') + esc(a.text) + '</li>';
      }).join('') : '<li class="muted">No announcements right now.</li>';
    });
  });
})();
