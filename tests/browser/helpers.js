'use strict';
/*
 * Browser test helpers (playwright-core driving the installed Google Chrome,
 * or Microsoft Edge as a fallback). Set HUB_BROWSER=msedge to force Edge.
 */
const { chromium } = require('playwright-core');
const { startServer } = require('../api/helpers');

async function launch() {
  const channels = process.env.HUB_BROWSER ? [process.env.HUB_BROWSER] : ['chrome', 'msedge'];
  let last;
  for (const channel of channels) {
    try { return await chromium.launch({ channel }); } catch (e) { last = e; }
  }
  throw new Error('Could not start Chrome or Edge for browser tests: ' + (last && last.message));
}

/* Collects console errors, page errors and failed API calls for one page. */
function watch(page, base) {
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('response', (r) => {
    const u = r.url();
    if (u.startsWith(base + '/api/') && r.status() >= 400 && !(r.status() === 404 && /\/api\/demo\//.test(u))) problems.push(r.status() + ' ' + r.request().method() + ' ' + u.slice(base.length));
  });
  return problems;
}

async function signInAs(page, base, userId) {
  await page.goto(base + '/login.html');
  const r = await page.evaluate((id) => fetch('/api/demo/switch', { method: 'POST', headers: { 'X-Hub-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: id }) }).then((x) => x.status), userId);
  if (r !== 200) throw new Error('switch failed ' + userId);
}

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 8000 }).catch(() => {});
}

/* Layout and accessibility checks for the current page. */
function audit(page) {
  return page.evaluate(() => {
    const visible = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const unnamed = Array.from(document.querySelectorAll('input:not([type=hidden]),select,textarea,button')).filter(visible).filter((e) => {
      if (e.tagName === 'BUTTON') return !(e.textContent.trim() || e.getAttribute('aria-label') || e.title);
      return !((e.labels && e.labels.length) || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title);
    }).map((e) => e.outerHTML.slice(0, 120));
    const noAlt = Array.from(document.images).filter((i) => !i.hasAttribute('alt')).map((i) => i.src);
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      stillLoading: !!document.querySelector('#loading'),
      errors: Array.from(document.querySelectorAll('.msg.err')).map((e) => e.textContent.trim()).filter(Boolean),
      unnamed, noAlt, h1: document.querySelectorAll('h1').length, lang: document.documentElement.lang, main: !!document.querySelector('main')
    };
  });
}

module.exports = { launch, watch, signInAs, settle, audit, startServer };
