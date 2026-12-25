'use strict';
/* Builds the HTTP server: sessions, request protection, API routes, static site. */
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { createStore, now } = require('./store');
const { keyring, sha256 } = require('./crypto');
const H = require('./http');
const P = require('./policy');
const configLoader = require('./config');
const seed = require('./seed');

const ROOT = path.resolve(__dirname, '..');

function createApp(cfg) {
  cfg = cfg || configLoader.load();
  const store = createStore(cfg.dataDir);
  const keys = keyring(cfg.dataDir);
  if (!store.load()) seed.run(store, { demoMode: cfg.demoMode, keys });
  store.db.settings = Object.assign({}, configLoader.DEFAULT_SETTINGS, store.db.settings || {});
  const filesDir = path.join(cfg.dataDir, 'files');
  fs.mkdirSync(filesDir, { recursive: true });

  const r = H.router();
  const deps = { store, cfg, keys, filesDir, seed };
  ['auth', 'catalogue', 'admissions', 'work', 'ops'].forEach((m) => require('./routes/' + m)(r, deps));

  function sessionUser(req) {
    const sid = H.parseCookies(req).hub_sid; if (!sid) return null;
    const s = store.find('sessions', (x) => x.id === sha256(sid));
    if (!s || Date.parse(s.expiresAt) < Date.now()) return null;
    const u = store.byId('users', s.userId);
    return P.accountUsable(cfg, u) ? u : null;
  }

  async function handle(req, res) {
    H.securityHeaders(res);
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
      if (url.pathname === '/staff.html' || url.pathname === '/operations-dashboard.html') { res.writeHead(302, { Location: url.pathname === '/staff.html' ? '/dashboard.html' : '/operations.html' }); return res.end(); }
      if (H.serveStatic(ROOT, url.pathname, res)) return;
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><title>Not found</title><p>Page not found. <a href="/">Go to the MRP Internship Hub home page</a>.</p>');
    }
    try {
      const route = r.match(req.method, url.pathname);
      if (!route) throw new P.HttpError(404, 'Unknown API route.');
      if (req.method !== 'GET') {
        // Cross-site request protection: a custom header (forces a CORS preflight,
        // which this server never approves) and a same-origin check.
        if (req.headers['x-hub-request'] !== '1') throw new P.HttpError(403, 'Missing request header.');
        const origin = req.headers.origin;
        if (origin && origin !== 'http://' + req.headers.host && origin !== 'https://' + req.headers.host) throw new P.HttpError(403, 'Cross-site request refused.');
      }
      const body = req.method === 'GET' ? {} : await H.readBody(req, url.pathname === '/api/files' ? cfg.maxUploadBytes * 1.4 + 4096 : 256 * 1024);
      const user = sessionUser(req);
      const ctx = P.context(store, user);
      const query = Object.fromEntries(url.searchParams.entries());
      const out = await route.handler({ ctx, body, params: route.params, query, req, res, deps });
      if (res.headersSent) return;
      H.send(res, 200, out === undefined ? { ok: true } : out);
    } catch (e) {
      if (res.headersSent) return;
      if (e instanceof P.HttpError) return H.send(res, e.status, Object.assign({ error: e.message }, e.extra || {}));
      if (!cfg.quiet) console.error('[api]', req.method, url.pathname, e);
      H.send(res, 500, { error: 'Something went wrong on the server.' });
    }
  }

  const server = http.createServer((req, res) => { handle(req, res); });
  // Expired sessions are cleaned up hourly.
  const timer = setInterval(() => {
    const before = store.db.sessions.length;
    store.remove('sessions', (s) => Date.parse(s.expiresAt) < Date.now());
    if (store.db.sessions.length !== before) store.save();
  }, 3600e3);
  timer.unref();

  return {
    server, store, cfg,
    listen(port) { return new Promise((res) => server.listen(port === undefined ? cfg.port : port, '127.0.0.1', () => res(server.address().port))); },
    close() { clearInterval(timer); return new Promise((res) => server.close(() => res())); }
  };
}

module.exports = { createApp, now };
