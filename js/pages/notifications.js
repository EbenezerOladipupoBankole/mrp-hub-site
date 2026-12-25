/* In-app notifications. */
(function () {
  var H = window.Hub, esc = H.esc;
  function draw() {
    return H.get('/api/notifications').then(function (list) {
      H.$('#mark-all').disabled = !H.state.session.unread && !list.some(function (n) { return !n.readAt; });
      H.$('#list').innerHTML = list.length ? '<ul class="announcements">' + list.map(function (n) {
        return '<li class="note"' + (n.readAt ? ' style="opacity:.75"' : '') + '><time datetime="' + esc(n.createdAt) + '">' + H.fmtDateTime(n.createdAt) + (n.readAt ? '' : ' · <strong>New</strong>') + '</time>' +
          esc(n.text) + (n.link && n.link.charAt(0) === '/' ? ' <a href="' + esc(n.link) + '">Open</a>' : '') + '</li>';
      }).join('') + '</ul>' : '<p class="empty">No notifications yet.</p>';
    });
  }
  H.boot(function () {
    H.$('#mark-all').onclick = function () { H.post('/api/notifications/read').then(function () { H.state.session.unread = 0; H.renderChrome(); return draw(); }); };
    return draw();
  }, { auth: true });
})();
