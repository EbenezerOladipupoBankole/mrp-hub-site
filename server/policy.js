'use strict';
/*
 * Roles, scopes and permission checks. Every API route asks this module;
 * hiding a button in the browser is never the only protection.
 *
 * Roles: admin, manager, coordinator (the three Power Users), instructor, ta,
 * intern. A person without a staff role is an "intern" once they have an
 * enrolment, otherwise an "applicant" (registered, not admitted).
 *
 * Scopes:
 *   Power User  - admin and manager: every programme (manager scope is a setting);
 *                 coordinator: the programmes listed on their staff role.
 *   Instructor  - (cohort, course) pairs from active courseInstructors rows.
 *   TA          - (cohort, intern) pairs from active taAssignments rows.
 *   Intern      - their own records and their own enrolments' cohorts.
 */

class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
const POWER = ['admin', 'manager', 'coordinator'];
const STAFF = POWER.concat(['instructor', 'ta']);
const WRITABLE_COHORT = ['planning', 'active'];

function staffRoleOf(store, userId) {
  return store.find('staffRoles', (r) => r.userId === userId && !r.revokedAt);
}
function roleOf(store, user) {
  if (!user) return null;
  const sr = staffRoleOf(store, user.id);
  if (sr) return sr.role;
  if (store.find('enrolments', (e) => e.userId === user.id)) return 'intern';
  return 'applicant';
}
function isPower(role) { return POWER.indexOf(role) >= 0; }
function isStaff(role) { return STAFF.indexOf(role) >= 0; }

/* Fictional demo accounts share a published password, so they only work in demo mode. */
function accountUsable(cfg, user) { return !!user && user.status !== 'disabled' && (cfg.demoMode || !user.demo); }

/* Context for one request: who is asking and what they may touch. */
function context(store, user) {
  const role = roleOf(store, user);
  const staffRole = user ? staffRoleOf(store, user.id) : null;
  const ctx = { store, user, role, staffRole };
  ctx.settings = store.db.settings || {};
  return ctx;
}

function requireUser(ctx) { if (!ctx.user) throw new HttpError(401, 'Please sign in.'); }
function requireRole(ctx, roles) {
  requireUser(ctx);
  if (roles.indexOf(ctx.role) < 0) throw new HttpError(403, 'Your role does not allow this.');
}
function requirePower(ctx) { requireRole(ctx, POWER); }
function requireAdmin(ctx) { requireRole(ctx, ['admin']); }

/* null = every programme. */
function powerProgrammeIds(ctx) {
  if (!isPower(ctx.role)) return [];
  if (ctx.role === 'admin') return null;
  if (ctx.role === 'manager') return (ctx.settings.policy || {}).managerScope === 'organisation' ? null : (ctx.staffRole.programmeIds || []);
  return ctx.staffRole.programmeIds || [];
}
function inPowerScope(ctx, programmeId) {
  if (!isPower(ctx.role)) return false;
  const ids = powerProgrammeIds(ctx);
  return ids === null || ids.indexOf(programmeId) >= 0;
}
function requireProgrammeScope(ctx, programmeId) {
  requirePower(ctx);
  if (!inPowerScope(ctx, programmeId)) throw new HttpError(403, 'This programme is outside your scope.');
}
function canStaff(ctx) {
  if (ctx.role === 'admin') return true;
  const p = ctx.settings.policy || {};
  return (ctx.role === 'manager' && p.managerCanStaff !== false) || (ctx.role === 'coordinator' && p.coordinatorCanStaff !== false);
}

function instructorPairs(ctx) {
  const s = new Set();
  if (ctx.role !== 'instructor') return s;
  ctx.store.filter('courseInstructors', (r) => r.instructorId === ctx.user.id && r.status === 'active')
    .forEach((r) => s.add(r.cohortId + '|' + r.courseId));
  return s;
}
function taPairs(ctx) {
  const s = new Set();
  if (ctx.role !== 'ta') return s;
  ctx.store.filter('taAssignments', (r) => r.taId === ctx.user.id && r.status === 'active')
    .forEach((r) => s.add(r.cohortId + '|' + r.internId));
  return s;
}

