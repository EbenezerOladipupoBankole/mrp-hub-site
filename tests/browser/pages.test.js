'use strict';
/*
 * Every page, as every role, at the brief's viewport widths: no console or
 * page errors, no failed API calls, no page-wide horizontal overflow, no
 * stuck loading states, labelled controls, images with alt text.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, watch, signInAs, settle, audit, startServer } = require('./helpers');

const ALL = ['/', '/programmes/finance', '/programmes/commercial-real-estate', '/programmes/entrepreneurship', '/programmes/travel-tourism', '/programmes/bookkeeping-accounting', '/programmes/medical-billing-coding', '/about.html', '/login.html', '/support.html',
  '/dashboard.html', '/account.html', '/notifications.html', '/learning.html', '/module.html?week=2', '/assignments.html', '/schedule.html', '/progress.html', '/resources.html',
  '/ta.html', '/instructor.html', '/reviews.html', '/attendance.html', '/admissions.html#invite', '/admissions.html#invitations', '/admissions.html#queue', '/admissions.html#decided',
  '/admissions.html#outbox', '/manage.html', '/manage.html?programme=prg_bookkeeping_accounting&cohort=coh_bk14#c-staff', '/approvals.html', '/people.html', '/reports.html', '/operations.html', '/audit.html', '/content.html', '/settings.html',
  '/invite.html?token=not-a-real-token-value-000000000000'];
const ROLES = { anon: null, admin: 'usr_admin', manager: 'usr_manager', coordinator: 'usr_coord', instructor: 'usr_inst_acc', ta: 'usr_ta1', intern: 'usr_intern', applicant: 'usr_applicant' };
const MAIN = {
  anon: ['/', '/programmes/finance', '/login.html'],
  admin: ['/dashboard.html', '/admissions.html#queue', '/manage.html?programme=prg_bookkeeping_accounting&cohort=coh_bk14#c-staff', '/reports.html', '/people.html', '/approvals.html', '/operations.html', '/assignments.html'],
  coordinator: ['/admissions.html#invite', '/admissions.html#invitations', '/manage.html'],
  instructor: ['/', '/assignments.html', '/learning.html', '/instructor.html', '/reviews.html', '/attendance.html'],
  ta: ['/ta.html', '/reviews.html?submission=none', '/attendance.html'],
  intern: ['/', '/dashboard.html', '/assignments.html', '/module.html?week=1', '/learning.html', '/progress.html', '/schedule.html'],
  applicant: ['/dashboard.html']
};

describe('pages render cleanly for every role and width', () => {
  let srv, browser;
  before(async () => { srv = await startServer(); browser = await launch(); });
  after(async () => { await browser.close(); await srv.close(); });

  async function check(roleKey, width, pages) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    const problems = watch(page, srv.base);
    if (ROLES[roleKey]) await signInAs(page, srv.base, ROLES[roleKey]);
    const failures = [];
    for (const p of pages) {
      problems.length = 0;
      await page.goto(srv.base + p);
      await settle(page);
      const a = await audit(page);
      // The reviews page opened with a bad submission id reports a 404 by design.
      const probs = problems.filter((x) => !(p.includes('submission=none') && /404 GET \/api\/submissions\/none/.test(x)) && !(p.startsWith('/invite.html') && /404 GET \/api\/invitations\/lookup/.test(x)));
      const pageErrors = a.errors.filter((e) => !(p.startsWith('/invite.html')));
      const issues = [].concat(probs, pageErrors.map((e) => 'error message: ' + e), a.unnamed.map((u) => 'unlabelled control: ' + u), a.noAlt.map((s) => 'image without alt: ' + s));
      if (a.overflow > 1) issues.push('horizontal overflow ' + a.overflow + 'px');
      if (a.stillLoading) issues.push('still loading');
      if (!a.main) issues.push('no <main>');
      if (a.lang !== 'en') issues.push('missing lang');
      if (issues.length) failures.push('[' + roleKey + ' @' + width + 'px] ' + p + ': ' + issues.join(' | '));
    }
    await ctx.close();
    return failures;
  }

  for (const width of [375, 1280]) {
    for (const r of Object.keys(ROLES)) {
      it('all pages at ' + width + 'px as ' + r, async () => { assert.deepEqual(await check(r, width, ALL), []); });
    }
  }
  for (const width of [320, 430, 768, 1024]) {
    it('main workflow pages at ' + width + 'px', async () => {
      const failures = [];
      for (const r of Object.keys(MAIN)) failures.push(...await check(r, width, MAIN[r]));
      assert.deepEqual(failures, []);
    });
  }

  it('palette keeps readable contrast in light and dark themes', async () => {
    function lum(rgb) { const c = rgb.match(/\d+/g).slice(0, 3).map((v) => { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
    function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ colorScheme: scheme, viewport: { width: 1024, height: 800 } });
      const page = await ctx.newPage();
      await page.goto(srv.base + '/login.html'); await settle(page);
      const c = await page.evaluate(() => {
        const g = (el, p) => getComputedStyle(el)[p];
        const btn = document.querySelector('#signin-form button[type=submit]'), muted = document.querySelector('.muted'), body = document.body, nav = document.querySelector('.site-header nav a');
        return { text: g(body, 'color'), bg: g(body, 'backgroundColor'), muted: g(muted, 'color'), btnText: g(btn, 'color'), btnBg: g(btn, 'backgroundColor'), navText: g(nav, 'color'), navBg: g(document.querySelector('.site-header'), 'backgroundColor') };
      });
      assert.ok(ratio(c.text, c.bg) >= 7, scheme + ' body text ' + ratio(c.text, c.bg));
      assert.ok(ratio(c.muted, c.bg) >= 4.5, scheme + ' muted text ' + ratio(c.muted, c.bg));
      assert.ok(ratio(c.btnText, c.btnBg) >= 4.5, scheme + ' button ' + ratio(c.btnText, c.btnBg));
      assert.ok(ratio(c.navText, c.navBg) >= 4.5, scheme + ' navigation ' + ratio(c.navText, c.navBg));
      await ctx.close();
    }
  });
});
