/* Admin/Manager: shared site content (announcements, resources, contacts, typing test link). Staged Save/Cancel. */
(function () {
  var H = window.Hub, esc = H.esc;
  function rows(el, list, fields, addLabel) {
    el.innerHTML = '<div class="wrap"><table><thead><tr>' + fields.map(function (f) { return '<th>' + f.label + '</th>'; }).join('') + '<th></th></tr></thead><tbody></tbody></table></div><p><button type="button" class="secondary add">' + addLabel + '</button></p>';
    var tb = H.$('tbody', el);
    function add(r) {
      r = r || {}; var tr = document.createElement('tr');
      tr.innerHTML = fields.map(function (f) {
        var v = f.to ? f.to(r[f.key]) : r[f.key];
        return '<td>' + (f.type === 'textarea' ? '<textarea aria-label="' + esc(f.label) + '" rows="3">' + esc(v) + '</textarea>' : f.type === 'check' ? '<input type="checkbox" aria-label="' + esc(f.label) + '"' + (v !== false ? ' checked' : '') + '>' : '<input aria-label="' + esc(f.label) + '" type="' + (f.type || 'text') + '" value="' + esc(v) + '" style="width:100%">') + '</td>';
      }).join('') + '<td><button type="button" class="danger" aria-label="Remove">&times;</button></td>';
      H.$('.danger', tr).onclick = function () { tr.remove(); el.dispatchEvent(new Event('change', { bubbles: true })); };
      tb.appendChild(tr);
    }
    list.forEach(add); H.$('.add', el).onclick = function () { add(); el.dispatchEvent(new Event('change', { bubbles: true })); };
    return function read() {
      return H.$$('tr', tb).map(function (tr) { var o = {}; fields.forEach(function (f, i) { var inp = tr.children[i].firstElementChild; var v = f.type === 'check' ? inp.checked : inp.value; o[f.key] = f.from ? f.from(v) : v; }); return o; });
    };
  }
  var linksTo = function (l) { return (l || []).map(function (x) { return x.label + (x.url ? ' | ' + x.url : ''); }).join('\n'); };
  var linksFrom = function (t) { return String(t).split('\n').map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) { var p = x.split('|'); return { label: p[0].trim(), url: (p.slice(1).join('|') || '').trim() }; }); };
  H.boot(function () {
    var dirty = false;
    H.guardUnsaved(function () { return dirty; });
    function render() {
      return H.get('/api/content').then(function (c) {
        H.$('#content').innerHTML = '<p class="muted">Shared content for everyone. Programme-specific pages, resources and curricula are edited under Programmes and cohorts.</p><form id="cf" novalidate>' +
          '<h2>Announcements</h2><div id="c-ann"></div><h2>Resources</h2><div id="c-res"></div><h2>Support contacts</h2><div id="c-con"></div>' +
          '<h2>Typing test</h2><div class="field"><label for="c-typing">Typing test website</label><input id="c-typing" type="url" value="' + esc(c.typingTestUrl || '') + '"></div>' +
          '<div class="notice-bar" id="cbar" hidden><span>Unsaved changes</span><span class="row"><button type="button" id="csave">Save changes</button> <button type="button" class="secondary" id="ccancel">Cancel</button></span></div></form>';
        var ann = rows(H.$('#c-ann'), c.announcements || [], [{ key: 'date', label: 'Date', type: 'date' }, { key: 'text', label: 'Announcement', type: 'textarea' }, { key: 'public', label: 'Show on public home page', type: 'check' }], 'Add announcement');
        var res = rows(H.$('#c-res'), c.resources || [], [{ key: 'title', label: 'Title' }, { key: 'text', label: 'Description', type: 'textarea' }, { key: 'links', label: 'Links (Label | https://...)', type: 'textarea', to: linksTo, from: linksFrom }], 'Add resource');
        var con = rows(H.$('#c-con'), c.contacts || [], [{ key: 'need', label: 'Help with' }, { key: 'contact', label: 'Contact' }, { key: 'email', label: 'Email', type: 'email' }], 'Add contact');
        var f = H.$('#cf'), bar = H.$('#cbar');
        var mark = function () { dirty = true; bar.hidden = false; };
        f.addEventListener('input', mark); f.addEventListener('change', mark); f.onsubmit = function (e) { e.preventDefault(); };
        H.$('#ccancel').onclick = function () { dirty = false; render(); };
        H.$('#csave').onclick = function () {
          H.put('/api/content', { announcements: ann().filter(function (a) { return a.text.trim(); }), resources: res().filter(function (r) { return r.title.trim(); }), contacts: con().filter(function (x) { return x.need || x.contact; }), typingTestUrl: H.$('#c-typing').value })
            .then(function () { dirty = false; bar.hidden = true; H.toast('Content saved.'); }, function (err) { H.toast(err.message, 'err'); });
        };
      });
    }
    return render();
  }, { auth: ['admin', 'manager'] });
})();