/* Cohorts this person may open at all. */
function visibleCohortIds(ctx) {
  const { store } = ctx;
  if (!ctx.user) return [];
  if (isPower(ctx.role)) return store.filter('cohorts', (c) => inPowerScope(ctx, c.programmeId)).map((c) => c.id);
  if (ctx.role === 'instructor') return Array.from(new Set(Array.from(instructorPairs(ctx)).map((p) => p.split('|')[0])));
  if (ctx.role === 'ta') return Array.from(new Set(Array.from(taPairs(ctx)).map((p) => p.split('|')[0])));
  // Suspension removes access to the cohort's content; ended enrolments stay readable.
  return store.filter('enrolments', (e) => e.userId === ctx.user.id && e.status !== 'suspended').map((e) => e.cohortId);
}

function canSeeSubmission(ctx, sub) {
  if (!ctx.user || !sub) return false;
  if (sub.userId === ctx.user.id) { const e = ctx.store.byId('enrolments', sub.enrolmentId); return !!e && e.status !== 'suspended'; }
  if (isPower(ctx.role)) return inPowerScope(ctx, sub.programmeId);
  if (ctx.role === 'instructor') return instructorPairs(ctx).has(sub.cohortId + '|' + sub.courseId);
  if (ctx.role === 'ta') return taPairs(ctx).has(sub.cohortId + '|' + sub.userId);
  return false;
}
function cohortWritable(cohort) { return !!cohort && WRITABLE_COHORT.indexOf(cohort.status) >= 0; }

function canReviewSubmission(ctx, sub) {
  if (!canSeeSubmission(ctx, sub) || sub.userId === ctx.user.id) return false;
  const ok = ctx.role === 'ta' || ctx.role === 'instructor' || (isPower(ctx.role) && (ctx.settings.policy || {}).powerUsersCanReview);
  if (!ok) return false;
  return cohortWritable(ctx.store.byId('cohorts', sub.cohortId));
}

/*
 * Trackers belong to one course each: only the Instructor of that course in
 * that cohort sees them. Courses are matched by name, as in the original Hub.
 */
const TRACKER_COURSE = { certifications: /quickbooks/i, typing: /soft skills/i };
function canSeeTracker(ctx, tracker, cohortId) {
  const c = ctx.store.byId('cohorts', cohortId), metrics = ((c && ctx.store.byId('programmes', c.programmeId)) || {}).metrics || {};
  if (!metrics[tracker === 'typing' ? 'typingWpm' : tracker]) return false;
  return Array.from(instructorPairs(ctx)).some((p) => {
    const [cid, courseId] = p.split('|');
    return cid === cohortId && TRACKER_COURSE[tracker].test((ctx.store.byId('courses', courseId) || {}).name || '');
  });
}

/* May this staff member see this intern's records in this cohort? */
function canSeeInternInCohort(ctx, internId, cohortId, courseId) {
  if (!ctx.user) return false;
  if (ctx.user.id === internId) return true;
  const cohort = ctx.store.byId('cohorts', cohortId); if (!cohort) return false;
  if (isPower(ctx.role)) return inPowerScope(ctx, cohort.programmeId);
  if (ctx.role === 'ta') return taPairs(ctx).has(cohortId + '|' + internId);
  if (ctx.role === 'instructor') {
    const pairs = instructorPairs(ctx);
    if (courseId) return pairs.has(cohortId + '|' + courseId);
    return Array.from(pairs).some((p) => p.split('|')[0] === cohortId);
  }
  return false;
}

/* May this person record attendance for (cohort, course, intern)? */
function canRecordAttendance(ctx, cohort, courseId, internId) {
  if (!cohortWritable(cohort)) return false;
  if (isPower(ctx.role)) return inPowerScope(ctx, cohort.programmeId);
  if (ctx.role === 'ta') return taPairs(ctx).has(cohort.id + '|' + internId);
  if (ctx.role === 'instructor') return instructorPairs(ctx).has(cohort.id + '|' + courseId);
  return false;
}

module.exports = {
  HttpError, accountUsable, POWER, STAFF, WRITABLE_COHORT, staffRoleOf, roleOf, isPower, isStaff, context,
  requireUser, requireRole, requirePower, requireAdmin, powerProgrammeIds, inPowerScope,
  requireProgrammeScope, canStaff, instructorPairs, taPairs, visibleCohortIds, canSeeSubmission,
  canReviewSubmission, canSeeTracker, canSeeInternInCohort, canRecordAttendance, cohortWritable
};
