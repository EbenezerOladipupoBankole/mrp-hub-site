'use strict';
/* Domain helpers shared by several routes. */
const { newId, now } = require('./store');
const P = require('./policy');
const { HttpError } = P;

const COHORT_STATUSES = ['planning', 'active', 'historical', 'archived'];

function programmeOf(store, id) { const p = store.byId('programmes', id); if (!p) throw new HttpError(404, 'Programme not found.'); return p; }
function cohortOf(store, id) { const c = store.byId('cohorts', id); if (!c) throw new HttpError(404, 'Cohort not found.'); return c; }
function userName(store, id) { const u = store.byId('users', id); return u ? u.name : '(unknown)'; }
function courseName(store, id) { const c = store.byId('courses', id); return c ? c.name : '(unknown course)'; }

/* Cohort the caller may open, or 404 (not 403, to avoid revealing existence). */
function visibleCohort(ctx, id) {
  const c = cohortOf(ctx.store, id);
  if (P.visibleCohortIds(ctx).indexOf(id) < 0) throw new HttpError(404, 'Cohort not found.');
  return c;
}

function cohortSummary(store, c) {
  const p = store.byId('programmes', c.programmeId);
  return {
    id: c.id, name: c.name, status: c.status, programmeId: c.programmeId, programmeName: p ? p.name : '',
    startDate: c.startDate, endDate: c.endDate, curriculumId: c.curriculumId,
    activeEnrolments: store.filter('enrolments', (e) => e.cohortId === c.id && e.status === 'active').length
  };
}

/* Invitation status, with expiry worked out at read time. */
function invitationStatus(inv) {
  if (inv.status === 'sent' && Date.parse(inv.expiresAt) < Date.now()) return 'expired';
  return inv.status;
}

function activeEnrolment(store, userId, cohortId) {
  return store.find('enrolments', (e) => e.userId === userId && e.cohortId === cohortId && e.status === 'active');
}

/* Creates an enrolment. Blocks a duplicate active enrolment in the same programme and cohort. */
function createEnrolment(store, { userId, cohortId, admissionId, source }) {
  const cohort = cohortOf(store, cohortId);
  if (activeEnrolment(store, userId, cohortId)) throw new HttpError(409, 'This person already has an active enrolment in this cohort.');
  return store.insert('enrolments', {
    id: newId('enr'), userId, programmeId: cohort.programmeId, cohortId, admissionId: admissionId || null,
    source: source || 'admission', status: 'active', startedAt: now(), endedAt: null, completedAt: null
  });
}

/* Published assignments for a new cohort, copied from its pinned curriculum version. */
function seedCohortAssignments(store, cohort, actorId) {
  const cur = store.byId('curricula', cohort.curriculumId); if (!cur) return;
  const start = Date.parse((cohort.startDate || '2027-01-04') + 'T00:00:00Z');
  (cur.assignments || []).forEach((a, i) => {
    const due = cohort.startDate ? new Date(start + ((a.week - 1) * 7 + (a.dueOffsetDays || 6)) * 864e5).toISOString().slice(0, 10) : '';
    const fields = { title: a.title, instructions: a.instructions || '', week: a.week, dueDate: due };
    const ver = { id: newId('ver'), n: 1, kind: 'create', fields, state: 'approved', authorId: actorId || null, createdAt: now(),
      submittedAt: now(), decision: { by: actorId || null, at: now(), comment: 'Copied from curriculum version ' + cur.label } };
    store.insert('assignments', {
      id: newId('asg'), cohortId: cohort.id, programmeId: cohort.programmeId, courseId: a.courseId,
      status: 'published', published: Object.assign({ versionId: ver.id }, fields), versions: [ver], createdAt: now(), order: i
    });
  });
}

function latestCurriculum(store, programmeId) {
  const list = store.filter('curricula', (c) => c.programmeId === programmeId && c.status === 'published');
  return list.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1))[0] || null;
}

module.exports = {
  COHORT_STATUSES, programmeOf, cohortOf, userName, courseName, visibleCohort, cohortSummary,
  invitationStatus, activeEnrolment, createEnrolment, seedCohortAssignments, latestCurriculum
};
