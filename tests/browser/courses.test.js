'use strict';
/* Home page per role, course filters, course trackers and the operations tracker, through the real UI. */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, watch, signInAs, settle, startServer } = require('./helpers');

describe('learning, assignments and trackers', () => {
  let srv, browser;
  before(async () => { srv = await startServer(); browser = await launch(); });
  after(async () => { await browser.close(); await srv.close(); });
  async function open(userId, path) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage(), problems = watch(page, srv.base);
    if (userId) await signInAs(page, srv.base, userId);
    await page.goto(srv.base + path); await settle(page);
    return { page, done: async () => { assert.deepEqual(problems, []); await ctx.close(); } };
  }
  const STAFF = ['usr_admin', 'usr_manager', 'usr_coord', 'usr_inst_acc', 'usr_inst_qbo', 'usr_inst_soft', 'usr_ta1'];

  it('signing in opens the home page for the role', async () => {
    const { page, done } = await open(null, '/login.html');
    await page.fill('input[name=email]', 'instructor.accounting@example.test'); await page.fill('input[name=password]', 'demo1234');
    await page.click('#signin-form button[type=submit]');
    await page.waitForURL(srv.base + '/'); await settle(page);
    assert.match(await page.textContent('#welcome'), /Welcome back, Samuel/);
    assert.match(await page.textContent('#hero-cta'), /course workspace/);
    await done();
  });

  it('every role has the Learning and Assignments tabs, each with a working course filter', async () => {
    for (const user of STAFF.concat('usr_intern')) {
      const { page, done } = await open(user, '/assignments.html');
      assert.equal(await page.isVisible('#main-nav a[href="/learning.html"]'), true, user);
      assert.equal(await page.isVisible('#main-nav a[href="/assignments.html"]'), true, user);
      const all = await page.locator('#assignments article').count();
      assert.ok(all > 0, user + ' sees assignments');
      const names = (await page.locator('#course-pick option').allTextContents()).slice(1);
      assert.equal(names.length, 3, user + ' can choose each course of the programme');
      let sum = 0;
      for (const n of names) {
        await page.selectOption('#course-pick', n);
        await page.waitForFunction((c) => Array.from(document.querySelectorAll('#assignments article .muted:first-child')).every((e) => !/^Week/.test(e.textContent) || e.textContent.includes(c)), n);
        sum += await page.locator('#assignments article').count();
      }
      assert.equal(sum, all, user + ' course filters add up to all assignments');
      await page.goto(srv.base + '/learning.html'); await settle(page);
      await page.selectOption('#course-pick', names[1]);
      assert.equal(await page.locator('.module-card:not(.hidden)').count() > 0, true, user);
      const visible = await page.locator('.module-card:not(.hidden) li:not(.hidden) strong').allTextContents();
      assert.equal(new Set(visible).size, 1, user + ' sees one course only: ' + Array.from(new Set(visible)));
      await done();
    }
  });

  it('only the QuickBooks Instructor sees certifications and only Soft Skills sees typing', async () => {
    for (const user of STAFF) {
      const { page, done } = await open(user, '/assignments.html');
      assert.equal(await page.locator('#cert-tracker').count(), user === 'usr_inst_qbo' ? 1 : 0, user);
      assert.equal(await page.locator('#typing-tracker').count(), user === 'usr_inst_soft' ? 1 : 0, user);
      if (user === 'usr_inst_soft') {
        const name = await page.textContent('[data-typing]');
        await page.click('[data-typing]');
        await page.waitForSelector('dialog[open]');
        assert.match(await page.textContent('dialog[open] h2'), new RegExp(name));
        assert.ok(await page.locator('dialog[open] tbody tr').count() >= 1);
      }
      await done();
    }
  });

  it('the operations tracker switches view, cohort and filters', async () => {
    const { page, done } = await open('usr_admin', '/operations-dashboard.html');
    assert.equal(new URL(page.url()).pathname, '/operations.html');
    await Promise.all([page.waitForResponse(/api\/operations/), page.selectOption('#ops-cohort', 'coh_bk14')]);
    await page.waitForFunction(() => /COHORT 14/.test(document.querySelector('#ops-badge').textContent));
    for (const [view, title] of [['interns', 'Intern progress'], ['assignments', 'Assignment pipeline'], ['milestones', 'Milestones'], ['typing', 'Typing log'], ['overview', 'Leadership overview']]) {
      await page.click('.ops-nav[data-view=' + view + ']');
      assert.equal(await page.textContent('#ops-title'), title);
    }
    await page.click('[data-week="1"]');
    assert.match(await page.textContent('dialog[open]'), /Week 1/);
    await page.click('dialog[open] .close-x');
    await page.click('.ops-nav[data-view=interns]');
    const all = await page.locator('#ops-view tbody tr').count();
    await page.selectOption('#ops-ta', 'usr_ta1');
    assert.ok(await page.locator('#ops-view tbody tr').count() < all);
    await page.click('#ops-reset');
    assert.equal(await page.locator('#ops-view tbody tr').count(), all);
    assert.ok(!/Ama Owusu/.test(await page.textContent('#ops')), 'interns are not named');
    await done();
  });
});
