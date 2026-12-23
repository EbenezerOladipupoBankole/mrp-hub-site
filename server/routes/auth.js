'use strict';
/* Sign-in, sessions, invitation acceptance, demo role switcher and reset. */
const fs = require('node:fs');
const path = require('node:path');
const { newId, now } = require('../store');
const C = require('../crypto');
const P = require('../policy');
const L = require('../lib');
const M = require('../model');
const { HttpError } = P;

module.exports = function (r, deps) {
  const { store, cfg } = deps;
  const attempts = new Map();

  function startSession(res, userId, demo) {
    const sid = C.randomToken();
    store.insert('sessions', { id: C.sha256(sid), userId, createdAt: now(), demo: !!demo,
      expiresAt: new Date(Date.now() + cfg.sessionHours * 3600e3).toISOString() });
    res.setHeader('Set-Cookie', 'hub_sid=' + sid + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + cfg.sessionHours * 3600 + (cfg.secureCookies ? '; Secure' : ''));
  }
  function endSession(req, res) {
    const sid = require('../http').parseCookies(req).hub_sid;
    if (sid) store.remove('sessions', (s) => s.id === C.sha256(sid));
    res.setHeader('Set-Cookie', 'hub_sid=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
  }

  function sessionInfo(ctx) {
    const s = store.db.settings;
    const base = { demoMode: cfg.demoMode, organisationName: s.organisationName, emailMode: s.emailMode };
    if (!ctx.user) return Object.assign(base, { user: null });
    const u = ctx.user;
    return Object.assign(base, {
      user: L.publicUser(u), role: ctx.role,
      programmeIds: P.isPower(ctx.role) ? P.powerProgrammeIds(ctx) : undefined,
      canStaff: P.isPower(ctx.role) ? P.canStaff(ctx) : false,
      unread: store.filter('notifications', (n) => n.userId === u.id && !n.readAt).length,
      pendingAdmissions: store.filter('admissions', (a) => a.userId === u.id && a.status === 'pending').length,
      activeEnrolments: store.filter('enrolments', (e) => e.userId === u.id && e.status === 'active').length
    });
  }

  r.get('/api/session', ({ ctx }) => sessionInfo(ctx));

  r.post('/api/auth/login', ({ ctx, body, req, res }) => {
    const email = L.normEmail(body.email), key = email;
    const a = attempts.get(key) || { n: 0, until: 0 };
    if (a.until > Date.now()) throw new HttpError(429, 'Too many attempts. Please wait 15 minutes and try again.');
    const u = store.find('users', (x) => x.email === email);
    if (!u || !C.verifyPassword(body.password || '', u.passwordHash) || !P.accountUsable(cfg, u)) {
      a.n += 1; if (a.n >= 8) { a.until = Date.now() + 15 * 60e3; a.n = 0; }
      attempts.set(key, a);
      throw new HttpError(401, 'Email or password is incorrect.');
    }
    attempts.delete(key);
    endSession(req, res);
    startSession(res, u.id, false);
    u.lastSignInAt = now();
    store.save();
    return sessionInfo(P.context(store, u));
  });

  r.post('/api/auth/logout', ({ req, res }) => { endSession(req, res); store.save(); return { ok: true }; });

  r.post('/api/auth/password', ({ ctx, body }) => {
    P.requireUser(ctx);
    if (!C.verifyPassword(body.current || '', ctx.user.passwordHash)) throw new HttpError(400, 'Your current password is incorrect.');
    if (String(body.next || '').length < 8) throw new HttpError(400, 'Choose a new password of at least 8 characters.');
    ctx.user.passwordHash = C.hashPassword(body.next);
    L.audit(ctx, 'account.password_changed', 'user', ctx.user.id);
    store.save();
    return { ok: true };
  });

  /* ---------------- invitations (public side) ---------------- */
  function invitationByToken(token) {
    const t = String(token || '');
    if (t.length < 20 || t.length > 100) return null;
    return store.find('invitations', (i) => i.tokenHash === C.sha256(t));
  }

  r.get('/api/invitations/lookup', ({ ctx, query }) => {
    const inv = invitationByToken(query.token);
    if (!inv) throw new HttpError(404, 'This invitation link is not valid. Ask the Internship team for a new one.');
    const status = M.invitationStatus(inv);
    const prog = store.byId('programmes', inv.programmeId), cohort = store.byId('cohorts', inv.cohortId);
    return {
      status, kind: inv.kind, email: inv.email, expiresAt: inv.expiresAt,
      programme: prog ? { name: prog.name, slug: prog.slug } : null,
      cohort: cohort ? { name: cohort.name, startDate: cohort.startDate } : null,
      role: inv.kind === 'staff' ? inv.role : undefined,
      accountExists: !!store.find('users', (u) => u.email === inv.email),
      signedInAs: ctx.user ? ctx.user.email : null
    };
  });

  r.post('/api/invitations/accept', ({ ctx, body, req, res }) => {
    const inv = invitationByToken(body.token);
    if (!inv) throw new HttpError(404, 'This invitation link is not valid.');
    const status = M.invitationStatus(inv);
    if (status === 'accepted') throw new HttpError(409, 'This invitation has already been used.');
    if (status === 'revoked') throw new HttpError(410, 'This invitation was withdrawn. Ask the Internship team for a new one.');
    if (status === 'expired') throw new HttpError(410, 'This invitation has expired. Ask the Internship team to send a new one.');
    if (status !== 'sent') throw new HttpError(409, 'This invitation cannot be used.');

    let user = store.find('users', (u) => u.email === inv.email), created = false;
    // Every check comes before the first change, so a refused acceptance never uses up the link.
    if (user) {
      // Existing account: must be signed in as the invited address.
      if (!ctx.user || ctx.user.id !== user.id) throw new HttpError(409, 'An account already exists for ' + inv.email + '. Sign in with it, then open this link again.', { needSignIn: true });
      if (inv.kind === 'staff' && P.staffRoleOf(store, user.id)) throw new HttpError(409, 'This account already has a staff role.');
      if (inv.kind !== 'staff' && M.activeEnrolment(store, user.id, inv.cohortId)) throw new HttpError(409, 'You are already enrolled in this cohort.');
    } else {
      if (ctx.user) throw new HttpError(409, 'You are signed in as ' + ctx.user.email + ', but this invitation is for ' + inv.email + '. Sign out first.');
      const name = L.required(body.name, 'Full name', 120);
      if (String(body.password || '').length < 8) throw new HttpError(400, 'Choose a password of at least 8 characters.');
      // Opening a link delivered to the address proves control of it, so the email counts as verified.
      user = store.insert('users', { id: newId('usr'), name, email: inv.email, emailVerified: true, passwordHash: C.hashPassword(body.password),
        status: 'active', createdAt: now(), demo: false });
      created = true;
    }
    const actx = P.context(store, user);
    inv.status = 'accepted'; inv.acceptedAt = now(); inv.acceptedBy = user.id;
    inv.history.push({ at: now(), action: 'accepted', by: user.id });

    let admission = null;
    if (inv.kind === 'staff') {
      store.insert('staffRoles', { id: newId('srl'), userId: user.id, role: inv.role, programmeIds: inv.programmeIds || [], createdAt: now(), createdBy: inv.invitedBy });
      L.audit(actx, 'staff.role_granted_by_invitation', 'user', user.id, { role: inv.role, invitationId: inv.id });
    } else {
      admission = store.insert('admissions', {
        id: newId('adm'), userId: user.id, invitationId: inv.id, programmeId: inv.programmeId, cohortId: inv.cohortId,
        status: 'pending', registeredAt: now(), history: [{ at: now(), status: 'pending', by: user.id, note: created ? 'Registered from invitation' : 'Accepted invitation with existing account' }]
      });
      L.audit(actx, 'admission.registered', 'admission', admission.id, { programmeId: inv.programmeId, cohortId: inv.cohortId, invitationId: inv.id });
      // Tell the Power Users responsible for this programme.
      store.filter('staffRoles', (s) => !s.revokedAt && P.POWER.indexOf(s.role) >= 0)
        .filter((s) => s.role !== 'coordinator' || (s.programmeIds || []).indexOf(inv.programmeId) >= 0)
        .forEach((s) => L.notify(store, s.userId, 'admission', user.name + ' registered and is waiting for an admission decision.', '/admissions.html#queue'));
    }
    if (created) { startSession(res, user.id, false); }
    store.save();
    return { ok: true, admissionId: admission && admission.id, kind: inv.kind, session: sessionInfo(actx) };
  });

  /* Applicant withdraws their own pending admission. */
  r.post('/api/admissions/:id/withdraw', ({ ctx, params }) => {
    P.requireUser(ctx);
    const a = store.byId('admissions', params.id);
    if (!a || a.userId !== ctx.user.id) throw new HttpError(404, 'Admission not found.');
    if (a.status !== 'pending') throw new HttpError(409, 'Only a pending admission can be withdrawn.');
    a.status = 'withdrawn'; a.history.push({ at: now(), status: 'withdrawn', by: ctx.user.id });
    L.audit(ctx, 'admission.withdrawn', 'admission', a.id, { programmeId: a.programmeId, cohortId: a.cohortId });
    store.save();
    return { ok: true };
  });

  /* ---------------- demo mode only ---------------- */
  function requireDemo() { if (!cfg.demoMode) throw new HttpError(404, 'Not available.'); }

  r.get('/api/demo/accounts', () => {
    requireDemo();
    return store.filter('users', (u) => u.demo && u.demoLogin).map((u) => {
      const ctx = P.context(store, u);
      return { id: u.id, name: u.name, email: u.email, role: ctx.role, label: u.demoLogin };
    });
  });

  r.post('/api/demo/switch', ({ ctx, body, req, res }) => {
    requireDemo();
    const u = store.byId('users', body.userId);
    if (!u || !u.demo) throw new HttpError(400, 'Only fictional demo accounts can be used with the role switcher.');
    endSession(req, res);
    startSession(res, u.id, true);
    const nctx = P.context(store, u);
    L.audit(nctx, 'demo.role_switch', 'user', u.id, { from: ctx.user ? ctx.user.id : null });
    store.save();
    return sessionInfo(nctx);
  });

  r.post('/api/demo/reset', ({ ctx, res }) => {
    requireDemo();
    P.requireAdmin(ctx);
    deps.seed.run(store, { demoMode: true, keys: deps.keys });
    store.db.settings = Object.assign({}, require('../config').DEFAULT_SETTINGS);
    store.save();
    for (const f of fs.readdirSync(deps.filesDir)) fs.rmSync(path.join(deps.filesDir, f), { force: true });
    res.setHeader('Set-Cookie', 'hub_sid=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
    return { ok: true };
  });
};
