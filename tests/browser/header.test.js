'use strict';
/*
 * Site header, in light and dark mode, either side of the 900px breakpoint:
 * the account menu opens fully and is clickable, text is readable, the links
 * fit on one row, and the unread count is in the menu, not beside the name.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, watch, signInAs, settle, startServer } = require('./helpers');

const ROLES = ['usr_admin', 'usr_manager', 'usr_coord', 'usr_inst_acc', 'usr_ta1', 'usr_intern', 'usr_applicant'];

function contrast(a, b) {
  const lum = (rgb) => { const c = rgb.match(/[\d.]+/g).slice(0, 3).map((v) => { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const color = (page, sel, prop) => page.$eval(sel, (e, p) => getComputedStyle(e)[p], prop);
const unread = (page) => page.evaluate(() => fetch('/api/session').then((r) => r.json()).then((s) => s.unread));

async function checkCount(page, count) {
  assert.equal(await page.locator('.menu-btn .count').count(), 0, 'no counter beside the name');
  const badge = page.locator('#menu-more a[href="/notifications.html"] .count');
  assert.equal(await badge.count(), count ? 1 : 0, 'badge only when there are unread notifications');
  if (count) assert.equal(await badge.textContent(), String(count));
}

describe('site header', () => {
  let srv, browser;
  before(async () => { srv = await startServer(); browser = await launch(); });
  after(async () => { await browser.close(); await srv.close(); });

  for (const scheme of ['light', 'dark']) for (const width of [320, 900, 901, 1280]) {
    it('account menu works for every role at ' + width + 'px in ' + scheme + ' mode', async () => {
      const ctx = await browser.newContext({ colorScheme: scheme, viewport: { width, height: 900 } });
      const page = await ctx.newPage();
      const problems = watch(page, srv.base);
      await signInAs(page, srv.base, ROLES[0]);
      for (const role of ROLES) {
        await page.goto(srv.base + '/dashboard.html'); await settle(page);
        if (role !== ROLES[0]) {
          await Promise.all([page.waitForNavigation(), page.selectOption('#role-switch', role)]);
          await settle(page);
        }
        assert.equal(await page.inputValue('#role-switch'), role);
        await checkCount(page, await unread(page));
        const opener = '.menu-btn';
        assert.match(await page.textContent('.avatar'), /^[A-Z]{2}$/, 'initials in the profile icon');
        const bg = await color(page, '.site-header', 'backgroundColor');
        assert.ok(contrast(await color(page, opener, 'color'), bg) >= 4.5, role + ' ' + opener + ' is readable');
        assert.ok(contrast(await color(page, '.avatar', 'color'), await color(page, '.avatar', 'backgroundColor')) >= 4.5, role + ' profile icon is readable');
        if (width <= 900) assert.ok(contrast(await color(page, '.nav-toggle', 'color'), bg) >= 4.5, role + ' Menu button is readable');
        if (width > 900) assert.ok(await page.$eval('.site-header', (e) => e.offsetHeight) < 80, role + ' header fits on one row');
        await page.click(opener);
        const items = page.locator('#menu-more a');
        const n = await items.count();
        assert.ok(n >= 3, role + ' has menu items');
        // A trial click fails if the item is hidden, clipped or covered.
        for (let i = 0; i < n; i++) await items.nth(i).click({ trial: true, timeout: 3000 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), role + ' no horizontal overflow');
      }
      await page.click('#menu-more a[href="/account.html"]');
      await page.waitForURL(/account/); await settle(page);
      assert.deepEqual(problems, []);
      await ctx.close();
    });
  }

  it('marking all as read clears the count and disables the button', async () => {
    const ctx = await browser.newContext({ colorScheme: 'dark', viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await signInAs(page, srv.base, 'usr_intern');
    await page.goto(srv.base + '/dashboard.html'); await settle(page);
    const count = await unread(page);
    assert.ok(count > 0);
    await checkCount(page, count);
    await page.focus('.menu-btn');
    await page.keyboard.press('Enter');
    await page.click('#menu-more a[href="/notifications.html"]');
    await page.waitForURL(/notifications/); await settle(page);
    assert.equal(await page.isEnabled('#mark-all'), true);
    await page.click('#mark-all');
    await page.waitForSelector('#mark-all:disabled');
    await checkCount(page, 0);
    await page.reload(); await settle(page);
    await checkCount(page, 0);
    assert.equal(await page.isDisabled('#mark-all'), true);
    await ctx.close();
  });
});
