'use strict';
/*
 * Mandatory acceptance tests from the product brief, run against the real
 * HTTP API (server-side enforcement), each group on a fresh seeded server.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, client, as, EMAILS: E } = require('./helpers');

function tokenFrom(link) { return new URL(link).searchParams.get('token'); }

describe('sign-in and roles', () => {
  let srv; before(async () => { srv = await startServer(); }); after(() => srv.close());

  it('all six roles can sign in and get the right role', async () => {
    const want = { admin: 'admin', manager: 'manager', coordinator: 'coordinator', instructorAcc: 'instructor', ta: 'ta', intern: 'intern', applicant: 'applicant' };
    for (const k of Object.keys(want)) {
      const c = client(srv.base); const s = await c.login(E[k]);
      assert.equal(s.role, want[k], k);
      assert.ok(!('passwordHash' in s.user), 'no password hash in session');
    }
  });
  it('rejects a wrong password and does not reveal which part was wrong', async () => {
    const r = await client(srv.base).post('/api/auth/login', { email: E.admin, password: 'nope' });
    assert.equal(r.status, 401); assert.match(r.data.error, /Email or password/);
  });
  it('session cookie is HttpOnly and SameSite=Strict', async () => {
    const r = await client(srv.base).post('/api/auth/login', { email: E.admin, password: 'demo1234' });
    const sc = r.headers.get('set-cookie'); assert.match(sc, /HttpOnly/); assert.match(sc, /SameSite=Strict/);
  });
  it('only Admin can change staff roles', async () => {
    const change = { changes: [{ userId: 'usr_ta3', role: 'instructor', programmeIds: [] }] };
    for (const k of ['manager', 'coordinator', 'instructorAcc', 'ta', 'intern']) {
      const r = await (await as(srv.base, E[k])).put('/api/staff-roles', change);
      assert.equal(r.status, 403, k + ' must not change roles');
    }
    const admin = await as(srv.base, E.admin);
    assert.equal((await admin.put('/api/staff-roles', change)).status, 200);
    const ta3 = await as(srv.base, E.ta3);
    assert.equal((await ta3.get('/api/session')).data.role, 'instructor');
    const self = await admin.put('/api/staff-roles', { changes: [{ userId: 'usr_admin', role: 'manager' }] });
    assert.equal(self.status, 400, 'Admin cannot remove own Admin role');
    assert.ok(srv.store.db.auditEvents.some((a) => a.action === 'staff.role_changed' && a.targetId === 'usr_ta3'));
  });
  it('staff invitations are Admin-only', async () => {
    const body = { email: 'new.staff@example.test', role: 'ta' };
    assert.equal((await (await as(srv.base, E.manager)).post('/api/staff-invitations', body)).status, 403);
    assert.equal((await (await as(srv.base, E.admin)).post('/api/staff-invitations', body)).status, 200);
  });
});

describe('Power User scope', () => {
  let srv; before(async () => { srv = await startServer(); }); after(() => srv.close());

  it('Coordinator sees only assigned programmes', async () => {
    const c = await as(srv.base, E.coordinator);
    const scope = (await c.get('/api/scope')).data;
    assert.deepEqual(scope.programmes.map((p) => p.slug).sort(), ['bookkeeping-accounting', 'finance']);
    const adm = (await c.get('/api/admissions')).data;
    assert.ok(adm.length > 0 && adm.every((a) => ['prg_bookkeeping_accounting', 'prg_finance'].includes(a.programmeId)));
    assert.equal((await c.get('/api/programmes/prg_medical_billing_coding')).status, 403);
    assert.equal((await c.get('/api/reports?programmeId=prg_medical_billing_coding')).status, 403);
    assert.equal((await c.get('/api/cohorts/coh_mbc2')).status, 404);
    assert.equal((await c.post('/api/cohorts', { programmeId: 'prg_medical_billing_coding', name: 'X' })).status, 403);
    assert.equal((await c.post('/api/cohorts/coh_mbc2/status', { status: 'historical' })).status, 403);
  });
  it('Manager has organisation-wide operational scope but cannot change roles', async () => {
    const m = await as(srv.base, E.manager);
    assert.equal((await m.get('/api/scope')).data.programmes.length, 6);
    assert.equal((await m.get('/api/programmes/prg_medical_billing_coding')).status, 200);
    assert.equal((await m.put('/api/staff-roles', { changes: [] })).status, 403);
  });
  it('non-Power roles cannot use admission or cohort management', async () => {
    for (const k of ['instructorAcc', 'ta', 'intern', 'applicant']) {
      const c = await as(srv.base, E[k]);
      assert.equal((await c.get('/api/admissions')).status, 403, k);
      assert.equal((await c.post('/api/invitations/preview', { programmeId: 'prg_finance', cohortId: 'coh_fin2', emails: 'a@example.test' })).status, 403, k);
      assert.equal((await c.get('/api/reports')).status, 403, k);
    }
  });
});

describe('invitations', () => {
  let srv, coord; before(async () => { srv = await startServer(); coord = await as(srv.base, E.coordinator); }); after(() => srv.close());

  it('bulk preview classifies every address', async () => {
    const r = await coord.post('/api/invitations/preview', { programmeId: 'prg_bookkeeping_accounting', cohortId: 'coh_bk15',
      emails: 'fresh.one@example.test\nFRESH.one@example.test, not-an-email; lebo.khumalo@example.test intern@example.test admin@example.test' });
    assert.equal(r.status, 200);
    const by = Object.fromEntries(r.data.rows.map((x) => [x.input, x.outcome]));
    assert.equal(by['fresh.one@example.test'], 'New');
    assert.equal(by['FRESH.one@example.test'], 'Duplicate in batch');
    assert.equal(by['not-an-email'], 'Invalid Email');
    assert.equal(by['lebo.khumalo@example.test'], 'Already Invited');
    assert.equal(by['intern@example.test'], 'Existing Account');
    assert.equal(r.data.rows.find((x) => x.input === 'admin@example.test').send, false);
  });
  it('preview of an enrolled person reports Already Enrolled', async () => {
    const r = await coord.post('/api/invitations/preview', { programmeId: 'prg_bookkeeping_accounting', cohortId: 'coh_bk14', emails: 'intern@example.test' });
    assert.equal(r.data.rows[0].outcome, 'Already Enrolled');
  });
  it('Power Users issue invitations only within scope and only for Planning/Active cohorts', async () => {
    assert.equal((await coord.post('/api/invitations/batch', { programmeId: 'prg_medical_billing_coding', cohortId: 'coh_mbc2', emails: 'x1@example.test' })).status, 403);
    assert.equal((await coord.post('/api/invitations/batch', { programmeId: 'prg_bookkeeping_accounting', cohortId: 'coh_bk13', emails: 'x1@example.test' })).status, 409);
    assert.equal((await coord.post('/api/invitations/batch', { programmeId: 'prg_bookkeeping_accounting', cohortId: 'coh_fin1', emails: 'x1@example.test' })).status, 400);
  });
  let batch;
  it('bulk invitation creates one unique token per recipient, outcomes per recipient, and an audited batch', async () => {
    const r = await coord.post('/api/invitations/batch', { programmeId: 'prg_bookkeeping_accounting', cohortId: 'coh_bk15', emails: 'b1@example.test, b2@example.test, b3+bounce@example.test, bad@', source: 'csv' });
    assert.equal(r.status, 200); batch = r.data;
    const out = Object.fromEntries(batch.results.map((x) => [x.email, x.outcome]));
    assert.equal(out['b1@example.test'], 'Sent'); assert.equal(out['b3+bounce@example.test'], 'Failed'); assert.equal(out['bad@'], 'Invalid Email');
    const ids = batch.results.filter((x) => x.outcome === 'Sent').map((x) => x.invitationId);
    const links = [];
    for (const id of ids) links.push((await coord.get('/api/invitations/' + id + '/link')).data.link);
    assert.equal(new Set(links.map(tokenFrom)).size, ids.length, 'tokens are unique');
    links.forEach((l) => assert.ok(tokenFrom(l).length >= 40, 'token is long and random'));
    const raw = JSON.stringify(srv.store.db);
    links.forEach((l) => assert.ok(!raw.includes(tokenFrom(l)), 'raw token is never stored'));
    assert.ok(srv.store.db.auditEvents.some((a) => a.action === 'invitation.batch_issued' && a.targetId === batch.id));
    assert.ok(srv.store.db.outbox.every((m) => m.simulated === true), 'all email is simulated');
  });
  it('retry-failed-only resends just the failed recipients', async () => {
    const before = srv.store.db.outbox.length;
    const r = await coord.post('/api/invitations/batches/' + batch.id + '/retry-failed');
    assert.equal(r.data.retried, 1);
    assert.equal(srv.store.db.outbox.length, before + 1);
    assert.equal(r.data.results.find((x) => x.email === 'b3+bounce@example.test').outcome, 'Sent');
  });
  it('Copy Link returns the same active link and keeps it valid', async () => {
    const id = batch.results[0].invitationId;
    const a = (await coord.get('/api/invitations/' + id + '/link')).data.link, b = (await coord.get('/api/invitations/' + id + '/link')).data.link;
    assert.equal(a, b);
    const look = await client(srv.base).get('/api/invitations/lookup?token=' + encodeURIComponent(tokenFrom(a)));
    assert.equal(look.data.status, 'sent');
  });
  it('Regenerate requires confirmation and invalidates the old link', async () => {
    const id = batch.results[1].invitationId;
    const old = (await coord.get('/api/invitations/' + id + '/link')).data.link;
    assert.equal((await coord.post('/api/invitations/' + id + '/regenerate', {})).status, 400);
    assert.equal((await coord.post('/api/invitations/' + id + '/regenerate', { confirm: true })).status, 200);
    assert.equal((await client(srv.base).get('/api/invitations/lookup?token=' + encodeURIComponent(tokenFrom(old)))).status, 404);
    const nu = (await coord.get('/api/invitations/' + id + '/link')).data.link;
    assert.notEqual(nu, old);
    const inv = srv.store.db.invitations.find((i) => i.id === id);
    assert.ok(inv.history.some((h) => h.action === 'link_regenerated'));
  });
  it('revoke and re-invite preserve history', async () => {
    const id = batch.results[0].invitationId;
    const link = (await coord.get('/api/invitations/' + id + '/link')).data.link;
    assert.equal((await coord.post('/api/invitations/' + id + '/revoke', { reason: 'test' })).status, 200);
    assert.equal((await client(srv.base).post('/api/invitations/accept', { token: tokenFrom(link), name: 'X', password: 'password1' })).status, 410);
    const re = await coord.post('/api/invitations/' + id + '/reinvite');
    assert.equal(re.status, 200); assert.equal(re.data.previousInvitationId, id);
    assert.ok(srv.store.db.invitations.find((i) => i.id === id).history.some((h) => h.action === 'superseded'));
  });
  it('tokens are single-use and registration grants no internship access', async () => {
    const id = (await coord.post('/api/invitations/batch', { programmeId: 'prg_finance', cohortId: 'coh_fin2', emails: 'newcomer@example.test' })).data.results[0].invitationId;
    const token = tokenFrom((await coord.get('/api/invitations/' + id + '/link')).data.link);
    const u = client(srv.base);
    const acc = await u.post('/api/invitations/accept', { token, name: 'New Comer', password: 'longenough1' });
    assert.equal(acc.status, 200);
    const s = (await u.get('/api/session')).data;
    assert.equal(s.role, 'applicant'); assert.equal(s.pendingAdmissions, 1); assert.equal(s.activeEnrolments, 0);
    assert.deepEqual((await u.get('/api/me/enrolments')).data, []);
    assert.equal((await u.get('/api/curricula/cur_finance_v1')).status, 404);
    assert.equal((await u.get('/api/cohorts/coh_fin2')).status, 404);
    assert.equal((await u.get('/api/submissions')).status, 403);
    assert.equal((await u.post('/api/submissions', { enrolmentId: 'x', assignmentId: 'y', link: 'https://example.com' })).status, 404);
    assert.equal((await client(srv.base).post('/api/invitations/accept', { token, name: 'Again', password: 'longenough1' })).status, 409, 'single use');
    assert.equal((await client(srv.base).get('/api/invitations/lookup?token=' + 'x'.repeat(43))).status, 404);
  });
  it('an existing account must sign in to accept, and is bound to the invited email', async () => {
    const id = (await coord.post('/api/invitations/batch', { programmeId: 'prg_finance', cohortId: 'coh_fin2', emails: 'intern@example.test' })).data.results[0].invitationId;
    const token = tokenFrom((await coord.get('/api/invitations/' + id + '/link')).data.link);
    const anon = await client(srv.base).post('/api/invitations/accept', { token, name: 'Imposter', password: 'longenough1' });
    assert.equal(anon.status, 409); assert.equal(anon.data.needSignIn, true);
    const other = await (await as(srv.base, E.applicant)).post('/api/invitations/accept', { token });
    assert.equal(other.status, 409);
    const me = await (await as(srv.base, E.intern)).post('/api/invitations/accept', { token });
    assert.equal(me.status, 200);
    assert.ok(srv.store.db.admissions.some((a) => a.userId === 'usr_intern' && a.cohortId === 'coh_fin2' && a.status === 'pending'));
  });
});

describe('admissions, placement and enrolments', () => {
  let srv, coord, admin; before(async () => { srv = await startServer(); coord = await as(srv.base, E.coordinator); admin = await as(srv.base, E.admin); }); after(() => srv.close());
  const admId = (uid) => srv.store.db.admissions.find((a) => a.userId === uid && a.status === 'pending').id;

  it('bulk preflight shows eligible, needs-information and out-of-scope records with reasons', async () => {
    const items = [{ id: admId('usr_applicant') }, { id: admId('usr_app5') }, { id: admId('usr_app4') }, { id: admId('usr_app2'), cohortId: 'coh_fin1' }];
    const r = await coord.post('/api/admissions/preflight', { action: 'approve', items });
    const cat = Object.fromEntries(r.data.rows.map((x) => [x.id, x]));
    assert.equal(cat[items[0].id].category, 'eligible');
    assert.equal(cat[items[1].id].category, 'rejected', 'CRE applicant is outside the Coordinator scope');
    assert.equal(cat[items[2].id].category, 'rejected', 'MBC applicant is outside the Coordinator scope');
    assert.equal(cat[items[3].id].category, 'needs_information', 'cohort from another programme');
    const a2 = await admin.post('/api/admissions/preflight', { action: 'approve', items: [{ id: admId('usr_app5') }] });
    assert.equal(a2.data.rows[0].category, 'needs_information', 'invited cohort is historical');
    assert.match(a2.data.rows[0].reason, /historical/);
  });
  it('bulk decision returns per-record outcomes and audits each decision', async () => {
    const ok = admId('usr_applicant'), bad = admId('usr_app4');
    const r = await coord.post('/api/admissions/decide', { action: 'approve', items: [{ id: ok }, { id: bad }] });
    assert.equal(r.data.counts.success, 1); assert.equal(r.data.counts.rejected, 1);
    const e = srv.store.db.enrolments.find((x) => x.userId === 'usr_applicant' && x.cohortId === 'coh_bk14');
    assert.ok(e && e.status === 'active');
    assert.ok(srv.store.db.auditEvents.some((a) => a.action === 'admission.approved' && a.targetId === ok && a.actorId === 'usr_coord'));
    assert.ok(srv.store.db.auditEvents.some((a) => a.action === 'admission.bulk_approve'));
    const applicant = await as(srv.base, E.applicant);
    assert.equal((await applicant.get('/api/session')).data.role, 'intern', 'access activates after approval');
  });
  it('rejection requires a reason', async () => {
    const id = admId('usr_app2');
    const r = await coord.post('/api/admissions/decide', { action: 'reject', items: [{ id }] });
    assert.equal(r.data.results[0].outcome, 'skipped');
    const r2 = await coord.post('/api/admissions/decide', { action: 'reject', items: [{ id }], reason: 'Not eligible this year' });
    assert.equal(r2.data.results[0].outcome, 'success');
    assert.ok(srv.store.db.auditEvents.some((a) => a.action === 'admission.rejected' && a.details.reason === 'Not eligible this year'));
  });
  it('placement change is validated and audited, keeping the original invitation cohort', async () => {
    const id = admId('usr_app5');
    const r = await admin.post('/api/admissions/decide', { action: 'approve', items: [{ id, cohortId: 'coh_cre4' }] });
    assert.equal(r.data.results[0].outcome, 'success');
    const a = srv.store.db.admissions.find((x) => x.id === id);
    assert.equal(a.cohortId, 'coh_cre3'); assert.equal(a.placementCohortId, 'coh_cre4');
    const ev = srv.store.db.auditEvents.find((x) => x.action === 'admission.approved' && x.targetId === id);
    assert.equal(ev.details.placementChanged, true); assert.equal(ev.details.originalCohortId, 'coh_cre3'); assert.equal(ev.actorId, 'usr_admin');
  });
  it('one person can hold enrolments in several programmes; a duplicate active enrolment in the same cohort is blocked', async () => {
    const mine = srv.store.db.enrolments.filter((e) => e.userId === 'usr_intern' && e.status === 'active');
    assert.ok(new Set(mine.map((e) => e.programmeId)).size >= 2);
    const dup = await coord.post('/api/cohorts/coh_bk14/enrolments', { userId: 'usr_intern' });
    assert.equal(dup.status, 409);
    const fin = await coord.post('/api/cohorts/coh_fin1/enrolments', { userId: 'usr_intern' });
    assert.equal(fin.status, 200);
    const again = await coord.post('/api/cohorts/coh_fin1/enrolments', { userId: 'usr_intern' });
    assert.equal(again.status, 409);
    const intern = await as(srv.base, E.intern);
    assert.ok((await intern.get('/api/me/enrolments')).data.length >= 3);
  });
  it('staff and un-admitted people cannot be enrolled directly', async () => {
    assert.equal((await coord.post('/api/cohorts/coh_bk14/enrolments', { userId: 'usr_ta1' })).status, 400);
    assert.equal((await coord.post('/api/cohorts/coh_bk14/enrolments', { userId: 'usr_app3' })).status, 409);
  });
  it('applicants can withdraw only their own pending admission', async () => {
    const id = admId('usr_app3');
    assert.equal((await (await as(srv.base, E.intern)).post('/api/admissions/' + id + '/withdraw')).status, 404);
  });
});

describe('scoped data access and reviews', () => {
  let srv, ta, inst, intern; before(async () => {
    srv = await startServer(); ta = await as(srv.base, E.ta); inst = await as(srv.base, E.instructorAcc); intern = await as(srv.base, E.intern);
  }); after(() => srv.close());
  const db = () => srv.store.db;

  it('an intern sees only their own data', async () => {
    assert.equal((await intern.get('/api/submissions')).status, 403);
    const other = db().submissions.find((s) => s.userId !== 'usr_intern');
    assert.equal((await intern.get('/api/submissions/' + other.id)).status, 404);
    const otherEnr = db().enrolments.find((e) => e.userId !== 'usr_intern');
    assert.equal((await intern.get('/api/progress/' + otherEnr.id)).status, 404);
    assert.equal((await intern.get('/api/me/assignments?enrolmentId=' + otherEnr.id)).status, 404);
    assert.equal((await intern.get('/api/people')).status, 403);
    assert.equal((await intern.get('/api/overview')).status, 403);
    assert.equal((await intern.get('/api/cohorts/coh_mbc2')).status, 404);
  });
  it('a TA sees only assigned interns in assigned cohorts (intern AND cohort)', async () => {
    const pairs = new Set(db().taAssignments.filter((t) => t.taId === 'usr_ta1' && t.status === 'active').map((t) => t.cohortId + '|' + t.internId));
    const list = (await ta.get('/api/submissions')).data;
    assert.ok(list.length > 0);
    assert.ok(list.every((s) => pairs.has(s.cohortId + '|' + s.internId)));
    // The demo intern is ta1's intern in Bookkeeping Cohort 14 but ta2's in Venture Cohort 1.
    const ent = db().submissions.find((s) => s.userId === 'usr_intern' && s.cohortId === 'coh_ent1');
    assert.ok(ent, 'seed has an entrepreneurship submission');
    assert.equal((await ta.get('/api/submissions/' + ent.id)).status, 404);
    const unassigned = db().submissions.find((s) => s.cohortId === 'coh_bk14' && !pairs.has(s.cohortId + '|' + s.userId));
    assert.equal((await ta.get('/api/submissions/' + unassigned.id)).status, 404);
    assert.equal((await ta.post('/api/submissions/' + unassigned.id + '/reviews', { status: 'reviewed', comment: 'x' })).status, 404);
    const ov = (await ta.get('/api/overview')).data.rows;
    assert.ok(ov.every((r) => pairs.has(r.cohortId + '|' + r.internId)));
  });
  it('an Instructor sees all submissions in assigned course and cohort regardless of TA', async () => {
    const pairs = new Set(db().courseInstructors.filter((c) => c.instructorId === 'usr_inst_acc' && c.status === 'active').map((c) => c.cohortId + '|' + c.courseId));
    const list = (await inst.get('/api/submissions')).data;
    assert.ok(list.every((s) => pairs.has(s.cohortId + '|' + s.courseId)));
    const accBk14 = db().submissions.filter((s) => s.cohortId === 'coh_bk14' && s.courseId === 'crs_bookkeeping_accounting_1');
    const tasSeen = new Set(accBk14.map((s) => (db().taAssignments.find((t) => t.cohortId === s.cohortId && t.internId === s.userId) || {}).taId));
    assert.ok(tasSeen.size >= 2, 'covers interns of different TAs');
    assert.equal(list.filter((s) => s.cohortId === 'coh_bk14' && s.courseId === 'crs_bookkeeping_accounting_1').length, accBk14.length);
    const qbo = db().submissions.find((s) => s.cohortId === 'coh_bk14' && s.courseId === 'crs_bookkeeping_accounting_2');
    assert.equal((await inst.get('/api/submissions/' + qbo.id)).status, 404, 'not the instructor\'s course');
  });
  it('TA and Instructor reviews coexist; the Instructor decision is the official status', async () => {
    const e = db().enrolments.find((x) => x.userId === 'usr_intern' && x.cohortId === 'coh_bk14');
    const a = db().assignments.find((x) => x.cohortId === 'coh_bk14' && x.courseId === 'crs_bookkeeping_accounting_1' && x.status === 'published');
    const sub = await intern.post('/api/submissions', { enrolmentId: e.id, assignmentId: a.id, link: 'https://example.com/my-work' });
    assert.equal(sub.status, 200); const id = sub.data.id;
    const told = (await inst.get('/api/notifications')).data.find((n) => n.link === '/reviews.html?submission=' + id);
    assert.ok(told && !told.readAt, 'the Instructor is notified of the submission');
    assert.equal((await ta.post('/api/submissions/' + id + '/reviews', { status: 'needs_revision', comment: 'Check totals.' })).data.officialStatus, 'submitted');
    assert.equal((await ta.post('/api/submissions/' + id + '/reviews', { status: 'accepted', comment: 'x' })).status, 400, 'TA cannot make the Instructor decision');
    assert.equal((await inst.post('/api/submissions/' + id + '/reviews', { status: 'accepted', comment: 'Accepted.' })).data.officialStatus, 'accepted');
    const after = await ta.post('/api/submissions/' + id + '/reviews', { status: 'reviewed', comment: 'Thanks for fixing.' });
    assert.equal(after.data.officialStatus, 'accepted', 'TA cannot override the Instructor');
    const mine = (await intern.get('/api/me/assignments?enrolmentId=' + e.id)).data.find((x) => x.id === a.id).submissions.find((s) => s.id === id);
    assert.deepEqual(mine.reviews.map((r) => r.role), ['ta', 'instructor', 'ta'], 'history kept in order with roles');
    assert.equal(mine.reviews[0].comment, 'Check totals.', 'TA feedback is not erased');
  });
  it('an intern cannot review and reviews need written feedback', async () => {
    const s = db().submissions.find((x) => x.userId === 'usr_intern');
    assert.equal((await intern.post('/api/submissions/' + s.id + '/reviews', { status: 'reviewed', comment: 'me' })).status, 403);
    const own = db().submissions.find((x) => x.cohortId === 'coh_bk14' && x.courseId === 'crs_bookkeeping_accounting_1' && x.userId !== 'usr_intern');
    assert.equal((await inst.post('/api/submissions/' + own.id + '/reviews', { status: 'accepted', comment: '' })).status, 400);
  });
  it('attendance is recorded and visible only within scope', async () => {
    const pairs = db().taAssignments.filter((t) => t.taId === 'usr_ta1' && t.cohortId === 'coh_bk14' && t.status === 'active').map((t) => t.internId);
    const r = await ta.get('/api/attendance?cohortId=coh_bk14&courseId=crs_bookkeeping_accounting_1&date=2026-12-18');
    assert.ok(r.data.rows.every((x) => pairs.includes(x.internId)));
    const other = db().enrolments.find((e) => e.cohortId === 'coh_bk14' && e.status === 'active' && !pairs.includes(e.userId));
    assert.equal((await ta.put('/api/attendance', { cohortId: 'coh_bk14', courseId: 'crs_bookkeeping_accounting_1', date: '2026-12-18', entries: [{ internId: other.userId, status: 'present' }] })).status, 403);
    assert.equal((await ta.put('/api/attendance', { cohortId: 'coh_bk14', courseId: 'crs_bookkeeping_accounting_1', date: '2026-12-18', entries: [{ internId: pairs[0], status: 'excused' }] })).status, 200);
    assert.equal((await inst.put('/api/attendance', { cohortId: 'coh_bk14', courseId: 'crs_bookkeeping_accounting_2', date: '2026-12-18', entries: [{ internId: pairs[0], status: 'present' }] })).status, 403, 'not the instructor\'s course');
    const me = (await intern.get('/api/me/attendance?enrolmentId=' + db().enrolments.find((e) => e.userId === 'usr_intern' && e.cohortId === 'coh_bk14').id)).data;
    assert.ok(Array.isArray(me.rows));
  });
  it('reports are Power-User only and scoped', async () => {
    assert.equal((await ta.get('/api/reports')).status, 403);
    const coord = await as(srv.base, E.coordinator);
    const rep = (await coord.get('/api/reports')).data;
    assert.deepEqual(rep.scope.programmes.sort(), ['Bookkeeping/Accounting Internship', 'Finance Internship']);
    assert.ok(rep.perCohort.every((c) => /Bookkeeping|Finance/.test(c.programmeName)));
    assert.ok('typingMedianWpm' in rep.perCohort.find((c) => /Bookkeeping/.test(c.programmeName)), 'programme-specific metric shown');
    assert.ok(!('typingMedianWpm' in rep.perCohort.find((c) => /Finance/.test(c.programmeName))), 'not tracked for Finance');
  });
  it('uploaded files are only readable by the owner and reviewers in scope', async () => {
    const up = await intern.post('/api/files', { name: 'work.pdf', data: Buffer.from('%PDF-1.4 test').toString('base64') });
    assert.equal(up.status, 200);
    assert.equal((await intern.post('/api/files', { name: 'evil.html', data: Buffer.from('<script>').toString('base64') })).status, 400);
    const e = db().enrolments.find((x) => x.userId === 'usr_intern' && x.cohortId === 'coh_bk14');
    const a = db().assignments.find((x) => x.cohortId === 'coh_bk14' && x.courseId === 'crs_bookkeeping_accounting_1' && x.status === 'published');
    await intern.post('/api/submissions', { enrolmentId: e.id, assignmentId: a.id, fileId: up.data.id });
    const dl = await intern.get('/api/files/' + up.data.id);
    assert.equal(dl.status, 200); assert.match(dl.headers.get('content-disposition'), /attachment/);
    assert.equal((await ta.get('/api/files/' + up.data.id)).status, 200, 'assigned TA can open it');
    assert.equal((await (await as(srv.base, E.ta2)).get('/api/files/' + up.data.id)).status, 404, 'unassigned TA cannot');
  });
});

describe('assignment proposals and publishing', () => {
  let srv, inst, coord, intern; before(async () => {
    srv = await startServer(); inst = await as(srv.base, E.instructorAcc); coord = await as(srv.base, E.coordinator); intern = await as(srv.base, E.intern);
  }); after(() => srv.close());
  const enrolment = () => srv.store.db.enrolments.find((e) => e.userId === 'usr_intern' && e.cohortId === 'coh_bk14').id;
  const internView = async () => (await intern.get('/api/me/assignments?enrolmentId=' + enrolment())).data;

  it('only published assignments are visible to interns', async () => {
    const list = await internView();
    assert.ok(!list.some((a) => a.id === 'asg_coh_bk14_extra'), 'draft is hidden');
    assert.ok(srv.store.db.assignments.find((a) => a.id === 'asg_coh_bk14_extra').status === 'unpublished');
  });
  it('a proposal never overwrites the published assignment until approved', async () => {
    const a = srv.store.db.assignments.find((x) => x.cohortId === 'coh_bk14' && x.courseId === 'crs_bookkeeping_accounting_1' && x.status === 'published');
    const original = a.published.title;
    assert.equal((await inst.put('/api/assignments/' + a.id + '/draft', { fields: { title: 'Changed title', instructions: 'New', week: a.published.week, dueDate: a.published.dueDate } })).status, 200);
    assert.equal((await inst.post('/api/assignments/' + a.id + '/submit')).status, 200);
    assert.equal((await internView()).find((x) => x.id === a.id).published.title, original, 'interns still see the published version');
    assert.equal((await inst.put('/api/assignments/' + a.id + '/draft', { fields: { title: 'Sneaky', week: 1 } })).status, 409, 'cannot edit while pending');
    const pending = (await coord.get('/api/approvals')).data.find((x) => x.assignmentId === a.id);
    assert.ok(pending && pending.published.title === original && pending.version.fields.title === 'Changed title');
    assert.equal((await coord.post('/api/assignments/' + a.id + '/decision', { versionId: pending.version.id, action: 'reject' })).status, 400, 'comment required');
    assert.equal((await coord.post('/api/assignments/' + a.id + '/decision', { versionId: pending.version.id, action: 'approve' })).status, 200);
    assert.equal((await internView()).find((x) => x.id === a.id).published.title, 'Changed title');
    assert.equal(srv.store.db.assignments.find((x) => x.id === a.id).versions.length, 2, 'versions preserved');
  });
  it('Instructors cannot approve, and only author in their own course and cohort', async () => {
    const p = (await coord.get('/api/approvals')).data[0];
    assert.equal((await inst.post('/api/assignments/' + p.assignmentId + '/decision', { versionId: p.version.id, action: 'approve' })).status, 403);
    assert.equal((await inst.post('/api/assignments', { cohortId: 'coh_bk14', courseId: 'crs_bookkeeping_accounting_2', fields: { title: 'x' } })).status, 403);
    assert.equal((await inst.post('/api/assignments', { cohortId: 'coh_bk13', courseId: 'crs_bookkeeping_accounting_1', fields: { title: 'x' } })).status, 409, 'historical cohort is read-only');
  });
  it('new drafts go Draft -> Pending -> Published; request changes returns them to the Instructor', async () => {
    const d = await inst.post('/api/assignments', { cohortId: 'coh_bk14', courseId: 'crs_bookkeeping_accounting_1', fields: { title: 'Brand new', week: 5, dueDate: '2027-01-08' } });
    const id = d.data.id;
    await inst.post('/api/assignments/' + id + '/submit');
    let p = (await coord.get('/api/approvals')).data.find((x) => x.assignmentId === id);
    await coord.post('/api/assignments/' + id + '/decision', { versionId: p.version.id, action: 'request_changes', comment: 'Add a rubric.' });
    assert.ok(!(await internView()).some((x) => x.id === id));
    await inst.put('/api/assignments/' + id + '/draft', { fields: { title: 'Brand new', instructions: 'Rubric: ...', week: 5, dueDate: '2027-01-08' } });
    await inst.post('/api/assignments/' + id + '/submit');
    p = (await coord.get('/api/approvals')).data.find((x) => x.assignmentId === id);
    await coord.post('/api/assignments/' + id + '/decision', { versionId: p.version.id, action: 'approve' });
    assert.ok((await internView()).some((x) => x.id === id));
  });
  it('removal requires Power User approval and keeps records', async () => {
    const a = srv.store.db.assignments.find((x) => x.cohortId === 'coh_bk14' && x.courseId === 'crs_bookkeeping_accounting_1' && x.status === 'published' && srv.store.db.submissions.some((s) => s.assignmentId === x.id));
    const subs = srv.store.db.submissions.filter((s) => s.assignmentId === a.id).length;
    assert.equal((await inst.post('/api/assignments/' + a.id + '/removal', {})).status, 400, 'reason required');
    await inst.post('/api/assignments/' + a.id + '/removal', { reason: 'Duplicate of week 3 task' });
    assert.ok((await internView()).some((x) => x.id === a.id), 'still visible until approved');
    const p = (await coord.get('/api/approvals')).data.find((x) => x.assignmentId === a.id);
    await coord.post('/api/assignments/' + a.id + '/decision', { versionId: p.version.id, action: 'approve' });
    assert.ok(!(await internView()).some((x) => x.id === a.id));
    assert.equal(srv.store.db.submissions.filter((s) => s.assignmentId === a.id).length, subs, 'submissions kept');
  });
});

describe('cohort lifecycle, staffing and staged saves', () => {
  let srv, coord, ta; before(async () => { srv = await startServer(); coord = await as(srv.base, E.coordinator); ta = await as(srv.base, E.ta); }); after(() => srv.close());
  const count = (coll, cid) => srv.store.db[coll].filter((x) => x.cohortId === cid).length;

  it('archive and reopen preserve every record and archived cohorts are read-only', async () => {
    const before = ['enrolments', 'submissions', 'attendance', 'assignments'].map((c) => count(c, 'coh_bk14'));
    const reviewsBefore = srv.store.db.reviews.length;
    assert.equal((await coord.post('/api/cohorts/coh_bk14/status', { status: 'archived' })).status, 400, 'reason required');
    assert.equal((await coord.post('/api/cohorts/coh_bk14/status', { status: 'archived', reason: 'Test archive' })).status, 200);
    const sub = srv.store.db.submissions.find((s) => s.cohortId === 'coh_bk14' && srv.store.db.taAssignments.some((t) => t.taId === 'usr_ta1' && t.internId === s.userId && t.cohortId === 'coh_bk14' && t.status === 'active'));
    assert.equal((await ta.post('/api/submissions/' + sub.id + '/reviews', { status: 'reviewed', comment: 'x' })).status, 403, 'no reviews in archived cohort');
    assert.equal((await coord.put('/api/cohorts/coh_bk14', { name: 'Renamed' })).status, 409);
    assert.equal((await ta.get('/api/submissions/' + sub.id)).status, 200, 'still readable');
    assert.equal((await coord.post('/api/cohorts/coh_bk14/status', { status: 'active' })).status, 400, 'reopen needs a reason');
    assert.equal((await coord.post('/api/cohorts/coh_bk14/status', { status: 'active', reason: 'Reopened after review' })).status, 200);
    assert.deepEqual(['enrolments', 'submissions', 'attendance', 'assignments'].map((c) => count(c, 'coh_bk14')), before);
    assert.equal(srv.store.db.reviews.length, reviewsBefore);
    const hist = srv.store.db.auditEvents.filter((a) => a.action === 'cohort.status_changed' && a.targetId === 'coh_bk14').map((a) => a.details.from + '>' + a.details.to);
    assert.ok(hist.includes('active>archived') && hist.includes('archived>active'));
  });
  it('invalid lifecycle transitions are refused', async () => {
    assert.equal((await coord.post('/api/cohorts/coh_bk15/status', { status: 'historical' })).status, 409);
  });
  it('staffing saves validate the whole change set before applying any of it', async () => {
    const before = JSON.stringify(srv.store.db.taAssignments);
    const bad = await coord.put('/api/cohorts/coh_bk14/staffing', { taAssignments: [{ internId: 'usr_intern', taId: 'usr_ta2' }, { internId: 'usr_intern', taId: 'usr_admin' }] });
    assert.equal(bad.status, 400);
    assert.equal(JSON.stringify(srv.store.db.taAssignments), before, 'nothing applied');
    const ok = await coord.put('/api/cohorts/coh_bk14/staffing', { taAssignments: [{ internId: 'usr_intern', taId: 'usr_ta2' }] });
    assert.equal(ok.data.changes, 1);
    const rows = srv.store.db.taAssignments.filter((t) => t.cohortId === 'coh_bk14' && t.internId === 'usr_intern');
    assert.ok(rows.some((t) => t.status === 'reassigned' && t.taId === 'usr_ta1') && rows.some((t) => t.status === 'active' && t.taId === 'usr_ta2'), 'history kept');
    assert.ok(!(await ta.get('/api/submissions?cohortId=coh_bk14')).data.some((s) => s.internId === 'usr_intern'), 'old TA loses access');
  });
  it('cohort detail saves only when valid and records changed fields', async () => {
    assert.equal((await coord.put('/api/cohorts/coh_bk15', { name: 'Cohort 15', startDate: '2027-05-01', endDate: '2027-04-01' })).status, 400);
    const r = await coord.put('/api/cohorts/coh_bk15', { name: 'Cohort 15', startDate: '2027-04-05', endDate: '2027-07-16', curriculumId: 'cur_bk_v1', schedule: [] });
    assert.equal(r.status, 200); assert.ok(r.data.changed.includes('curriculumId'));
    assert.equal((await coord.put('/api/cohorts/coh_bk14', { name: 'Cohort 14', curriculumId: 'cur_bk_v1' })).status, 409, 'curriculum changes only in Planning');
  });
  it('curriculum versions are frozen once published; cohorts keep their snapshot', async () => {
    assert.equal((await coord.put('/api/curricula/cur_bk_v2', { weeks: [] })).status, 409);
    const d = (await coord.post('/api/programmes/prg_bookkeeping_accounting/curricula', {})).data;
    assert.equal(d.status, 'draft');
    assert.equal((await coord.put('/api/curricula/' + d.id, { weeks: [{ title: 'Only week' }], assignments: [] })).status, 200);
    await coord.post('/api/curricula/' + d.id + '/publish');
    assert.equal(srv.store.db.cohorts.find((c) => c.id === 'coh_bk14').curriculumId, 'cur_bk_v2');
    assert.equal(srv.store.db.curricula.find((c) => c.id === 'cur_bk_v2').weeks.length, 15);
  });
  it('a seventh programme can be added without code changes (Admin/Manager)', async () => {
    assert.equal((await coord.post('/api/programmes', { name: 'Logistics Internship' })).status, 403);
    const m = await as(srv.base, E.manager);
    const p = await m.post('/api/programmes', { name: 'Logistics Internship', courses: ['Supply Chain Basics'] });
    assert.equal(p.status, 200);
    assert.ok((await client(srv.base).get('/api/public/programmes/logistics-internship')).status === 200);
    const c = await m.post('/api/cohorts', { programmeId: p.data.id, name: 'Logistics Cohort 1', startDate: '2027-03-01', endDate: '2027-05-28' });
    assert.equal(c.status, 200);
  });
});

describe('persistence, demo controls and request protection', () => {
  it('demo data persists across server restarts', async () => {
    const srv = await startServer();
    const coord = await as(srv.base, E.coordinator);
    await coord.post('/api/invitations/batch', { programmeId: 'prg_finance', cohortId: 'coh_fin2', emails: 'persist.me@example.test' });
    await srv.close(true);
    const srv2 = await startServer({ dataDir: srv.dataDir });
    const list = (await (await as(srv2.base, E.coordinator)).get('/api/invitations')).data;
    assert.ok(list.some((i) => i.email === 'persist.me@example.test'));
    await srv2.close();
  });
  it('reset is Admin-only and demo-only; role switcher is demo-only and only for demo accounts', async () => {
    const srv = await startServer();
    assert.equal((await (await as(srv.base, E.coordinator)).post('/api/demo/reset')).status, 403);
    assert.equal((await (await as(srv.base, E.manager)).post('/api/demo/reset')).status, 403);
    const anon = client(srv.base);
    assert.equal((await anon.post('/api/demo/reset')).status, 401);
    // A real (non-demo) account cannot be impersonated with the switcher.
    srv.store.db.users.push({ id: 'usr_real', name: 'Real Person', email: 'real@example.test', demo: false, status: 'active' }); srv.store.save();
    assert.equal((await anon.post('/api/demo/switch', { userId: 'usr_real' })).status, 400);
    assert.equal((await anon.post('/api/demo/switch', { userId: 'usr_ta1' })).data.role, 'ta');
    const admin = await as(srv.base, E.admin);
    assert.equal((await admin.post('/api/demo/reset')).status, 200);
    assert.ok(!srv.store.db.users.some((u) => u.id === 'usr_real'));
    await srv.close();
    const prod = await startServer({ demoMode: false });
    assert.equal(prod.store.db.users.length, 0, 'no demo people outside demo mode');
    assert.equal((await client(prod.base).get('/api/demo/accounts')).status, 404);
    assert.equal((await client(prod.base).post('/api/demo/switch', { userId: 'usr_admin' })).status, 404);
    assert.equal((await client(prod.base).post('/api/demo/reset')).status, 404);
    assert.equal((await client(prod.base).get('/api/public/home')).data.programmes.length, 6);
    await prod.close();
  });
  it('state-changing requests need the Hub header and same origin', async () => {
    const srv = await startServer();
    const r1 = await fetch(srv.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: E.admin, password: 'demo1234' }) });
    assert.equal(r1.status, 403);
    const r2 = await fetch(srv.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Request': '1', Origin: 'https://evil.example' }, body: JSON.stringify({ email: E.admin, password: 'demo1234' }) });
    assert.equal(r2.status, 403);
    await srv.close();
  });
  it('static serving never exposes server code, data or tests, and sends security headers', async () => {
    const srv = await startServer();
    for (const p of ['/server/app.js', '/data/hub.json', '/tests/api/helpers.js', '/package.json', '/.git/config', '/node_modules/playwright-core/package.json', '/%2e%2e/package.json', '/docs/legacy/firestore.rules']) {
      assert.equal((await fetch(srv.base + p)).status, 404, p);
    }
    const home = await fetch(srv.base + '/');
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await fetch(srv.base + '/programmes/finance')).status, 200);
    await srv.close();
  });
  it('locks sign-in after repeated failures', async () => {
    const srv = await startServer(); const c = client(srv.base);
    for (let i = 0; i < 8; i++) await c.post('/api/auth/login', { email: E.ta, password: 'wrong' });
    assert.equal((await c.post('/api/auth/login', { email: E.ta, password: 'demo1234' })).status, 429);
    await srv.close();
  });
});

describe('access is really removed when it should be', () => {
  let srv, admin; before(async () => { srv = await startServer(); admin = await as(srv.base, E.admin); }); after(() => srv.close());

  it('demo accounts and their sessions stop working when demo mode is turned off on the same data', async () => {
    const demo = await startServer();
    const c = await as(demo.base, E.admin), cookie = c.cookie;
    await demo.close(true);
    const prod = await startServer({ dataDir: demo.dataDir, demoMode: false });
    assert.equal((await client(prod.base).post('/api/auth/login', { email: E.admin, password: 'demo1234' })).status, 401);
    assert.equal((await client(prod.base).get('/api/session', { Cookie: cookie })).data.user, null, 'old demo session is refused');
    await prod.close();
  });

  it('a suspended intern loses that internship only, and gets it back when reinstated', async () => {
    const db = srv.store.db, intern = await as(srv.base, E.intern);
    const e = db.enrolments.find((x) => x.userId === 'usr_intern' && x.cohortId === 'coh_bk14'), other = db.enrolments.find((x) => x.userId === 'usr_intern' && x.cohortId === 'coh_ent1');
    const sub = db.submissions.find((s) => s.enrolmentId === e.id); assert.ok(sub);
    const urls = ['/api/me/assignments?enrolmentId=' + e.id, '/api/progress/' + e.id, '/api/me/attendance?enrolmentId=' + e.id, '/api/cohorts/coh_bk14',
      '/api/curricula/' + srv.store.byId('cohorts', 'coh_bk14').curriculumId, '/api/submissions/' + sub.id];
    for (const u of urls) assert.equal((await intern.get(u)).status, 200, 'before: ' + u);
    assert.equal((await admin.post('/api/admissions/' + e.admissionId + '/status', { status: 'suspended', reason: 'Test' })).status, 200);
    for (const u of urls) assert.ok([403, 404].includes((await intern.get(u)).status), 'suspended: ' + u);
    const view = (await intern.get('/api/me/enrolments')).data.find((x) => x.id === e.id);
    assert.equal(view.status, 'suspended'); assert.equal(view.cohort.schedule, undefined, 'no schedule or Zoom links');
    assert.equal((await intern.get('/api/me/assignments?enrolmentId=' + other.id)).status, 200, 'other enrolment unaffected');
    assert.equal((await admin.get('/api/submissions/' + sub.id)).status, 200, 'staff still see the records');
    assert.equal((await admin.post('/api/admissions/' + e.admissionId + '/status', { status: 'approved', reason: 'Test' })).status, 200);
    for (const u of urls) assert.equal((await intern.get(u)).status, 200, 'reinstated: ' + u);
  });

  it('removing a TA or Instructor role ends their assignments, and granting it again restores none', async () => {
    const db = srv.store.db;
    for (const [id, role, coll, key, email] of [['usr_ta1', 'ta', 'taAssignments', 'taId', E.ta], ['usr_inst_qbo', 'instructor', 'courseInstructors', 'instructorId', E.instructorQbo]]) {
      const rows = db[coll].filter((r) => r[key] === id).length, active = () => db[coll].filter((r) => r[key] === id && r.status === 'active').length;
      assert.ok(active() > 0);
      assert.equal((await admin.put('/api/staff-roles', { changes: [{ userId: id, role: null }] })).status, 200);
      assert.equal(active(), 0);
      assert.equal(db[coll].filter((r) => r[key] === id).length, rows, 'history is kept');
      await admin.put('/api/staff-roles', { changes: [{ userId: id, role }] });
      assert.deepEqual((await (await as(srv.base, email)).get('/api/submissions')).data, []);
    }
  });

  it('a refused acceptance does not use up the invitation', async () => {
    const u = srv.store.byId('users', srv.store.db.enrolments.find((x) => x.cohortId === 'coh_cre4' && x.status === 'active').userId);
    const b = (await admin.post('/api/invitations/batch', { programmeId: 'prg_finance', cohortId: 'coh_fin1', emails: [u.email] })).data, id = b.results[0].invitationId;
    const token = tokenFrom((await admin.get('/api/invitations/' + id + '/link')).data.link);
    assert.equal((await admin.post('/api/cohorts/coh_fin1/enrolments', { userId: u.id })).status, 200);
    assert.equal((await (await as(srv.base, u.email)).post('/api/invitations/accept', { token })).status, 409);
    const inv = srv.store.byId('invitations', id);
    assert.equal(inv.status, 'sent'); assert.ok(!inv.acceptedAt);
  });

  it('the attendance follow-up threshold can be 0, and a blank value keeps the current one', async () => {
    const s = (await admin.get('/api/settings')).data;
    assert.equal((await admin.put('/api/settings', Object.assign({}, s, { attendanceFollowUpBelow: 0 }))).data.attendanceFollowUpBelow, 0);
    const ov = (await admin.get('/api/overview')).data;
    assert.equal(ov.threshold, 0); assert.ok(!ov.rows.some((r) => r.followUp.some((f) => /^Attendance/.test(f))));
    assert.equal((await admin.put('/api/settings', Object.assign({}, s, { attendanceFollowUpBelow: '' }))).data.attendanceFollowUpBelow, 0);
  });
});

describe('course trackers and operations', () => {
  let srv; before(async () => { srv = await startServer(); }); after(() => srv.close());
  const SOFT = 'instructor.softskills@example.test';

  it('certifications go to the QuickBooks Instructor only, typing to the Soft Skills Instructor only', async () => {
    const want = { admin: [0, 0], manager: [0, 0], coordinator: [0, 0], instructorAcc: [0, 0], instructorQbo: [1, 0], ta: [0, 0] };
    const enr = srv.store.db.enrolments.find((e) => e.cohortId === 'coh_bk14' && e.userId === 'usr_intern').id;
    for (const k of Object.keys(want)) {
      const c = await as(srv.base, E[k]), t = (await c.get('/api/trackers?cohortId=coh_bk14')).data;
      assert.deepEqual([+!!t.certifications, +!!t.typing], want[k], k);
      assert.equal((await c.get('/api/trackers/typing/' + enr)).status, 404, k + ' cannot open a typing log');
    }
    const intern = await as(srv.base, E.intern);
    assert.equal((await intern.get('/api/trackers?cohortId=coh_bk14')).status, 403);
    const soft = await as(srv.base, SOFT), t = (await soft.get('/api/trackers?cohortId=coh_bk14')).data;
    assert.equal(t.certifications, null);
    assert.equal(t.typing.length, srv.store.db.enrolments.filter((e) => e.cohortId === 'coh_bk14' && e.status === 'active').length);
  });
  it('the tracker shows the latest saved score and the full log', async () => {
    const enr = srv.store.db.enrolments.find((e) => e.cohortId === 'coh_bk14' && e.userId === 'usr_intern').id;
    const intern = await as(srv.base, E.intern), p = (await intern.get('/api/progress/' + enr)).data, n = p.wpm.length;
    p.wpm.push({ wpm: 99, date: '2099-01-01' });
    assert.equal((await intern.put('/api/progress/' + enr, p)).status, 200);
    const soft = await as(srv.base, SOFT);
    const row = (await soft.get('/api/trackers?cohortId=coh_bk14')).data.typing.find((x) => x.enrolmentId === enr);
    assert.equal(row.latest.wpm, 99); assert.equal(row.scores, n + 1);
    const log = (await soft.get('/api/trackers/typing/' + enr)).data.log;
    assert.equal(log.length, n + 1); assert.equal(log[0].wpm, 99);
  });
  it('certification counts add up for each certification', async () => {
    const t = (await (await as(srv.base, E.instructorQbo)).get('/api/trackers?cohortId=coh_bk13')).data.certifications;
    assert.equal(t.length, 3);
    t.forEach((c) => assert.equal(c.passed + c.inProgress + c.notStarted, c.interns, c.name));
  });
  it('an Instructor can read other courses\' published assignments but not their drafts or history', async () => {
    const inst = await as(srv.base, E.instructorAcc);
    const list = (await inst.get('/api/assignments?cohortId=coh_bk14')).data;
    const other = list.filter((a) => a.courseId !== 'crs_bookkeeping_accounting_1');
    assert.ok(other.length); assert.ok(other.every((a) => a.status === 'published' && !a.versions && !a.openVersion));
    assert.equal((await inst.put('/api/assignments/' + other[0].id + '/draft', { fields: other[0].published })).status, 404);
  });
  it('the operations tracker is Power-User only, scoped and without intern names', async () => {
    for (const k of ['instructorAcc', 'ta', 'intern']) assert.equal((await (await as(srv.base, E[k])).get('/api/operations?cohortId=coh_bk14')).status, 403, k);
    assert.equal((await (await as(srv.base, E.coordinator2)).get('/api/operations?cohortId=coh_bk14')).status, 404, 'outside the Coordinator\'s programmes');
    const r = await (await as(srv.base, E.coordinator)).get('/api/operations?cohortId=coh_bk14');
    assert.equal(r.status, 200);
    const text = JSON.stringify(r.data);
    srv.store.db.enrolments.filter((e) => e.cohortId === 'coh_bk14').forEach((e) => { const u = srv.store.byId('users', e.userId); assert.ok(!text.includes(u.name) && !text.includes(u.email) && !text.includes(u.id)); });
  });
});
