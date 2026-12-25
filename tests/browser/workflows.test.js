'use strict';
/*
 * End-to-end workflows through the real UI, repeated at every viewport width in
 * the brief, each on a fresh server: invitation and admission, registration, intern submission,
 * TA and Instructor feedback, staged Save/Cancel, role switcher, persistence.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, watch, signInAs, settle, startServer } = require('./helpers');

for (const width of [320, 375, 430, 768, 1024, 1280]) describe('workflows in the browser at ' + width + 'px', () => {
  let srv, browser;
  before(async () => { srv = await startServer(); browser = await launch(); });
  after(async () => { await browser.close(); await srv.close(); });
  async function phone(userId, opts) {
    const ctx = await browser.newContext(Object.assign({ viewport: { width, height: 812 }, hasTouch: width <= 768, isMobile: width <= 768 }, opts || {}));
    const page = await ctx.newPage();
    const problems = watch(page, srv.base);
    if (userId) await signInAs(page, srv.base, userId);
    return { ctx, page, problems };
  }

  let inviteLink;
  it('Coordinator invites in bulk on mobile: preview, send, see per-recipient outcomes', async () => {
    const { ctx, page, problems } = await phone('usr_coord', { permissions: ['clipboard-read', 'clipboard-write'] });
    await page.goto(srv.base + '/admissions.html#invite'); await settle(page);
    await page.selectOption('#inv-prog', 'prg_finance');
    await page.selectOption('#inv-cohort', 'coh_fin2');
    await page.fill('#inv-emails', 'ui.new1@example.test\nui.new2@example.test\nnot-valid\nmaya.chen@example.test');
    await page.click('#inv-form button[type=submit]');
    await page.waitForSelector('#inv-send');
    const preview = await page.textContent('#inv-preview');
    assert.match(preview, /2<\/strong> invitation|2 invitation/);
    assert.match(preview, /Invalid Email/); assert.match(preview, /Already Invited/);
    await page.click('#inv-send');
    await page.waitForSelector('text=Batch result');
    const result = await page.textContent('#inv-preview');
    assert.match(result, /Sent/);
    // Copy Link keeps the same link.
    await page.goto(srv.base + '/admissions.html#invitations'); await settle(page);
    await page.fill('#il-q', 'ui.new1');
    await page.click('button[data-act=copy]');
    await page.waitForSelector('#toast:not([hidden])');
    inviteLink = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(inviteLink, /\/invite\.html\?token=/);
    await page.click('button[data-act=copy]');
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), inviteLink, 'Copy Link does not change the link');
    // Regenerate asks for confirmation; cancelling keeps the link.
    await page.click('button[data-act=regen]');
    await page.waitForSelector('dialog #cd-cancel');
    await page.click('dialog #cd-cancel');
    await page.click('button[data-act=copy]'); await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), inviteLink, 'cancelled regenerate keeps the link');
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  it('invitee registers on mobile and stays Pending Admission without internship access', async () => {
    const { ctx, page, problems } = await phone(null);
    await page.goto(inviteLink); await settle(page);
    await page.fill('#r-name', 'Ui Newcomer');
    await page.fill('#r-pw', 'longpassword1'); await page.fill('#r-pw2', 'longpassword1');
    await page.click('#reg button[type=submit]');
    await page.waitForSelector('h1:has-text("Registration received")');
    await page.click('text=Continue'); await settle(page);
    assert.match(await page.textContent('main'), /does not yet give access/);
    await page.goto(srv.base + '/assignments.html'); await settle(page);
    assert.match(await page.textContent('main'), /Not available for your role/);
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  it('Coordinator approves from the queue on mobile with a pre-check and per-record results', async () => {
    const { ctx, page, problems } = await phone('usr_coord');
    await page.goto(srv.base + '/admissions.html#queue'); await settle(page);
    const row = page.locator('tr', { hasText: 'Ui Newcomer' });
    await row.locator('input[data-sel]').check();
    await row.locator('select[data-place]').selectOption('coh_fin1'); // change placement within the programme
    await page.click('#q-approve');
    await page.waitForSelector('dialog >> text=check before processing');
    assert.match(await page.textContent('dialog'), /Placement changes to Finance Cohort 2026-B/);
    await page.click('dialog #dec-ok');
    await page.waitForSelector('dialog >> text=Results');
    assert.match(await page.textContent('dialog'), /Approved and enrolled in Finance Cohort 2026-B/);
    const adm = srv.store.db.admissions.find((a) => a.userId === srv.store.db.users.find((u) => u.name === 'Ui Newcomer').id);
    assert.equal(adm.status, 'approved'); assert.equal(adm.cohortId, 'coh_fin2'); assert.equal(adm.placementCohortId, 'coh_fin1');
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  let subId;
  it('Intern submits work on mobile and the submission appears with its status', async () => {
    const { ctx, page, problems } = await phone('usr_intern');
    const e = srv.store.db.enrolments.find((x) => x.userId === 'usr_intern' && x.cohortId === 'coh_bk14');
    const a = srv.store.db.assignments.find((x) => x.cohortId === 'coh_bk14' && x.courseId === 'crs_bookkeeping_accounting_1' && x.status === 'published' && x.published.week === 4);
    await page.goto(srv.base + '/assignments.html?enrolment=' + e.id); await settle(page);
    await page.click('button[data-submit="' + a.id + '"]');
    await page.fill('#sub-link', 'https://example.com/my-week4-work');
    await page.fill('#sub-note', 'Submitted from my phone');
    await page.click('#sub-form button[type=submit]');
    await page.waitForSelector('#a-' + a.id + ' details');
    const sub = srv.store.db.submissions.filter((s) => s.userId === 'usr_intern' && s.assignmentId === a.id).pop();
    assert.ok(sub && sub.note === 'Submitted from my phone'); subId = sub.id;
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  it('TA reviews on mobile; feedback is kept and the official status is unchanged', async () => {
    const { ctx, page, problems } = await phone('usr_ta1');
    await page.goto(srv.base + '/reviews.html?submission=' + subId); await settle(page);
    await page.waitForSelector('#rv-form');
    await page.check('input[name=status][value=needs_revision]');
    await page.fill('#rv-comment', 'Good start. Recheck the trial balance.');
    await page.fill('#rv-rec', 'Use the worked example.');
    await page.click('#rv-form button[type=submit]');
    await page.waitForSelector('#toast:not([hidden])');
    const s = srv.store.db.submissions.find((x) => x.id === subId);
    assert.equal(s.taStatus, 'needs_revision'); assert.equal(s.officialStatus, 'submitted');
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  it('Instructor decides on mobile; intern sees both reviews with roles', async () => {
    const { ctx, page, problems } = await phone('usr_inst_acc');
    await page.goto(srv.base + '/reviews.html?submission=' + subId); await settle(page);
    await page.waitForSelector('#rv-form');
    assert.match(await page.textContent('dialog'), /Recheck the trial balance/, 'Instructor sees TA feedback');
    await page.check('input[name=status][value=accepted]');
    await page.fill('#rv-comment', 'Accepted after review.');
    await page.click('#rv-form button[type=submit]');
    await page.waitForSelector('#toast:not([hidden])');
    assert.equal(srv.store.db.submissions.find((x) => x.id === subId).officialStatus, 'accepted');
    await ctx.close();
    const intern = await phone('usr_intern');
    const e = srv.store.db.enrolments.find((x) => x.userId === 'usr_intern' && x.cohortId === 'coh_bk14');
    await intern.page.goto(srv.base + '/assignments.html?enrolment=' + e.id); await settle(intern.page);
    const text = await intern.page.textContent('main');
    assert.match(text, /Teaching Assistant · Efua Sarpong/); assert.match(text, /Instructor · Samuel Mensah/); assert.match(text, /Recheck the trial balance/);
    assert.deepEqual(problems.concat(intern.problems), []);
    await intern.ctx.close();
  });

  it('Instructor proposes a change; the published version is unchanged until a Power User approves', async () => {
    const { ctx, page, problems } = await phone('usr_inst_acc');
    await page.goto(srv.base + '/instructor.html'); await settle(page);
    const a = srv.store.db.assignments.find((x) => x.cohortId === 'coh_bk14' && x.courseId === 'crs_bookkeeping_accounting_1' && x.status === 'published' && x.published.week === 7);
    const original = a.published.title;
    await page.locator('tr', { hasText: original }).locator('button[data-edit]').click();
    await page.fill('#ed-title', original + ' (revised)');
    await page.click('#ed-submit');
    await page.waitForSelector('#toast:not([hidden])');
    assert.equal(srv.store.db.assignments.find((x) => x.id === a.id).published.title, original);
    await ctx.close();
    const coord = await phone('usr_coord');
    await coord.page.goto(srv.base + '/approvals.html'); await settle(coord.page);
    const card = coord.page.locator('article', { hasText: original + ' (revised)' });
    assert.match(await card.textContent(), /Currently published/);
    await card.locator('button[data-act=approve]').click();
    await coord.page.waitForSelector('#toast:not([hidden])');
    assert.equal(srv.store.db.assignments.find((x) => x.id === a.id).published.title, original + ' (revised)');
    assert.deepEqual(problems.concat(coord.problems), []);
    await coord.ctx.close();
  });

  it('staged Save/Cancel: Cancel discards edits and Save persists them after reload', async () => {
    const { ctx, page, problems } = await phone('usr_coord');
    await page.goto(srv.base + '/manage.html?programme=prg_bookkeeping_accounting&cohort=coh_bk15#c-details'); await settle(page);
    const original = await page.inputValue('#cd-name');
    assert.equal(await page.isVisible('#cd .notice-bar'), false, 'no unsaved-changes bar before editing');
    await page.fill('#cd-name', 'Should be discarded');
    await page.waitForSelector('#cd .notice-bar:not([hidden])');
    await page.click('#cd .notice-bar .cancel');
    assert.equal(await page.isVisible('#cd .notice-bar'), false, 'bar hides after Cancel');
    assert.equal(await page.inputValue('#cd-name'), original);
    assert.equal(srv.store.db.cohorts.find((c) => c.id === 'coh_bk15').name, original);
    await page.fill('#cd-name', 'Cohort 15 (spring)');
    await page.click('#cd .notice-bar .save');
    await page.waitForSelector('#toast:not([hidden])');
    await page.reload(); await settle(page);
    assert.equal(await page.inputValue('#cd-name'), 'Cohort 15 (spring)');
    // Staffing: reassigning a TA asks for confirmation.
    await page.goto(srv.base + '/manage.html?programme=prg_bookkeeping_accounting&cohort=coh_bk14#c-staff'); await settle(page);
    await page.selectOption('select[data-ta="usr_intern"]', 'usr_ta2');
    await page.click('#sf .notice-bar .save');
    await page.waitForSelector('dialog >> text=Confirm reassignment');
    await page.click('dialog #cd-cancel');
    assert.ok(srv.store.db.taAssignments.some((t) => t.cohortId === 'coh_bk14' && t.internId === 'usr_intern' && t.taId === 'usr_ta1' && t.status === 'active'), 'not saved without confirmation');
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  it('archiving needs confirmation with a reason and makes the cohort read-only; reopening restores it', async () => {
    const { ctx, page, problems } = await phone('usr_coord');
    await page.goto(srv.base + '/manage.html?programme=prg_finance&cohort=coh_fin2#c-life'); await settle(page);
    await page.click('button[data-to=archived]');
    await page.click('dialog #cd-ok');
    assert.match(await page.textContent('dialog'), /required/);
    await page.fill('dialog #cd-input', 'Postponed');
    await page.click('dialog #cd-ok');
    await page.waitForLoadState('load'); await settle(page);
    assert.equal(srv.store.db.cohorts.find((c) => c.id === 'coh_fin2').status, 'archived');
    await page.goto(srv.base + '/manage.html?programme=prg_finance&cohort=coh_fin2#c-details'); await settle(page);
    assert.equal(await page.isDisabled('#cd-name'), true, 'read-only');
    await page.goto(srv.base + '/manage.html?programme=prg_finance&cohort=coh_fin2#c-life'); await settle(page);
    await page.click('button[data-to=planning]');
    await page.fill('dialog #cd-input', 'Back on track');
    await page.click('dialog #cd-ok');
    await page.waitForLoadState('load'); await settle(page);
    assert.equal(srv.store.db.cohorts.find((c) => c.id === 'coh_fin2').status, 'planning');
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  it('TA workspace: cohort status filter and selector scope the roster', async () => {
    const { ctx, page, problems } = await phone('usr_ta1');
    await page.goto(srv.base + '/ta.html'); await settle(page);
    const active = await page.textContent('#ta-roster');
    assert.match(active, /Cohort 14/); assert.doesNotMatch(active, /Cohort 13/);
    await page.selectOption('#ta-status', 'historical'); await settle(page);
    const hist = await page.textContent('#ta-roster');
    assert.match(hist, /Cohort 13/); assert.match(hist, /Read-only/); assert.doesNotMatch(hist, /Cohort 14/);
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  it('mobile menu, skip link and role switcher work; reset is offered to Admin only', async () => {
    const { ctx, page, problems } = await phone('usr_intern');
    await page.goto(srv.base + '/dashboard.html'); await settle(page);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'skip-link', 'skip link is the first stop');
    if (width <= 900) { // the menu button replaces the navigation bar at 900px and below
      assert.equal(await page.isVisible('#main-nav'), false);
      await page.click('.nav-toggle');
      assert.equal(await page.getAttribute('.nav-toggle', 'aria-expanded'), 'true');
    } else assert.equal(await page.isVisible('.nav-toggle'), false);
    assert.equal(await page.isVisible('#main-nav a[href="/assignments.html"]'), true);
    assert.equal(await page.isVisible('#demo-reset'), false);
    await Promise.all([page.waitForNavigation(), page.selectOption('#role-switch', 'usr_admin')]); await settle(page);
    assert.equal(new URL(page.url()).pathname, '/', 'a new role starts on its home page');
    assert.match(await page.textContent('#hero-cta'), /Operations tracker/);
    assert.equal(await page.isVisible('#demo-reset'), true);
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  it('module progress and quiz scores persist after reload', async () => {
    const { ctx, page, problems } = await phone('usr_intern');
    const e = srv.store.db.enrolments.find((x) => x.userId === 'usr_intern' && x.cohortId === 'coh_bk14');
    await page.goto(srv.base + '/module.html?week=6&enrolment=' + e.id); await settle(page);
    const box = page.locator('input[data-key=m0]');
    const was = await box.isChecked();
    await box.setChecked(!was);
    await page.waitForTimeout(700);
    await page.reload(); await settle(page);
    assert.equal(await page.locator('input[data-key=m0]').isChecked(), !was);
    assert.deepEqual(problems, []);
    await ctx.close();
  });
});
