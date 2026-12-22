'use strict';
/*
 * Invitations (individual and bulk), simulated outbox, admission queue,
 * placement and staff invitations.
 *
 * Invitation lifecycle: sent -> accepted | revoked | failed; "expired" is
 * worked out from expiresAt. Regenerate replaces the token (the old link stops
 * working). Re-invite creates a new invitation linked to the old one.
 * Admission lifecycle: pending -> approved | rejected | withdrawn;
 * approved <-> suspended.
 */
const { newId, now } = require('../store');
const C = require('../crypto');
const P = require('../policy');
const L = require('../lib');
const M = require('../model');
const { HttpError } = P;

const LINK = '{{invitation_link}}';

module.exports = function (r, deps) {
  const { store, cfg, keys } = deps;

  function linkFor(token, req) {
    const base = cfg.publicUrl || ((cfg.secureCookies ? 'https://' : 'http://') + String(req.headers.host || 'localhost').replace(/[^\w.:-]/g, ''));
    return base + '/invite.html?token=' + encodeURIComponent(token);
  }
  function expiry() { return new Date(Date.now() + (store.db.settings.inviteExpiryDays || 7) * 864e5).toISOString(); }

  function emailInvite(inv, attempt) {
    const prog = store.byId('programmes', inv.programmeId), cohort = store.byId('cohorts', inv.cohortId);
    const what = inv.kind === 'staff' ? 'join the MRP Internship Hub staff as ' + inv.role : 'join the ' + (prog ? prog.name : '') + (cohort ? ' (' + cohort.name + ')' : '');
    const msg = L.sendEmail(store, {
      to: inv.email, subject: 'Your invitation to the MRP Internship Hub', invitationId: inv.id, batchId: inv.batchId, attempt,
      body: 'You have been invited to ' + what + '.\n\nOpen this personal link to accept (it expires on ' + inv.expiresAt.slice(0, 10) + ' and can be used once):\n' + LINK +
        '\n\nIf you did not expect this message you can ignore it.'
    });
    inv.status = msg.status === 'failed' ? 'failed' : 'sent';
    inv.history.push({ at: now(), action: msg.status === 'failed' ? 'email_failed' : 'email_sent', by: null, attempt: attempt || 1 });
    return msg;
  }

  function issue(ctx, o) {
    const token = C.randomToken();
    const inv = store.insert('invitations', {
      id: newId('inv'), kind: o.kind || 'intern', email: o.email, programmeId: o.programmeId || null, cohortId: o.cohortId || null,
      role: o.role || null, programmeIds: o.programmeIds || [], tokenHash: C.sha256(token), tokenEnc: keys.encrypt(token),
      status: 'sent', expiresAt: expiry(), batchId: o.batchId || null, previousInvitationId: o.previousId || null,
      invitedBy: ctx.user.id, createdAt: now(), history: [{ at: now(), action: o.previousId ? 'reinvited' : 'created', by: ctx.user.id }]
    });
    const msg = emailInvite(inv, 1);
    return { inv, msg };
  }

  function invView(inv) {
    const st = M.invitationStatus(inv);
    return {
      id: inv.id, kind: inv.kind, email: inv.email, status: st, programmeId: inv.programmeId, cohortId: inv.cohortId, role: inv.role,
      programmeName: inv.programmeId ? (store.byId('programmes', inv.programmeId) || {}).name : '',
      cohortName: inv.cohortId ? (store.byId('cohorts', inv.cohortId) || {}).name : '',
      expiresAt: inv.expiresAt, createdAt: inv.createdAt, invitedBy: M.userName(store, inv.invitedBy), batchId: inv.batchId,
      previousInvitationId: inv.previousInvitationId, history: inv.history, acceptedAt: inv.acceptedAt || null
    };
  }
  function invitationInScope(ctx, inv) {
    if (inv.kind === 'staff') return ctx.role === 'admin';
    return P.inPowerScope(ctx, inv.programmeId);
  }
  function getInvitation(ctx, id) {
    P.requirePower(ctx);
    const inv = store.byId('invitations', id);
    if (!inv || !invitationInScope(ctx, inv)) throw new HttpError(404, 'Invitation not found.');
    return inv;
  }
  function targetCohort(ctx, programmeId, cohortId) {
    P.requireProgrammeScope(ctx, programmeId);
    const c = M.cohortOf(store, cohortId);
    if (c.programmeId !== programmeId) throw new HttpError(400, 'That cohort belongs to a different programme.');
    if (!P.cohortWritable(c)) throw new HttpError(409, 'Invitations can only be issued for Planning or Active cohorts.');
    return c;
  }

  /* Classify each address before anything is sent. */
  function classify(emails, cohort) {
    const seen = new Set();
    return emails.map((raw) => {
      const email = L.normEmail(raw);
      const row = { input: String(raw).slice(0, 300), email };
      if (!L.validEmail(email)) return Object.assign(row, { outcome: 'Invalid Email', send: false, reason: 'Not a valid email address' });
      if (seen.has(email)) return Object.assign(row, { outcome: 'Duplicate in batch', send: false, reason: 'Listed more than once in this batch' });
      seen.add(email);
      const user = store.find('users', (u) => u.email === email);
      if (user && P.staffRoleOf(store, user.id)) return Object.assign(row, { outcome: 'Existing Account', send: false, reason: 'This is a staff account and cannot be enrolled' });
      if (user && M.activeEnrolment(store, user.id, cohort.id)) return Object.assign(row, { outcome: 'Already Enrolled', send: false, reason: 'Already actively enrolled in this cohort' });
      const pendingInv = store.find('invitations', (i) => i.email === email && i.cohortId === cohort.id && i.kind === 'intern' && M.invitationStatus(i) === 'sent');
      if (pendingInv) return Object.assign(row, { outcome: 'Already Invited', send: false, reason: 'An active invitation for this cohort already exists', invitationId: pendingInv.id });
      if (user && store.find('admissions', (a) => a.userId === user.id && a.cohortId === cohort.id && a.status === 'pending')) return Object.assign(row, { outcome: 'Already Invited', send: false, reason: 'Registered and waiting for an admission decision' });
      if (user) return Object.assign(row, { outcome: 'Existing Account', send: true, reason: 'Has an account: will accept by signing in' });
      return Object.assign(row, { outcome: 'New', send: true, reason: '' });
    });
  }
  function parseEmails(body) {
    const list = Array.isArray(body.emails) ? body.emails : String(body.emails || '').split(/[\s,;]+/);
    const out = list.map((s) => String(s).trim()).filter(Boolean);
    if (!out.length) throw new HttpError(400, 'Add at least one email address.');
    if (out.length > 500) throw new HttpError(400, 'A batch can hold up to 500 addresses.');
    return out;
  }

  r.post('/api/invitations/preview', ({ ctx, body }) => {
    const cohort = targetCohort(ctx, body.programmeId, body.cohortId);
    const rows = classify(parseEmails(body), cohort);
    return { rows, toSend: rows.filter((x) => x.send).length, skipped: rows.filter((x) => !x.send).length };
  });

  r.post('/api/invitations/batch', ({ ctx, body }) => {
    const cohort = targetCohort(ctx, body.programmeId, body.cohortId);
    const rows = classify(parseEmails(body), cohort);
    const batch = store.insert('invitationBatches', { id: newId('bat'), programmeId: cohort.programmeId, cohortId: cohort.id, createdBy: ctx.user.id, createdAt: now(),
      source: body.source === 'csv' ? 'csv' : rows.length > 1 ? 'pasted list' : 'individual', results: [] });
    rows.forEach((row) => {
      if (!row.send) { batch.results.push({ email: row.email || row.input, outcome: row.outcome, reason: row.reason, invitationId: row.invitationId || null }); return; }
      try {
        const { inv, msg } = issue(ctx, { email: row.email, programmeId: cohort.programmeId, cohortId: cohort.id, batchId: batch.id });
        batch.results.push({ email: row.email, invitationId: inv.id, outcome: msg.status === 'failed' ? 'Failed' : row.outcome === 'Existing Account' ? 'Existing Account' : 'Sent',
          reason: msg.status === 'failed' ? msg.error : row.reason });
        const existing = store.find('users', (u) => u.email === row.email);
        if (existing && msg.status !== 'failed') L.notify(store, existing.id, 'invitation', 'You were invited to ' + cohort.name + '. Check your invitation email to accept.', '/dashboard.html');
      } catch (e) { batch.results.push({ email: row.email, outcome: 'Failed', reason: 'Could not create the invitation' }); }
    });
    const counts = {}; batch.results.forEach((x) => { counts[x.outcome] = (counts[x.outcome] || 0) + 1; });
    L.audit(ctx, 'invitation.batch_issued', 'invitationBatch', batch.id, { programmeId: cohort.programmeId, cohortId: cohort.id, counts, total: rows.length });
    store.save();
    return batch;
  });

  r.post('/api/invitations/batches/:id/retry-failed', ({ ctx, params }) => {
    P.requirePower(ctx);
    const batch = store.byId('invitationBatches', params.id);
    if (!batch || !P.inPowerScope(ctx, batch.programmeId)) throw new HttpError(404, 'Batch not found.');
    let retried = 0;
    batch.results.filter((x) => x.outcome === 'Failed' && x.invitationId).forEach((x) => {
      const inv = store.byId('invitations', x.invitationId);
      if (!inv || inv.status !== 'failed') return;
      const attempt = inv.history.filter((h) => h.action === 'email_failed' || h.action === 'email_sent').length + 1;
      const msg = emailInvite(inv, attempt);
      retried++;
      x.outcome = msg.status === 'failed' ? 'Failed' : 'Sent'; x.reason = msg.status === 'failed' ? msg.error : 'Sent on retry';
    });
    L.audit(ctx, 'invitation.batch_retry', 'invitationBatch', batch.id, { programmeId: batch.programmeId, cohortId: batch.cohortId, retried });
    store.save();
    return Object.assign({}, batch, { retried });
  });

  r.get('/api/invitations/batches', ({ ctx }) => {
    P.requirePower(ctx);
    return store.filter('invitationBatches', (b) => P.inPowerScope(ctx, b.programmeId)).slice(-50).reverse()
      .map((b) => Object.assign({}, b, { createdByName: M.userName(store, b.createdBy), cohortName: (store.byId('cohorts', b.cohortId) || {}).name }));
  });

  r.get('/api/invitations', ({ ctx, query }) => {
    P.requirePower(ctx);
    return store.filter('invitations', (i) => invitationInScope(ctx, i))
      .filter((i) => (!query.cohortId || i.cohortId === query.cohortId) && (!query.programmeId || i.programmeId === query.programmeId))
      .map(invView).filter((i) => !query.status || i.status === query.status)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 500);
  });

  /* Copy Link: returns the existing active link. Does not change the token. */
  r.get('/api/invitations/:id/link', ({ ctx, params, req }) => {
    const inv = getInvitation(ctx, params.id);
    if (M.invitationStatus(inv) !== 'sent') throw new HttpError(409, 'Only an active invitation has a link to copy. Use Regenerate or Re-invite.');
    L.audit(ctx, 'invitation.link_copied', 'invitation', inv.id, { programmeId: inv.programmeId, cohortId: inv.cohortId });
    store.save();
    return { link: linkFor(keys.decrypt(inv.tokenEnc), req), expiresAt: inv.expiresAt };
  });

  r.post('/api/invitations/:id/regenerate', ({ ctx, body, params }) => {
    const inv = getInvitation(ctx, params.id);
    if (body.confirm !== true) throw new HttpError(400, 'Confirm that the current link will stop working.');
    const st = M.invitationStatus(inv);
    if (['sent', 'expired', 'failed'].indexOf(st) < 0) throw new HttpError(409, 'A ' + st + ' invitation cannot be regenerated.');
    const token = C.randomToken();
    inv.tokenHash = C.sha256(token); inv.tokenEnc = keys.encrypt(token); inv.expiresAt = expiry();
    inv.history.push({ at: now(), action: 'link_regenerated', by: ctx.user.id });
    const msg = emailInvite(inv, 1);
    L.audit(ctx, 'invitation.regenerated', 'invitation', inv.id, { programmeId: inv.programmeId, cohortId: inv.cohortId, previousStatus: st });
    store.save();
    return Object.assign(invView(inv), { emailStatus: msg.status });
  });

  r.post('/api/invitations/:id/revoke', ({ ctx, body, params }) => {
    const inv = getInvitation(ctx, params.id);
    const st = M.invitationStatus(inv);
    if (['sent', 'failed', 'expired'].indexOf(st) < 0) throw new HttpError(409, 'A ' + st + ' invitation cannot be revoked.');
    inv.status = 'revoked'; inv.revokedAt = now();
    inv.history.push({ at: now(), action: 'revoked', by: ctx.user.id, reason: L.str(body.reason, 300) });
    L.audit(ctx, 'invitation.revoked', 'invitation', inv.id, { programmeId: inv.programmeId, cohortId: inv.cohortId });
    store.save();
    return invView(inv);
  });

  r.post('/api/invitations/:id/reinvite', ({ ctx, params }) => {
    const old = getInvitation(ctx, params.id);
    const st = M.invitationStatus(old);
    if (['revoked', 'expired', 'failed'].indexOf(st) < 0) throw new HttpError(409, 'Only a revoked, expired or failed invitation can be re-issued.');
    if (old.kind === 'intern') targetCohort(ctx, old.programmeId, old.cohortId);
    if (store.find('invitations', (i) => i.email === old.email && i.cohortId === old.cohortId && i.kind === old.kind && M.invitationStatus(i) === 'sent'))
      throw new HttpError(409, 'An active invitation for this person already exists.');
    const { inv, msg } = issue(ctx, { kind: old.kind, email: old.email, programmeId: old.programmeId, cohortId: old.cohortId, role: old.role, programmeIds: old.programmeIds, previousId: old.id });
    old.history.push({ at: now(), action: 'superseded', by: ctx.user.id, next: inv.id });
    L.audit(ctx, 'invitation.reissued', 'invitation', inv.id, { programmeId: inv.programmeId, cohortId: inv.cohortId, previousInvitationId: old.id });
    store.save();
    return Object.assign(invView(inv), { emailStatus: msg.status });
  });

  r.post('/api/staff-invitations', ({ ctx, body }) => {
    P.requireAdmin(ctx);
    const email = L.normEmail(body.email);
    if (!L.validEmail(email)) throw new HttpError(400, 'Enter a valid email address.');
    const role = L.oneOf(body.role, P.STAFF, 'Role');
    const programmeIds = (Array.isArray(body.programmeIds) ? body.programmeIds : []).filter((id) => store.byId('programmes', id));
    if (role === 'coordinator' && !programmeIds.length) throw new HttpError(400, 'Choose at least one programme for a Coordinator.');
    const existing = store.find('users', (u) => u.email === email);
    if (existing) throw new HttpError(409, 'This person already has an account. Change their role under People instead.');
    if (store.find('invitations', (i) => i.email === email && i.kind === 'staff' && M.invitationStatus(i) === 'sent')) throw new HttpError(409, 'An active staff invitation already exists for this address.');
    const { inv, msg } = issue(ctx, { kind: 'staff', email, role, programmeIds });
    L.audit(ctx, 'staff.invited', 'invitation', inv.id, { role, programmeIds });
    store.save();
    return Object.assign(invView(inv), { emailStatus: msg.status });
  });

  /* Simulated outbox. Links are shown only to Power Users in scope. */
  r.get('/api/outbox', ({ ctx }) => {
    P.requirePower(ctx);
    return store.filter('outbox', () => true).filter((m) => {
      const inv = m.invitationId && store.byId('invitations', m.invitationId);
      return inv ? invitationInScope(ctx, inv) : ctx.role === 'admin';
    }).slice(-200).reverse().map((m) => {
      const inv = m.invitationId && store.byId('invitations', m.invitationId);
      return Object.assign({}, m, { invitationStatus: inv ? M.invitationStatus(inv) : null, bodyText: m.body.replace(LINK, '[personal invitation link: use Copy Link]') });
    });
  });

  /* ---------------- admissions ---------------- */
  function admView(a) {
    const u = store.byId('users', a.userId);
    return {
      id: a.id, status: a.status, userId: a.userId, name: u ? u.name : '', email: u ? u.email : '', emailVerified: !!(u && u.emailVerified),
      programmeId: a.programmeId, programmeName: (store.byId('programmes', a.programmeId) || {}).name,
      cohortId: a.cohortId, cohortName: (store.byId('cohorts', a.cohortId) || {}).name,
      placementCohortId: a.placementCohortId || null, placementCohortName: a.placementCohortId ? (store.byId('cohorts', a.placementCohortId) || {}).name : '',
      registeredAt: a.registeredAt, decidedAt: a.decidedAt || null, decidedBy: a.decidedBy ? M.userName(store, a.decidedBy) : '', reason: a.reason || '',
      source: a.source || 'invitation', history: a.history,
      otherEnrolments: store.filter('enrolments', (e) => e.userId === a.userId).map((e) => ({ cohortName: (store.byId('cohorts', e.cohortId) || {}).name, programmeName: (store.byId('programmes', e.programmeId) || {}).name, status: e.status }))
    };
  }
  r.get('/api/admissions', ({ ctx, query }) => {
    P.requirePower(ctx);
    return store.filter('admissions', (a) => P.inPowerScope(ctx, a.programmeId))
      .filter((a) => (!query.status || a.status === query.status) && (!query.programmeId || a.programmeId === query.programmeId) && (!query.cohortId || a.cohortId === query.cohortId))
      .filter((a) => (!query.from || a.registeredAt.slice(0, 10) >= query.from) && (!query.to || a.registeredAt.slice(0, 10) <= query.to))
      .sort((a, b) => (a.registeredAt < b.registeredAt ? 1 : -1)).map(admView);
  });

  function check(ctx, item, action, reason) {
    const a = store.byId('admissions', item.id);
    const base = { id: item.id, name: '', email: '' };
    if (!a || !P.inPowerScope(ctx, a.programmeId)) return Object.assign(base, { category: 'rejected', reason: 'Not found or outside your scope' });
    const u = store.byId('users', a.userId);
    Object.assign(base, { name: u ? u.name : '', email: u ? u.email : '' });
    if (a.status !== 'pending') return Object.assign(base, { category: 'skipped', reason: 'Already ' + a.status });
    if (!u || u.status === 'disabled') return Object.assign(base, { category: 'rejected', reason: 'The account is disabled' });
    if (action === 'reject') {
      if (!reason) return Object.assign(base, { category: 'needs_information', reason: 'A reason is required to reject' });
      return Object.assign(base, { category: 'eligible', reason: '' });
    }
    if (!u.emailVerified) return Object.assign(base, { category: 'needs_information', reason: 'Email address not verified' });
    const cohortId = item.cohortId || a.cohortId;
    const cohort = store.byId('cohorts', cohortId);
    if (!cohort) return Object.assign(base, { category: 'needs_information', reason: 'Choose a cohort' });
    if (cohort.programmeId !== a.programmeId) return Object.assign(base, { category: 'needs_information', reason: 'The chosen cohort is not in ' + ((store.byId('programmes', a.programmeId) || {}).name || 'this programme') });
    if (!P.cohortWritable(cohort)) return Object.assign(base, { category: 'needs_information', reason: cohort.name + ' is ' + cohort.status + ' (choose a Planning or Active cohort)' });
    if (M.activeEnrolment(store, a.userId, cohort.id)) return Object.assign(base, { category: 'skipped', reason: 'Already actively enrolled in ' + cohort.name });
    return Object.assign(base, { category: 'eligible', reason: cohortId !== a.cohortId ? 'Placement changes to ' + cohort.name : '', cohortId, cohortName: cohort.name });
  }
  function items(body) {
    const list = Array.isArray(body.items) ? body.items : [];
    if (!list.length) throw new HttpError(400, 'Select at least one applicant.');
    if (list.length > 500) throw new HttpError(400, 'Process up to 500 applicants at a time.');
    return list;
  }

  r.post('/api/admissions/preflight', ({ ctx, body }) => {
    P.requirePower(ctx);
    const action = L.oneOf(body.action, ['approve', 'reject'], 'Action');
    const reason = L.str(body.reason, 1000);
    const rows = items(body).map((it) => check(ctx, it, action, reason));
    const counts = {}; rows.forEach((x) => { counts[x.category] = (counts[x.category] || 0) + 1; });
    return { action, rows, counts };
  });

  r.post('/api/admissions/decide', ({ ctx, body }) => {
    P.requirePower(ctx);
    const action = L.oneOf(body.action, ['approve', 'reject'], 'Action');
    const reason = L.str(body.reason, 1000);
    const results = items(body).map((it) => {
      const c = check(ctx, it, action, reason);
      if (c.category !== 'eligible') return Object.assign(c, { outcome: c.category === 'rejected' ? 'rejected' : 'skipped' });
      const a = store.byId('admissions', it.id);
      try {
        if (action === 'approve') {
          const e = M.createEnrolment(store, { userId: a.userId, cohortId: c.cohortId, admissionId: a.id });
          a.status = 'approved'; a.placementCohortId = c.cohortId; a.decidedBy = ctx.user.id; a.decidedAt = now(); a.reason = reason;
          a.history.push({ at: now(), status: 'approved', by: ctx.user.id, placementCohortId: c.cohortId, note: reason });
          L.audit(ctx, 'admission.approved', 'admission', a.id, { programmeId: a.programmeId, cohortId: c.cohortId, originalCohortId: a.cohortId, placementChanged: c.cohortId !== a.cohortId, enrolmentId: e.id, userId: a.userId });
          L.notify(store, a.userId, 'admission', 'Your admission was approved. You are enrolled in ' + c.cohortName + '.', '/dashboard.html');
        } else {
          a.status = 'rejected'; a.decidedBy = ctx.user.id; a.decidedAt = now(); a.reason = reason;
          a.history.push({ at: now(), status: 'rejected', by: ctx.user.id, note: reason });
          L.audit(ctx, 'admission.rejected', 'admission', a.id, { programmeId: a.programmeId, cohortId: a.cohortId, userId: a.userId, reason });
          L.notify(store, a.userId, 'admission', 'Your admission request was not approved.', '/dashboard.html');
        }
        return Object.assign(c, { outcome: 'success' });
      } catch (e) {
        return Object.assign(c, { outcome: 'failed', reason: e.message });
      }
    });
    const counts = {}; results.forEach((x) => { counts[x.outcome] = (counts[x.outcome] || 0) + 1; });
    L.audit(ctx, 'admission.bulk_' + action, 'admissionBatch', null, { counts, total: results.length });
    store.save();
    return { action, results, counts };
  });

  r.post('/api/admissions/:id/status', ({ ctx, body, params }) => {
    P.requirePower(ctx);
    const a = store.byId('admissions', params.id);
    if (!a || !P.inPowerScope(ctx, a.programmeId)) throw new HttpError(404, 'Admission not found.');
    const to = L.oneOf(body.status, ['suspended', 'approved'], 'Status');
    const ok = (a.status === 'approved' && to === 'suspended') || (a.status === 'suspended' && to === 'approved');
    if (!ok) throw new HttpError(409, 'A ' + a.status + ' admission cannot become ' + to + '.');
    const reason = L.required(body.reason, 'Reason', 1000);
    const enr = store.find('enrolments', (e) => e.admissionId === a.id);
    if (enr && to === 'suspended' && enr.status === 'active') enr.status = 'suspended';
    if (enr && to === 'approved' && enr.status === 'suspended') {
      if (M.activeEnrolment(store, enr.userId, enr.cohortId)) throw new HttpError(409, 'Another active enrolment in this cohort exists.');
      enr.status = 'active';
    }
    const from = a.status; a.status = to;
    a.history.push({ at: now(), status: to, by: ctx.user.id, note: reason });
    L.audit(ctx, to === 'suspended' ? 'admission.suspended' : 'admission.reinstated', 'admission', a.id, { programmeId: a.programmeId, cohortId: a.placementCohortId || a.cohortId, from, to, reason });
    L.notify(store, a.userId, 'admission', to === 'suspended' ? 'Your internship access was suspended.' : 'Your internship access was restored.', '/dashboard.html');
    store.save();
    return admView(a);
  });

  /* What the applicant sees about their own admissions. */
  r.get('/api/me/admissions', ({ ctx }) => {
    P.requireUser(ctx);
    return store.filter('admissions', (a) => a.userId === ctx.user.id).map((a) => {
      const v = admView(a); delete v.history; delete v.otherEnrolments; delete v.decidedBy; return v;
    });
  });
};
