'use strict';
/* Test helpers: a fresh server on a random port with its own temporary data folder. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../../server/app');
const configLoader = require('../../server/config');

async function startServer(opts = {}) {
  const dataDir = opts.dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'mrp-hub-test-'));
  const cfg = configLoader.load({ HUB_DATA_DIR: dataDir, HUB_DEMO_MODE: opts.demoMode === false ? '0' : '1', HUB_QUIET: '1', PORT: '0' });
  const app = createApp(cfg);
  const port = await app.listen(0);
  return {
    app, dataDir, base: 'http://127.0.0.1:' + port, store: app.store,
    async close(keep) { await app.close(); if (!keep) fs.rmSync(dataDir, { recursive: true, force: true }); }
  };
}

/* A client with its own cookie jar (one browser). */
function client(base) {
  let cookie = '';
  async function call(method, p, body, headers) {
    const h = Object.assign({ 'X-Hub-Request': '1' }, headers || {});
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (cookie) h.Cookie = cookie;
    const r = await fetch(base + p, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const sc = r.headers.get('set-cookie');
    if (sc) { const v = sc.split(';')[0]; cookie = /=$/.test(v) ? '' : v; }
    const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    return { status: r.status, data, headers: r.headers };
  }
  return {
    get: (p, h) => call('GET', p, undefined, h), post: (p, b, h) => call('POST', p, b === undefined ? {} : b, h), put: (p, b) => call('PUT', p, b), del: (p) => call('DELETE', p),
    raw: call, get cookie() { return cookie; },
    async login(email, password) { const r = await call('POST', '/api/auth/login', { email, password: password || 'demo1234' }); if (r.status !== 200) throw new Error('login failed ' + email + ' ' + JSON.stringify(r.data)); return r.data; }
  };
}
async function as(base, email) { const c = client(base); await c.login(email); return c; }

const EMAILS = {
  admin: 'admin@example.test', manager: 'manager@example.test', coordinator: 'coordinator@example.test', coordinator2: 'coordinator.health@example.test',
  instructorAcc: 'instructor.accounting@example.test', instructorQbo: 'instructor.quickbooks@example.test', ta: 'ta@example.test', ta2: 'ta2@example.test', ta3: 'ta3@example.test',
  intern: 'intern@example.test', applicant: 'applicant@example.test'
};

module.exports = { startServer, client, as, EMAILS };
