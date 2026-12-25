'use strict';
/*
 * Enrolments seen by the intern, assignments (draft -> pending approval ->
 * published, with versions), submissions, TA and Instructor reviews, files,
 * module progress.
 *
 * Reviews are append-only. TA reviews set the TA status (pending / reviewed /
 * needs_revision); Instructor reviews set the Instructor decision (pending /
 * accepted / revision_required), which is the official submission status.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { newId, now } = require('../store');
const P = require('../policy');
const L = require('../lib');
const M = require('../model');
const { HttpError } = P;

const FILE_TYPES = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv', txt: 'text/plain', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const OPEN = ['draft', 'pending', 'changes_requested'];

module.exports = function (r, deps) {
  const { store, cfg, filesDir } = deps;

  /* ---------------- enrolments and progress (intern) ---------------- */
  function enrolmentView(e) {
    const c = store.byId('cohorts', e.cohortId), p = store.byId('programmes', e.programmeId);
    if (e.status === 'suspended') {
      return { id: e.id, status: e.status, startedAt: e.startedAt, endedAt: e.endedAt, completedAt: e.completedAt,
        programme: { id: p.id, name: p.name, slug: p.slug }, cohort: { id: c.id, name: c.name, status: c.status, startDate: c.startDate, endDate: c.endDate, writable: false } };
    }
    return {
      id: e.id, status: e.status, startedAt: e.startedAt, endedAt: e.endedAt, completedAt: e.completedAt,
      programme: { id: p.id, name: p.name, slug: p.slug, courses: store.filter('courses', (x) => x.programmeId === p.id && x.status !== 'retired').map((x) => x.name), metrics: p.metrics || {}, certifications: p.certifications || [], tests: p.tests || [], resources: p.resources || [] },
      cohort: Object.assign(M.cohortSummary(store, c), { writable: P.cohortWritable(c), timezoneNote: c.timezoneNote || '',
        schedule: (c.schedule || []).map((s) => Object.assign({}, s, { courseName: M.courseName(store, s.courseId) })) })
    };
  }
  r.get('/api/me/enrolments', ({ ctx }) => {
    P.requireUser(ctx);
    return store.filter('enrolments', (e) => e.userId === ctx.user.id).map(enrolmentView)
      .sort((a, b) => (a.status === 'active' ? -1 : 1) - (b.status === 'active' ? -1 : 1));
  });
  function ownEnrolment(ctx, id) {
    P.requireUser(ctx);
    const e = store.byId('enrolments', id);
    if (!e || e.userId !== ctx.user.id) throw new HttpError(404, 'Enrolment not found.');
    if (e.status === 'suspended') throw new HttpError(403, 'Your access to this internship is suspended. Contact your Coordinator.');
    return e;
  }
  r.get('/api/progress/:enrolmentId', ({ ctx, params }) => {
    const e = ownEnrolment(ctx, params.enrolmentId);
    const p = store.byId('progress', e.id);
    return p ? p.data : { modules: {}, certs: {}, wpm: [] };
  });
  r.put('/api/progress/:enrolmentId', ({ ctx, body, params }) => {
    const e = ownEnrolment(ctx, params.enrolmentId);
    if (e.status !== 'active' || !P.cohortWritable(store.byId('cohorts', e.cohortId))) throw new HttpError(409, 'This enrolment is read-only.');
    const data = { modules: {}, certs: {}, wpm: [] };
    Object.keys(body.modules || {}).slice(0, 60).forEach((k) => {
      const m = body.modules[k] || {}, done = {};
      Object.keys(m.done || {}).slice(0, 80).forEach((d) => { if (/^[ms]\d{1,2}$/.test(d)) done[d] = !!m.done[d]; });
      data.modules[String(+k || 0)] = { done, complete: !!m.complete, quiz: m.quiz ? { best: +m.quiz.best || 0, last: +m.quiz.last || 0, total: +m.quiz.total || 0, at: L.str(m.quiz.at, 40) } : undefined };
    });
    Object.keys(body.certs || {}).slice(0, 40).forEach((k) => { data.certs[L.str(k, 200)] = L.str(body.certs[k], 40); });
    data.wpm = (Array.isArray(body.wpm) ? body.wpm : []).slice(-200).map((x) => ({ wpm: Math.max(1, Math.min(250, +x.wpm || 0)), date: L.str(x.date, 40) })).filter((x) => x.wpm);
    const rec = store.byId('progress', e.id);
    if (rec) { rec.data = data; rec.updatedAt = now(); }
    else store.insert('progress', { id: e.id, userId: e.userId, cohortId: e.cohortId, programmeId: e.programmeId, data, updatedAt: now() });
    store.save();
    return data;
  });

  /* ---------------- course trackers (Instructor of the matching course only) ---------------- */
  const sortedWpm = (rec) => ((rec && rec.data.wpm) || []).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  r.get('/api/trackers', ({ ctx, query }) => {
    P.requireUser(ctx);
    if (!P.isStaff(ctx.role)) throw new HttpError(403, 'Staff only.');
    const cohort = M.visibleCohort(ctx, query.cohortId), prog = store.byId('programmes', cohort.programmeId);
    const ens = store.filter('enrolments', (e) => e.cohortId === cohort.id && (e.status === 'active' || e.status === 'completed'));
    const out = { certifications: null, typing: null };
    if (P.canSeeTracker(ctx, 'certifications', cohort.id)) {
      const certs = ens.map((e) => ((store.byId('progress', e.id) || { data: {} }).data.certs) || {});
      out.certifications = (prog.certifications || []).map((name) => {
        const passed = certs.filter((c) => c[name] === 'Passed').length, inProgress = certs.filter((c) => c[name] === 'In progress').length;
        return { name, interns: ens.length, passed, inProgress, notStarted: ens.length - passed - inProgress, passedPct: ens.length ? Math.round(100 * passed / ens.length) : null };
      });
    }
    if (P.canSeeTracker(ctx, 'typing', cohort.id)) {
      out.typing = ens.map((e) => { const w = sortedWpm(store.byId('progress', e.id)); return { enrolmentId: e.id, name: M.userName(store, e.userId), latest: w[w.length - 1] || null, scores: w.length }; })
        .sort((a, b) => a.name.localeCompare(b.name));
    }
    return out;
  });
  r.get('/api/trackers/typing/:enrolmentId', ({ ctx, params }) => {
    P.requireUser(ctx);
    const e = store.byId('enrolments', params.enrolmentId);
    if (!e || !P.canSeeTracker(ctx, 'typing', e.cohortId)) throw new HttpError(404, 'Typing log not found.');
    return { name: M.userName(store, e.userId), cohortName: (store.byId('cohorts', e.cohortId) || {}).name, log: sortedWpm(store.byId('progress', e.id)).reverse() };
  });

  /* ---------------- assignments ---------------- */
  function cleanFields(f) {
    f = f || {};
    return { title: L.required(f.title, 'Title', 200), instructions: L.str(f.instructions, 6000, 'Instructions'),
      week: Math.max(1, Math.min(60, +f.week || 1)), dueDate: L.isoDate(f.dueDate, 'Due date') };
  }
  function canAuthor(ctx, a) {
    if (P.isPower(ctx.role)) return P.inPowerScope(ctx, a.programmeId);
    if (ctx.role === 'instructor') return P.instructorPairs(ctx).has(a.cohortId + '|' + a.courseId);
    return false;
  }
  function canSeeAssignments(ctx, cohortId, courseId) {
    if (canAuthor(ctx, { programmeId: (store.byId('cohorts', cohortId) || {}).programmeId, cohortId, courseId })) return 'full';
    // TAs and Instructors can read every published assignment in their cohorts, not only their own course's.
    if (['ta', 'instructor'].indexOf(ctx.role) >= 0 && P.visibleCohortIds(ctx).indexOf(cohortId) >= 0) return 'published';
    return null;
  }
  function openVersion(a) { return a.versions.find((v) => OPEN.indexOf(v.state) >= 0) || null; }
  function asgView(a, level) {
    const base = { id: a.id, cohortId: a.cohortId, courseId: a.courseId, courseName: M.courseName(store, a.courseId), status: a.status, published: a.published };
    if (level !== 'full') return base;
    return Object.assign(base, {
      cohortName: (store.byId('cohorts', a.cohortId) || {}).name,
      openVersion: openVersion(a),
      versions: a.versions.map((v) => Object.assign({}, v, { authorName: M.userName(store, v.authorId), decidedByName: v.decision ? M.userName(store, v.decision.by) : '' }))
    });
  }
  function getAssignment(ctx, id) {
    const a = store.byId('assignments', id);
    if (!a || !canAuthor(ctx, a)) throw new HttpError(404, 'Assignment not found.');
    return a;
  }
  function requireWritable(cohortId) {
    if (!P.cohortWritable(store.byId('cohorts', cohortId))) throw new HttpError(409, 'Assignments can only change in Planning or Active cohorts.');
  }
  function powerUsersFor(programmeId) {
    return store.filter('staffRoles', (s) => !s.revokedAt && P.POWER.indexOf(s.role) >= 0 && (s.role !== 'coordinator' || (s.programmeIds || []).indexOf(programmeId) >= 0)).map((s) => s.userId);
  }

  r.get('/api/assignments', ({ ctx, query }) => {
    P.requireUser(ctx);
    const cohort = M.visibleCohort(ctx, query.cohortId);
    return store.filter('assignments', (a) => a.cohortId === cohort.id && (!query.courseId || a.courseId === query.courseId) && a.status !== 'discarded')
      .map((a) => ({ a, level: canSeeAssignments(ctx, a.cohortId, a.courseId) }))
      .filter((x) => x.level === 'full' || (x.level === 'published' && x.a.status === 'published'))
      .sort((x, y) => ((x.a.published || x.a.versions[0].fields).week - (y.a.published || y.a.versions[0].fields).week))
      .map((x) => asgView(x.a, x.level));
  });

  r.post('/api/assignments', ({ ctx, body }) => {
    P.requireUser(ctx);
    const cohort = M.cohortOf(store, body.cohortId);
    const course = store.byId('courses', body.courseId);
    if (!course || course.programmeId !== cohort.programmeId) throw new HttpError(400, 'Choose a course from this cohort\'s programme.');
    const a0 = { programmeId: cohort.programmeId, cohortId: cohort.id, courseId: course.id };
    if (!canAuthor(ctx, a0)) throw new HttpError(403, 'You are not assigned to this course in this cohort.');
    requireWritable(cohort.id);
    const fields = cleanFields(body.fields);
    const a = store.insert('assignments', Object.assign(a0, { id: newId('asg'), status: 'unpublished', published: null, createdAt: now(),
      versions: [{ id: newId('ver'), n: 1, kind: 'create', fields, state: 'draft', authorId: ctx.user.id, createdAt: now(), updatedAt: now() }] }));
    L.audit(ctx, 'assignment.draft_created', 'assignment', a.id, { programmeId: a.programmeId, cohortId: a.cohortId, courseId: a.courseId });
    store.save();
    return asgView(a, 'full');
  });

  r.put('/api/assignments/:id/draft', ({ ctx, body, params }) => {
    const a = getAssignment(ctx, params.id); requireWritable(a.cohortId);
    if (a.status === 'retired') throw new HttpError(409, 'This assignment was removed.');
    const fields = cleanFields(body.fields);
    let v = openVersion(a);
    if (v && v.state === 'pending') throw new HttpError(409, 'A proposal is waiting for approval. Withdraw it before editing.');
    if (v && v.kind === 'removal') throw new HttpError(409, 'A removal request is open for this assignment.');
    if (!v) { v = { id: newId('ver'), n: a.versions.length + 1, kind: a.published ? 'edit' : 'create', fields, state: 'draft', authorId: ctx.user.id, createdAt: now() }; a.versions.push(v); }
    v.fields = fields; v.state = 'draft'; v.updatedAt = now(); v.authorId = v.authorId || ctx.user.id;
    L.audit(ctx, 'assignment.draft_saved', 'assignment', a.id, { programmeId: a.programmeId, cohortId: a.cohortId, version: v.n });
    store.save();
    return asgView(a, 'full');
  });

  r.del('/api/assignments/:id/draft', ({ ctx, params }) => {
    const a = getAssignment(ctx, params.id);
    const v = openVersion(a);
    if (!v || v.state === 'pending') throw new HttpError(409, 'There is no draft to discard.');
    v.state = 'discarded'; v.updatedAt = now();
    if (!a.published && !a.versions.some((x) => x.state !== 'discarded' && x.state !== 'rejected')) a.status = 'discarded';
    L.audit(ctx, 'assignment.draft_discarded', 'assignment', a.id, { programmeId: a.programmeId, cohortId: a.cohortId, version: v.n });
    store.save();
    return asgView(a, 'full');
  });

  r.post('/api/assignments/:id/submit', ({ ctx, params }) => {
    const a = getAssignment(ctx, params.id); requireWritable(a.cohortId);
    const v = openVersion(a);
    if (!v || v.state !== 'draft') throw new HttpError(409, 'Save a draft before submitting it for approval.');
    v.state = 'pending'; v.submittedAt = now();
    L.audit(ctx, 'assignment.proposal_submitted', 'assignment', a.id, { programmeId: a.programmeId, cohortId: a.cohortId, version: v.n, kind: v.kind });
    powerUsersFor(a.programmeId).forEach((uid) => L.notify(store, uid, 'approval', 'Assignment proposal waiting: ' + v.fields.title + ' (' + M.courseName(store, a.courseId) + ').', '/approvals.html'));
    store.save();
    return asgView(a, 'full');
  });

  r.post('/api/assignments/:id/withdraw', ({ ctx, params }) => {
    const a = getAssignment(ctx, params.id);
    const v = openVersion(a);
    if (!v || v.state !== 'pending') throw new HttpError(409, 'There is no pending proposal to withdraw.');
    if (v.kind === 'removal') { v.state = 'withdrawn'; } else { v.state = 'draft'; }
    L.audit(ctx, 'assignment.proposal_withdrawn', 'assignment', a.id, { programmeId: a.programmeId, cohortId: a.cohortId, version: v.n });
    store.save();
    return asgView(a, 'full');
  });

  r.post('/api/assignments/:id/removal', ({ ctx, body, params }) => {
    const a = getAssignment(ctx, params.id); requireWritable(a.cohortId);
    if (a.status !== 'published') throw new HttpError(409, 'Only a published assignment can be proposed for removal.');
    if (openVersion(a)) throw new HttpError(409, 'Finish or discard the open proposal first.');
    const v = { id: newId('ver'), n: a.versions.length + 1, kind: 'removal', fields: Object.assign({}, a.published), reason: L.required(body.reason, 'Reason', 1000),
      state: 'pending', authorId: ctx.user.id, createdAt: now(), submittedAt: now() };
    delete v.fields.versionId;
    a.versions.push(v);
    L.audit(ctx, 'assignment.removal_requested', 'assignment', a.id, { programmeId: a.programmeId, cohortId: a.cohortId, version: v.n });
    powerUsersFor(a.programmeId).forEach((uid) => L.notify(store, uid, 'approval', 'Removal requested: ' + a.published.title + '.', '/approvals.html'));
    store.save();
    return asgView(a, 'full');
  });

  r.get('/api/approvals', ({ ctx }) => {
    P.requirePower(ctx);
    const out = [];
    store.filter('assignments', (a) => P.inPowerScope(ctx, a.programmeId)).forEach((a) => {
      a.versions.filter((v) => v.state === 'pending').forEach((v) => out.push({
        assignmentId: a.id, cohortId: a.cohortId, cohortName: (store.byId('cohorts', a.cohortId) || {}).name, courseName: M.courseName(store, a.courseId),
        programmeName: (store.byId('programmes', a.programmeId) || {}).name, published: a.published, version: Object.assign({}, v, { authorName: M.userName(store, v.authorId) }),
        cohortWritable: P.cohortWritable(store.byId('cohorts', a.cohortId))
      }));
    });
    return out.sort((x, y) => (x.version.submittedAt < y.version.submittedAt ? -1 : 1));
  });

  r.post('/api/assignments/:id/decision', ({ ctx, body, params }) => {
    P.requirePower(ctx);
    const a = store.byId('assignments', params.id);
    if (!a || !P.inPowerScope(ctx, a.programmeId)) throw new HttpError(404, 'Assignment not found.');
    requireWritable(a.cohortId);
    const v = a.versions.find((x) => x.id === body.versionId);
    if (!v || v.state !== 'pending') throw new HttpError(409, 'This proposal is no longer waiting for a decision.');
    const action = L.oneOf(body.action, ['approve', 'reject', 'request_changes'], 'Action');
    const comment = L.str(body.comment, 2000);
    if (action !== 'approve' && !comment) throw new HttpError(400, 'Add a comment explaining the decision.');
    v.decision = { by: ctx.user.id, at: now(), action, comment };
    if (action === 'approve') {
      v.state = 'approved';
      a.versions.filter((x) => x !== v && x.state === 'approved' && x.kind !== 'removal').forEach((x) => { x.superseded = true; });
      if (v.kind === 'removal') { a.status = 'retired'; a.retiredAt = now(); }
      else {
        a.published = Object.assign({ versionId: v.id }, v.fields); a.status = 'published'; a.publishedAt = now();
        store.filter('enrolments', (e) => e.cohortId === a.cohortId && e.status === 'active').forEach((e) =>
          L.notify(store, e.userId, 'assignment', (v.kind === 'create' ? 'New assignment: ' : 'Assignment updated: ') + v.fields.title + '.', '/assignments.html'));
      }
    } else v.state = action === 'reject' ? 'rejected' : 'changes_requested';
    if (!a.published && action === 'reject' && !a.versions.some((x) => OPEN.indexOf(x.state) >= 0)) a.status = 'unpublished';
    L.notify(store, v.authorId, 'approval', 'Your ' + (v.kind === 'removal' ? 'removal request' : 'proposal') + ' for "' + v.fields.title + '" was ' + (action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'returned for changes') + '.', '/instructor.html');
    L.audit(ctx, 'assignment.' + (action === 'approve' ? (v.kind === 'removal' ? 'removed' : 'published') : action === 'reject' ? 'proposal_rejected' : 'changes_requested'), 'assignment', a.id,
      { programmeId: a.programmeId, cohortId: a.cohortId, version: v.n, kind: v.kind, comment });
    store.save();
    return asgView(a, 'full');
  });

  /* Intern view: only published assignments of their own enrolment's cohort. */
  r.get('/api/me/assignments', ({ ctx, query }) => {
    const e = ownEnrolment(ctx, query.enrolmentId);
    const subs = store.filter('submissions', (s) => s.enrolmentId === e.id);
    return store.filter('assignments', (a) => a.cohortId === e.cohortId && a.status === 'published')
      .sort((x, y) => x.published.week - y.published.week || (x.order || 0) - (y.order || 0))
      .map((a) => {
        const mine = subs.filter((s) => s.assignmentId === a.id).sort((x, y) => (x.submittedAt < y.submittedAt ? 1 : -1));
        return { id: a.id, courseName: M.courseName(store, a.courseId), published: a.published,
          submissions: mine.map((s) => subView(s, false)) };
      });
  });

  /* ---------------- files (prototype storage) ---------------- */
  r.post('/api/files', ({ ctx, body }) => {
    P.requireUser(ctx);
    const name = L.required(body.name, 'File name', 200).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
    const ext = (name.split('.').pop() || '').toLowerCase();
    if (!FILE_TYPES[ext]) throw new HttpError(400, 'Allowed file types: ' + Object.keys(FILE_TYPES).join(', ') + '.');
    const buf = Buffer.from(String(body.data || ''), 'base64');
    if (!buf.length) throw new HttpError(400, 'The file is empty.');
    if (buf.length > cfg.maxUploadBytes) throw new HttpError(413, 'Files can be up to ' + Math.round(cfg.maxUploadBytes / 1048576) + ' MB in the prototype.');
    const id = newId('fil');
    fs.writeFileSync(path.join(filesDir, id), buf);
    const rec = store.insert('files', { id, ownerId: ctx.user.id, name, ext, size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), createdAt: now(), submissionId: null });
    store.save();
    return { id: rec.id, name: rec.name, size: rec.size };
  });
  r.get('/api/files/:id', ({ ctx, params, res }) => {
    P.requireUser(ctx);
    const f = store.byId('files', params.id);
    const sub = f && f.submissionId ? store.byId('submissions', f.submissionId) : null;
    if (!f || !(f.ownerId === ctx.user.id || (sub && P.canSeeSubmission(ctx, sub)))) throw new HttpError(404, 'File not found.');
    const file = path.join(filesDir, f.id);
    if (!fs.existsSync(file)) throw new HttpError(404, 'File not found.');
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': f.size, 'Cache-Control': 'private, no-store',
      'Content-Disposition': 'attachment; filename="' + f.name.replace(/[^\w. -]/g, '_') + '"' });
    fs.createReadStream(file).pipe(res);
  });

  /* ---------------- submissions and reviews ---------------- */
  function subView(s, staff) {
    const a = store.byId('assignments', s.assignmentId), f = s.fileId ? store.byId('files', s.fileId) : null;
    const reviews = store.filter('reviews', (x) => x.submissionId === s.id).sort((x, y) => (x.createdAt < y.createdAt ? -1 : 1))
      .map((x) => ({ id: x.id, role: x.role, reviewerName: M.userName(store, x.reviewerId), status: x.status, comment: x.comment, recommendations: x.recommendations, createdAt: x.createdAt }));
    const out = {
      id: s.id, assignmentId: s.assignmentId, assignmentTitle: a && a.published ? a.published.title : '(assignment)', week: a && a.published ? a.published.week : null,
      dueDate: a && a.published ? a.published.dueDate : '', courseId: s.courseId, courseName: M.courseName(store, s.courseId), cohortId: s.cohortId,
      cohortName: (store.byId('cohorts', s.cohortId) || {}).name, link: s.link, note: s.note, attempt: s.attempt, submittedAt: s.submittedAt,
      file: f ? { id: f.id, name: f.name, size: f.size } : null,
      taStatus: s.taStatus, instructorDecision: s.instructorDecision, officialStatus: s.officialStatus, reviews
    };
    if (staff) { const u = store.byId('users', s.userId); out.internId = s.userId; out.internName = u ? u.name : ''; out.internEmail = u ? u.email : ''; }
    return out;
  }

  r.post('/api/submissions', ({ ctx, body }) => {
    const e = ownEnrolment(ctx, body.enrolmentId);
    if (e.status !== 'active') throw new HttpError(409, 'This enrolment is not active.');
    const cohort = store.byId('cohorts', e.cohortId);
    if (!P.cohortWritable(cohort)) throw new HttpError(409, 'This cohort is read-only.');
    const a = store.byId('assignments', body.assignmentId);
    if (!a || a.cohortId !== e.cohortId || a.status !== 'published') throw new HttpError(404, 'Assignment not found.');
    const link = L.safeUrl(body.link);
    if (body.link && !link) throw new HttpError(400, 'The link must start with https:// or http://.');
    let file = null;
    if (body.fileId) {
      file = store.byId('files', body.fileId);
      if (!file || file.ownerId !== ctx.user.id || file.submissionId) throw new HttpError(400, 'Upload the file again.');
    }
    if (!link && !file) throw new HttpError(400, 'Add a link to your work or upload a file.');
    const attempt = store.filter('submissions', (s) => s.enrolmentId === e.id && s.assignmentId === a.id).length + 1;
    const s = store.insert('submissions', { id: newId('sub'), assignmentId: a.id, enrolmentId: e.id, userId: ctx.user.id, cohortId: e.cohortId, programmeId: e.programmeId,
      courseId: a.courseId, link, note: L.str(body.note, 2000, 'Note'), fileId: file ? file.id : null, attempt, submittedAt: now(),
      taStatus: 'pending', instructorDecision: 'pending', officialStatus: 'submitted' });
    if (file) file.submissionId = s.id;
    const text = ctx.user.name + ' submitted "' + a.published.title + '"' + (attempt > 1 ? ' (attempt ' + attempt + ')' : '') + '.';
    store.filter('taAssignments', (t) => t.cohortId === e.cohortId && t.internId === ctx.user.id && t.status === 'active').forEach((t) => L.notify(store, t.taId, 'submission', text, '/reviews.html?submission=' + s.id));
    store.filter('courseInstructors', (c) => c.cohortId === e.cohortId && c.courseId === a.courseId && c.status === 'active').forEach((c) => L.notify(store, c.instructorId, 'submission', text, '/reviews.html?submission=' + s.id));
    L.audit(ctx, 'submission.created', 'submission', s.id, { programmeId: e.programmeId, cohortId: e.cohortId, assignmentId: a.id, attempt });
    store.save();
    return subView(s, false);
  });

  r.get('/api/submissions', ({ ctx, query }) => {
    P.requireUser(ctx);
    if (!P.isStaff(ctx.role)) throw new HttpError(403, 'Staff only.');
    let list = store.filter('submissions', (s) => P.canSeeSubmission(ctx, s) && s.userId !== ctx.user.id)
      .filter((s) => (!query.cohortId || s.cohortId === query.cohortId) && (!query.courseId || s.courseId === query.courseId) && (!query.internId || s.userId === query.internId));
    if (query.latest === '1') {
      const latest = {};
      list.forEach((s) => { const k = s.enrolmentId + '|' + s.assignmentId; if (!latest[k] || latest[k].attempt < s.attempt) latest[k] = s; });
      list = Object.values(latest);
    }
    let out = list.map((s) => subView(s, true));
    if (query.status) {
      const st = query.status;
      out = out.filter((s) => st === 'needs_ta' ? s.taStatus === 'pending' : st === 'needs_decision' ? s.instructorDecision === 'pending' : s.officialStatus === st);
    }
    return out.sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1)).slice(0, 1000);
  });

  r.get('/api/submissions/:id', ({ ctx, params }) => {
    P.requireUser(ctx);
    const s = store.byId('submissions', params.id);
    if (!s || !P.canSeeSubmission(ctx, s)) throw new HttpError(404, 'Submission not found.');
    const a = store.byId('assignments', s.assignmentId);
    const out = subView(s, s.userId !== ctx.user.id);
    out.instructions = a && a.published ? a.published.instructions : '';
    out.canReview = P.canReviewSubmission(ctx, s);
    out.reviewAs = out.canReview ? (ctx.role === 'instructor' ? 'instructor' : ctx.role === 'ta' ? 'ta' : 'instructor') : null;
    out.attempts = store.filter('submissions', (x) => x.enrolmentId === s.enrolmentId && x.assignmentId === s.assignmentId)
      .sort((x, y) => x.attempt - y.attempt).map((x) => ({ id: x.id, attempt: x.attempt, submittedAt: x.submittedAt, officialStatus: x.officialStatus }));
    return out;
  });

  r.post('/api/submissions/:id/reviews', ({ ctx, body, params }) => {
    P.requireUser(ctx);
    const s = store.byId('submissions', params.id);
    if (!s || !P.canSeeSubmission(ctx, s)) throw new HttpError(404, 'Submission not found.');
    if (!P.canReviewSubmission(ctx, s)) throw new HttpError(403, 'You cannot review this submission (role, scope or read-only cohort).');
    const asTa = ctx.role === 'ta';
    const status = asTa ? L.oneOf(body.status, ['reviewed', 'needs_revision'], 'TA review status') : L.oneOf(body.status, ['accepted', 'revision_required'], 'Instructor decision');
    const comment = L.required(body.comment, 'Written feedback', 6000);
    const rev = store.insert('reviews', { id: newId('rev'), submissionId: s.id, reviewerId: ctx.user.id, role: asTa ? 'ta' : 'instructor', status, comment,
      recommendations: L.str(body.recommendations, 4000), createdAt: now() });
    if (asTa) s.taStatus = status; else { s.instructorDecision = status; s.officialStatus = status; }
    L.notify(store, s.userId, 'feedback', (asTa ? 'Your Teaching Assistant' : 'Your Instructor') + ' reviewed "' + ((store.byId('assignments', s.assignmentId) || {}).published || {}).title + '".', '/assignments.html');
    if (asTa) store.filter('courseInstructors', (c) => c.cohortId === s.cohortId && c.courseId === s.courseId && c.status === 'active')
      .forEach((c) => L.notify(store, c.instructorId, 'feedback', ctx.user.name + ' (TA) left feedback on a submission.', '/reviews.html?submission=' + s.id));
    L.audit(ctx, 'review.created', 'submission', s.id, { programmeId: s.programmeId, cohortId: s.cohortId, role: rev.role, status });
    store.save();
    return subView(s, true);
  });
};
