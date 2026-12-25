'use strict';
/* Attendance, scoped roster overview, reports, notifications, audit log, people and staff roles. */
const { newId, now } = require('../store');
const P = require('../policy');
const L = require('../lib');
const M = require('../model');
const { HttpError } = P;

function median(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function pct(n, d) { return d ? Math.round(100 * n / d) : null; }

module.exports = function (r, deps) {
  const { store } = deps;

  /* ---------------- attendance ---------------- */
  function attendanceStats(internId, cohortId) {
    const rows = store.filter('attendance', (a) => a.internId === internId && a.cohortId === cohortId && a.status !== 'excused');
    const present = rows.filter((a) => a.status === 'present').length;
    return { present, counted: rows.length, pct: pct(present, rows.length) };
  }

  r.get('/api/attendance', ({ ctx, query }) => {
    P.requireUser(ctx);
    const cohort = M.visibleCohort(ctx, query.cohortId);
    const date = L.isoDate(query.date, 'Date');
    const course = store.byId('courses', query.courseId);
    if (!course || course.programmeId !== cohort.programmeId) throw new HttpError(400, 'Choose a course from this cohort.');
    const interns = store.filter('enrolments', (e) => e.cohortId === cohort.id && (e.status === 'active' || e.status === 'completed'))
      .filter((e) => P.canSeeInternInCohort(ctx, e.userId, cohort.id, course.id) && e.userId !== ctx.user.id);
    return {
      cohortId: cohort.id, courseId: course.id, date, writable: P.cohortWritable(cohort),
      rows: interns.map((e) => {
        const rec = store.find('attendance', (a) => a.cohortId === cohort.id && a.courseId === course.id && a.internId === e.userId && a.date === date);
        return { internId: e.userId, name: M.userName(store, e.userId), status: rec ? rec.status : '', canRecord: P.canRecordAttendance(ctx, cohort, course.id, e.userId),
          recordedBy: rec ? M.userName(store, rec.recordedBy) : '', stats: attendanceStats(e.userId, cohort.id) };
      })
    };
  });

  r.put('/api/attendance', ({ ctx, body }) => {
    P.requireUser(ctx);
    const cohort = M.visibleCohort(ctx, body.cohortId);
    const date = L.isoDate(body.date, 'Date'); if (!date) throw new HttpError(400, 'Choose a session date.');
    const course = store.byId('courses', body.courseId);
    if (!course || course.programmeId !== cohort.programmeId) throw new HttpError(400, 'Choose a course from this cohort.');
    const entries = Array.isArray(body.entries) ? body.entries.slice(0, 500) : [];
    entries.forEach((x) => {
      L.oneOf(x.status, ['present', 'absent', 'excused', ''], 'Attendance');
      if (!M.activeEnrolment(store, x.internId, cohort.id)) throw new HttpError(400, 'Attendance can only be recorded for interns enrolled in this cohort.');
      if (!P.canRecordAttendance(ctx, cohort, course.id, x.internId)) throw new HttpError(403, 'You cannot record attendance for one or more of these interns (scope or read-only cohort).');
    });
    let n = 0;
    entries.forEach((x) => {
      const rec = store.find('attendance', (a) => a.cohortId === cohort.id && a.courseId === course.id && a.internId === x.internId && a.date === date);
      if (!x.status) { if (rec) { store.remove('attendance', (a) => a === rec); n++; } return; }
      if (rec && rec.status === x.status) return;
      if (rec) Object.assign(rec, { status: x.status, recordedBy: ctx.user.id, recordedAt: now() });
      else store.insert('attendance', { id: newId('att'), cohortId: cohort.id, programmeId: cohort.programmeId, courseId: course.id, internId: x.internId, date, status: x.status, recordedBy: ctx.user.id, recordedAt: now() });
      n++;
    });
    if (n) L.audit(ctx, 'attendance.recorded', 'cohort', cohort.id, { programmeId: cohort.programmeId, cohortId: cohort.id, courseId: course.id, date, changed: n });
    store.save();
    return { ok: true, changed: n };
  });

  r.get('/api/me/attendance', ({ ctx, query }) => {
    P.requireUser(ctx);
    const e = store.byId('enrolments', query.enrolmentId);
    if (!e || e.userId !== ctx.user.id) throw new HttpError(404, 'Enrolment not found.');
    if (e.status === 'suspended') throw new HttpError(403, 'Your access to this internship is suspended. Contact your Coordinator.');
    return { stats: attendanceStats(ctx.user.id, e.cohortId),
      rows: store.filter('attendance', (a) => a.internId === ctx.user.id && a.cohortId === e.cohortId).sort((a, b) => (a.date < b.date ? 1 : -1))
        .map((a) => ({ date: a.date, courseName: M.courseName(store, a.courseId), status: a.status })) };
  });

  function followUpReasons(att, overdue, revision) {
    const threshold = store.db.settings.attendanceFollowUpBelow, reasons = []; // 0 = never flag on attendance
    if (att.pct !== null && att.pct < threshold) reasons.push('Attendance ' + att.pct + '%');
    if (overdue >= 2) reasons.push(overdue + ' overdue assignments');
    if (revision) reasons.push(revision + ' revision required');
    return reasons;
  }

  /* ---------------- scoped overview (TA workspace, instructor, power) ---------------- */
  r.get('/api/overview', ({ ctx, query }) => {
    P.requireUser(ctx);
    if (!P.isStaff(ctx.role)) throw new HttpError(403, 'Staff only.');
    const threshold = store.db.settings.attendanceFollowUpBelow;
    const status = query.cohortStatus && query.cohortStatus !== 'all' ? query.cohortStatus : null;
    const cohorts = P.visibleCohortIds(ctx).map((id) => store.byId('cohorts', id)).filter(Boolean)
      .filter((c) => (!status || c.status === status) && (!query.cohortId || c.id === query.cohortId));
    const tas = P.taPairs(ctx), ins = P.instructorPairs(ctx), today = now().slice(0, 10);
    const rows = [];
    cohorts.forEach((c) => {
      const myCourses = ctx.role === 'instructor' ? Array.from(ins).filter((p) => p.startsWith(c.id + '|')).map((p) => p.split('|')[1]) : null;
      store.filter('enrolments', (e) => e.cohortId === c.id).forEach((e) => {
        if (ctx.role === 'ta' && !tas.has(c.id + '|' + e.userId)) return;
        const subs = store.filter('submissions', (s) => s.enrolmentId === e.id && (!myCourses || myCourses.indexOf(s.courseId) >= 0));
        const published = store.filter('assignments', (a) => a.cohortId === c.id && a.status === 'published' && (!myCourses || myCourses.indexOf(a.courseId) >= 0));
        const overdue = published.filter((a) => a.published.dueDate && a.published.dueDate < today && !subs.some((s) => s.assignmentId === a.id)).length;
        const att = attendanceStats(e.userId, c.id);
        const revision = subs.filter((s) => s.officialStatus === 'revision_required').length;
        const reasons = followUpReasons(att, overdue, revision);
        const ta = store.find('taAssignments', (t) => t.cohortId === c.id && t.internId === e.userId && t.status === 'active');
        rows.push({ internId: e.userId, name: M.userName(store, e.userId), enrolmentStatus: e.status, cohortId: c.id, cohortName: c.name, cohortStatus: c.status,
          programmeName: (store.byId('programmes', c.programmeId) || {}).name, readOnly: !P.cohortWritable(c), taName: ta ? M.userName(store, ta.taId) : '',
          attendancePct: att.pct, submissions: subs.length, awaitingTa: subs.filter((s) => s.taStatus === 'pending').length,
          awaitingDecision: subs.filter((s) => s.instructorDecision === 'pending').length, overdue, followUp: reasons });
      });
    });
    return { threshold, rows: rows.sort((a, b) => a.cohortName.localeCompare(b.cohortName) || a.name.localeCompare(b.name)) };
  });

  /* ---------------- operations tracker (Power Users, one cohort, pseudonymous) ---------------- */
  r.get('/api/operations', ({ ctx, query }) => {
    P.requirePower(ctx);
    const c = M.visibleCohort(ctx, query.cohortId), prog = store.byId('programmes', c.programmeId), cur = store.byId('curricula', c.curriculumId);
    const weeks = cur ? (cur.weeks || []).length : 0, metrics = prog.metrics || {}, today = now().slice(0, 10), certNames = metrics.certifications ? prog.certifications || [] : [];
    const published = store.filter('assignments', (a) => a.cohortId === c.id && a.status === 'published').sort((a, b) => a.published.week - b.published.week);
    const tas = {}, assignments = [], hours = [];
    const interns = store.filter('enrolments', (e) => e.cohortId === c.id && (e.status === 'active' || e.status === 'completed')).map((e, i) => {
      const id = 'Intern ' + String(i + 1).padStart(2, '0'), data = (store.byId('progress', e.id) || { data: {} }).data, modules = data.modules || {};
      const t = store.find('taAssignments', (x) => x.cohortId === c.id && x.internId === e.userId && x.status === 'active');
      const taId = t ? t.taId : '', taName = t ? M.userName(store, t.taId) : 'Unassigned';
      if (t) tas[taId] = taName;
      const latest = {};
      store.filter('submissions', (s) => s.enrolmentId === e.id).forEach((s) => {
        if (!latest[s.assignmentId] || latest[s.assignmentId].attempt < s.attempt) latest[s.assignmentId] = s;
        const rv = store.filter('reviews', (x) => x.submissionId === s.id).sort((x, y) => (x.createdAt < y.createdAt ? -1 : 1))[0];
        if (rv) hours.push({ taId, courseId: s.courseId, h: (Date.parse(rv.createdAt) - Date.parse(s.submittedAt)) / 3600e3 });
      });
      let overdue = 0, revision = 0, submitted = 0;
      published.forEach((a) => {
        const s = latest[a.id], due = a.published.dueDate, isDue = !!due && due < today;
        if (s) { submitted++; if (s.officialStatus === 'revision_required') revision++; } else if (isDue) overdue++; else return;
        assignments.push({ intern: id, taId, taName, courseId: a.courseId, course: M.courseName(store, a.courseId), task: a.published.title, isDue,
          onTime: !!(s && due && s.submittedAt.slice(0, 10) <= due), submittedAt: s ? s.submittedAt : '', status: s ? s.officialStatus : 'overdue' });
      });
      let best = 0, total = 0;
      Object.values(modules).forEach((m) => { if (m.quiz && m.quiz.total) { best += m.quiz.best; total += m.quiz.total; } });
      const att = attendanceStats(e.userId, c.id), done = Array.from({ length: weeks }, (_, w) => !!(modules[w + 1] || {}).complete);
      return { id, taId, taName, attendance: att.pct, submitted, modules: done.filter(Boolean).length, weekCompletion: done, quiz: pct(best, total),
        followUp: followUpReasons(att, overdue, revision), certs: certNames.map((n) => (data.certs || {})[n] === 'Passed'), wpm: metrics.typingWpm ? data.wpm || [] : [] };
    });
    return { cohort: M.cohortSummary(store, c), weeks, certifications: certNames, tests: metrics.milestoneTests ? prog.tests || [] : [], typing: !!metrics.typingWpm,
      courses: store.filter('courses', (x) => x.programmeId === c.programmeId && x.status !== 'retired').map((x) => ({ id: x.id, name: x.name })),
      tas: Object.keys(tas).map((id) => ({ id, name: tas[id] })), interns, assignments, reviewHours: hours, generatedAt: now() };
  });

  /* ---------------- reports (Power Users, scoped) ---------------- */
  r.get('/api/reports', ({ ctx, query }) => {
    P.requirePower(ctx);
    if (query.programmeId) P.requireProgrammeScope(ctx, query.programmeId);
    const progIds = store.filter('programmes', (p) => P.inPowerScope(ctx, p.id) && (!query.programmeId || p.id === query.programmeId)).map((p) => p.id);
    let cohorts = store.filter('cohorts', (c) => progIds.indexOf(c.programmeId) >= 0);
    if (query.cohortId) { cohorts = cohorts.filter((c) => c.id === query.cohortId); if (!cohorts.length) throw new HttpError(404, 'Cohort not found.'); }
    const cohortIds = cohorts.map((c) => c.id), inC = (x) => cohortIds.indexOf(x.cohortId) >= 0;
    const today = now().slice(0, 10);
    const count = (list, key) => list.reduce((o, x) => { o[x[key]] = (o[x[key]] || 0) + 1; return o; }, {});

    const invitations = store.filter('invitations', (i) => i.kind === 'intern' && inC(i)).map((i) => ({ status: M.invitationStatus(i) }));
    const admissions = store.filter('admissions', (a) => inC(a) || cohortIds.indexOf(a.placementCohortId) >= 0);
    const enrolments = store.filter('enrolments', inC);
    const subs = store.filter('submissions', inC);
    const reviews = store.filter('reviews', (x) => subs.some((s) => s.id === x.submissionId));
    const firstBy = (role) => {
      const hrs = [];
      subs.forEach((s) => { const rv = reviews.filter((x) => x.submissionId === s.id && x.role === role).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))[0];
        if (rv) hrs.push((Date.parse(rv.createdAt) - Date.parse(s.submittedAt)) / 3600e3); });
      const m = median(hrs); return { medianHours: m === null ? null : Math.round(m * 10) / 10, reviewed: hrs.length };
    };
    const attendance = store.filter('attendance', inC);
    const att = attendance.filter((a) => a.status !== 'excused');
    const onTimeBase = subs.filter((s) => s.attempt === 1).map((s) => { const a = store.byId('assignments', s.assignmentId); return a && a.published && a.published.dueDate ? s.submittedAt.slice(0, 10) <= a.published.dueDate : null; }).filter((x) => x !== null);

    const perCohort = cohorts.map((c) => {
      const prog = store.byId('programmes', c.programmeId), cur = store.byId('curricula', c.curriculumId), weeks = cur ? (cur.weeks || []).length : 0;
      const ens = enrolments.filter((e) => e.cohortId === c.id), cs = subs.filter((s) => s.cohortId === c.id);
      const ca = att.filter((a) => a.cohortId === c.id);
      const prog2 = store.filter('progress', (p) => p.cohortId === c.id);
      const modulePcts = prog2.map((p) => pct(Object.values(p.data.modules || {}).filter((m) => m.complete).length, weeks)).filter((x) => x !== null);
      const quiz = []; prog2.forEach((p) => Object.values(p.data.modules || {}).forEach((m) => { if (m.quiz && m.quiz.total) quiz.push(100 * m.quiz.best / m.quiz.total); }));
      const wpm = []; prog2.forEach((p) => (p.data.wpm || []).forEach((w) => wpm.push(w.wpm)));
      const metrics = prog.metrics || {};
      const row = { cohortId: c.id, cohortName: c.name, programmeName: prog.name, status: c.status, startDate: c.startDate, endDate: c.endDate,
        activeInterns: ens.filter((e) => e.status === 'active').length, completed: ens.filter((e) => e.status === 'completed').length, withdrawn: ens.filter((e) => e.status === 'withdrawn').length,
        submissions: cs.length, accepted: cs.filter((s) => s.officialStatus === 'accepted').length, awaitingDecision: cs.filter((s) => s.instructorDecision === 'pending').length,
        attendancePct: pct(ca.filter((a) => a.status === 'present').length, ca.length) };
      if (metrics.modules) row.moduleCompletionPct = modulePcts.length ? Math.round(modulePcts.reduce((a, b) => a + b, 0) / modulePcts.length) : null;
      if (metrics.quizzes) row.quizAveragePct = quiz.length ? Math.round(quiz.reduce((a, b) => a + b, 0) / quiz.length) : null;
      if (metrics.typingWpm) row.typingMedianWpm = median(wpm);
      if (metrics.certifications) row.certificationsEarned = prog2.reduce((n, p) => n + Object.values(p.data.certs || {}).filter((v) => v === 'Passed').length, 0);
      return row;
    });

    return {
      scope: { programmes: progIds.map((id) => (store.byId('programmes', id) || {}).name), cohortCount: cohorts.length, generatedAt: now() },
      cohortStatus: count(cohorts, 'status'),
      pipeline: { invitations: count(invitations, 'status'), admissions: count(admissions, 'status') },
      enrolment: count(enrolments, 'status'),
      submissions: { total: subs.length, byOfficialStatus: count(subs, 'officialStatus'), awaitingTa: subs.filter((s) => s.taStatus === 'pending').length,
        onTimePct: pct(onTimeBase.filter(Boolean).length, onTimeBase.length) },
      turnaround: { ta: firstBy('ta'), instructor: firstBy('instructor') },
      attendance: { recorded: attendance.length, presentPct: pct(att.filter((a) => a.status === 'present').length, att.length) },
      completion: { completed: enrolments.filter((e) => e.status === 'completed').length, ended: enrolments.filter((e) => e.status !== 'active').length },
      perCohort
    };
  });

  /* ---------------- notifications ---------------- */
  r.get('/api/notifications', ({ ctx }) => {
    P.requireUser(ctx);
    return store.filter('notifications', (n) => n.userId === ctx.user.id).slice(-100).reverse();
  });
  r.post('/api/notifications/read', ({ ctx, body }) => {
    P.requireUser(ctx);
    const ids = Array.isArray(body.ids) ? body.ids : null;
    store.filter('notifications', (n) => n.userId === ctx.user.id && !n.readAt && (!ids || ids.indexOf(n.id) >= 0)).forEach((n) => { n.readAt = now(); });
    store.save();
    return { ok: true };
  });

  /* ---------------- audit log ---------------- */
  r.get('/api/audit', ({ ctx, query }) => {
    P.requirePower(ctx);
    const all = P.powerProgrammeIds(ctx) === null;
    return store.filter('auditEvents', (a) => (a.programmeId ? P.inPowerScope(ctx, a.programmeId) : all))
      .filter((a) => (!query.programmeId || a.programmeId === query.programmeId) && (!query.cohortId || a.cohortId === query.cohortId) && (!query.action || a.action.indexOf(query.action) === 0))
      .slice(-Math.min(1000, +query.limit || 300)).reverse()
      .map((a) => Object.assign({}, a, { actorName: a.actorId ? M.userName(store, a.actorId) : 'System' }));
  });

  /* ---------------- people and staff roles ---------------- */
  r.get('/api/people', ({ ctx, query }) => {
    P.requirePower(ctx);
    const q = String(query.q || '').toLowerCase();
    return store.filter('users', (u) => !q || u.name.toLowerCase().indexOf(q) >= 0 || u.email.indexOf(q) >= 0).map((u) => {
      const sr = P.staffRoleOf(store, u.id);
      const enrol = store.filter('enrolments', (e) => e.userId === u.id && P.inPowerScope(ctx, e.programmeId));
      const adm = store.filter('admissions', (a) => a.userId === u.id && P.inPowerScope(ctx, a.programmeId));
      if (!sr && !enrol.length && !adm.length) return null;
      return { id: u.id, name: u.name, email: u.email, demo: !!u.demo, role: sr ? sr.role : enrol.length ? 'intern' : 'applicant', programmeIds: sr ? sr.programmeIds || [] : [],
        enrolments: enrol.map((e) => ({ id: e.id, status: e.status, cohortId: e.cohortId, cohortName: (store.byId('cohorts', e.cohortId) || {}).name, programmeName: (store.byId('programmes', e.programmeId) || {}).name })),
        admissions: adm.map((a) => ({ status: a.status, cohortName: (store.byId('cohorts', a.cohortId) || {}).name })) };
    }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  });

  r.put('/api/staff-roles', ({ ctx, body }) => {
    P.requireAdmin(ctx);
    const changes = Array.isArray(body.changes) ? body.changes.slice(0, 200) : [];
    // Validate all first.
    changes.forEach((c) => {
      const u = store.byId('users', c.userId); if (!u) throw new HttpError(404, 'Person not found.');
      if (c.role) L.oneOf(c.role, P.STAFF, 'Role');
      if (u.id === ctx.user.id && c.role !== 'admin') throw new HttpError(400, 'You cannot remove your own Admin role.');
      if (c.role && store.find('enrolments', (e) => e.userId === u.id && e.status === 'active')) throw new HttpError(409, u.name + ' has an active intern enrolment and cannot also hold a staff role.');
      if (c.role === 'coordinator' && !(c.programmeIds || []).length) throw new HttpError(400, 'Give each Coordinator at least one programme.');
      (c.programmeIds || []).forEach((id) => { if (!store.byId('programmes', id)) throw new HttpError(400, 'Unknown programme.'); });
    });
    changes.forEach((c) => {
      const cur = P.staffRoleOf(store, c.userId);
      const ids = c.role === 'coordinator' || c.role === 'manager' ? (c.programmeIds || []) : [];
      if (cur && cur.role === c.role && JSON.stringify(cur.programmeIds || []) === JSON.stringify(ids)) return;
      if (cur) { cur.revokedAt = now(); cur.revokedBy = ctx.user.id; }
      // Leaving a role ends its assignments, so granting it again later never restores old access.
      let ended = 0;
      if (!cur || cur.role !== c.role) {
        store.filter('taAssignments', (t) => t.taId === c.userId && t.status === 'active')
          .concat(store.filter('courseInstructors', (t) => t.instructorId === c.userId && t.status === 'active'))
          .forEach((t) => { t.status = 'ended'; t.to = now().slice(0, 10); t.endedBy = ctx.user.id; ended++; });
      }
      if (c.role) store.insert('staffRoles', { id: newId('srl'), userId: c.userId, role: c.role, programmeIds: ids, createdAt: now(), createdBy: ctx.user.id });
      L.audit(ctx, c.role ? 'staff.role_changed' : 'staff.role_revoked', 'user', c.userId, { from: cur ? cur.role : null, to: c.role || null, programmeIds: ids, assignmentsEnded: ended });
      L.notify(store, c.userId, 'staffing', c.role ? 'Your staff role is now ' + c.role + '.' : 'Your staff role was removed.', '/dashboard.html');
    });
    store.save();
    return { ok: true };
  });
};
