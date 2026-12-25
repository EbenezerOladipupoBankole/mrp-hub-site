'use strict';
/* Programmes, courses, curriculum versions, cohorts, staffing, site content. */
const { newId, now } = require('../store');
const P = require('../policy');
const L = require('../lib');
const M = require('../model');
const { HttpError } = P;

const TRANSITIONS = {
  planning: ['active', 'archived'],
  active: ['historical', 'archived'],
  historical: ['active', 'archived'],
  archived: ['planning', 'active', 'historical']
};
const METRIC_KEYS = ['modules', 'quizzes', 'milestoneTests', 'certifications', 'typingWpm', 'attendance'];

module.exports = function (r, deps) {
  const { store } = deps;

  /* ---------------- public ---------------- */
  function publicProgramme(p, full) {
    const cohorts = store.filter('cohorts', (c) => c.programmeId === p.id && c.status !== 'archived')
      .sort((a, b) => (a.startDate < b.startDate ? 1 : -1))
      .map((c) => ({ name: c.name, status: c.status, startDate: c.startDate, endDate: c.endDate }));
    const out = { slug: p.slug, name: p.name, tagline: p.tagline, duration: p.duration, sample: !!p.sample, cohorts };
    if (!full) return out;
    const cur = M.latestCurriculum(store, p.id);
    return Object.assign(out, {
      description: p.description, objectives: p.objectives || [], admissionInfo: p.admissionInfo,
      courses: store.filter('courses', (c) => c.programmeId === p.id && c.status !== 'retired').map((c) => ({ name: c.name, description: c.description })),
      curriculum: cur ? { label: cur.label, sample: !!cur.sample, weeks: (cur.weeks || []).map((w, i) => ({ week: i + 1, title: w.title, summary: w.summary })) } : null,
      resources: (p.resources || []).filter((x) => x.public), certifications: p.certifications || []
    });
  }

  r.get('/api/public/home', () => {
    const c = store.db.content || {};
    return {
      organisationName: store.db.settings.organisationName,
      announcements: (c.announcements || []).filter((a) => a.public !== false).slice(0, 6),
      homeClips: c.homeClips || [],
      programmes: store.filter('programmes', (p) => p.status === 'active').sort((a, b) => a.order - b.order).map((p) => publicProgramme(p, false))
    };
  });
  r.get('/api/public/programmes/:slug', ({ params }) => {
    const p = store.find('programmes', (x) => x.slug === params.slug && x.status === 'active');
    if (!p) throw new HttpError(404, 'Programme not found.');
    return publicProgramme(p, true);
  });

  /* ---------------- scope summary for selectors ---------------- */
  r.get('/api/scope', ({ ctx }) => {
    P.requireUser(ctx);
    const cohortIds = P.visibleCohortIds(ctx);
    const cohorts = cohortIds.map((id) => store.byId('cohorts', id)).filter(Boolean)
      .map((c) => Object.assign(M.cohortSummary(store, c), { hasTracker: P.canSeeTracker(ctx, 'certifications', c.id) || P.canSeeTracker(ctx, 'typing', c.id) }));
    let programmeIds = Array.from(new Set(cohorts.map((c) => c.programmeId)));
    if (P.isPower(ctx.role)) {
      const ids = P.powerProgrammeIds(ctx);
      programmeIds = store.filter('programmes', (p) => ids === null || ids.indexOf(p.id) >= 0).map((p) => p.id);
    }
    const programmes = programmeIds.map((id) => store.byId('programmes', id)).filter(Boolean)
      .sort((a, b) => a.order - b.order).map((p) => ({ id: p.id, name: p.name, slug: p.slug, metrics: p.metrics || {} }));
    const courses = store.filter('courses', (c) => programmeIds.indexOf(c.programmeId) >= 0).map((c) => ({ id: c.id, name: c.name, programmeId: c.programmeId }));
    return {
      role: ctx.role, programmes, cohorts: cohorts.sort((a, b) => (a.startDate < b.startDate ? 1 : -1)), courses,
      instructorPairs: Array.from(P.instructorPairs(ctx)).map((s) => { const [cohortId, courseId] = s.split('|'); return { cohortId, courseId }; }),
      taInterns: P.taPairs(ctx).size
    };
  });

  /* ---------------- programmes ---------------- */
  function programmeDetail(p) {
    return Object.assign({}, p, {
      courses: store.filter('courses', (c) => c.programmeId === p.id),
      curricula: store.filter('curricula', (c) => c.programmeId === p.id).map((c) => ({ id: c.id, label: c.label, status: c.status, sample: !!c.sample, weeks: (c.weeks || []).length, assignments: (c.assignments || []).length, createdAt: c.createdAt, publishedAt: c.publishedAt, basedOn: c.basedOn || null,
        usedBy: store.filter('cohorts', (k) => k.curriculumId === c.id).map((k) => k.name) })),
      cohorts: store.filter('cohorts', (c) => c.programmeId === p.id).map((c) => M.cohortSummary(store, c))
    });
  }
  function programmeFields(b, existing) {
    const out = {
      name: L.required(b.name, 'Programme name', 120),
      tagline: L.str(b.tagline, 200, 'Tagline'),
      description: L.str(b.description, 4000, 'Description'),
      objectives: (Array.isArray(b.objectives) ? b.objectives : []).map((o) => L.str(o, 300)).filter(Boolean).slice(0, 20),
      duration: L.str(b.duration, 120, 'Duration'),
      admissionInfo: L.str(b.admissionInfo, 2000, 'Admission information'),
      certifications: (Array.isArray(b.certifications) ? b.certifications : []).map((o) => L.str(o, 200)).filter(Boolean).slice(0, 20),
      tests: (Array.isArray(b.tests) ? b.tests : []).map((o) => L.str(o, 200)).filter(Boolean).slice(0, 20),
      resources: (Array.isArray(b.resources) ? b.resources : []).slice(0, 30).map((x) => ({
        title: L.str(x.title, 200), text: L.str(x.text, 1000), public: !!x.public,
        links: (Array.isArray(x.links) ? x.links : []).slice(0, 20).map((l) => ({ label: L.str(l.label, 200), url: L.safeUrl(l.url) }))
      })).filter((x) => x.title),
      metrics: {}
    };
    METRIC_KEYS.forEach((k) => { out.metrics[k] = b.metrics ? !!b.metrics[k] : existing ? !!(existing.metrics || {})[k] : true; });
    if (b.status) out.status = L.oneOf(b.status, ['active', 'inactive'], 'Status');
    return out;
  }

  r.get('/api/programmes', ({ ctx }) => {
    P.requirePower(ctx);
    return store.filter('programmes', (p) => P.inPowerScope(ctx, p.id)).sort((a, b) => a.order - b.order).map(programmeDetail);
  });
  r.get('/api/programmes/:id', ({ ctx, params }) => {
    const p = M.programmeOf(store, params.id); P.requireProgrammeScope(ctx, p.id); return programmeDetail(p);
  });

  r.post('/api/programmes', ({ ctx, body }) => {
    P.requireRole(ctx, ['admin', 'manager']);
    const f = programmeFields(body);
    const slug = L.slugify(body.slug || f.name);
    if (!slug) throw new HttpError(400, 'Choose a programme name with letters or numbers.');
    if (store.find('programmes', (p) => p.slug === slug || p.name.toLowerCase() === f.name.toLowerCase())) throw new HttpError(409, 'A programme with this name or web address already exists.');
    const p = store.insert('programmes', Object.assign({ id: newId('prg'), slug, status: 'active', sample: true, createdAt: now(), createdBy: ctx.user.id,
      order: store.db.programmes.length + 1 }, f));
    (Array.isArray(body.courses) ? body.courses : []).map((n) => L.str(n, 120)).filter(Boolean).slice(0, 12).forEach((name) => {
      store.insert('courses', { id: newId('crs'), programmeId: p.id, name, description: '', status: 'active', createdAt: now() });
    });
    store.insert('curricula', { id: newId('cur'), programmeId: p.id, label: 'v1', status: 'published', sample: true, weeks: [], assignments: [],
      createdAt: now(), publishedAt: now(), createdBy: ctx.user.id, note: 'Empty starter version. Create a draft to add modules.' });
    L.audit(ctx, 'programme.created', 'programme', p.id, { programmeId: p.id, name: p.name });
    store.save();
    return programmeDetail(p);
  });

  r.put('/api/programmes/:id', ({ ctx, body, params }) => {
    const p = M.programmeOf(store, params.id); P.requireProgrammeScope(ctx, p.id);
    const f = programmeFields(body, p);
    if (f.status && f.status !== p.status && ['admin', 'manager'].indexOf(ctx.role) < 0) throw new HttpError(403, 'Only an Admin or Manager can deactivate a programme.');
    const changed = Object.keys(f).filter((k) => JSON.stringify(p[k]) !== JSON.stringify(f[k]));
    Object.assign(p, f, { updatedAt: now() });
    L.audit(ctx, 'programme.updated', 'programme', p.id, { programmeId: p.id, fields: changed });
    store.save();
    return programmeDetail(p);
  });

  r.post('/api/programmes/:id/courses', ({ ctx, body, params }) => {
    const p = M.programmeOf(store, params.id); P.requireProgrammeScope(ctx, p.id);
    const name = L.required(body.name, 'Course name', 120);
    if (store.find('courses', (c) => c.programmeId === p.id && c.name.toLowerCase() === name.toLowerCase())) throw new HttpError(409, 'This programme already has a course with that name.');
    const c = store.insert('courses', { id: newId('crs'), programmeId: p.id, name, description: L.str(body.description, 1000), status: 'active', createdAt: now() });
    L.audit(ctx, 'course.created', 'course', c.id, { programmeId: p.id, name });
    store.save();
    return c;
  });
  r.put('/api/courses/:id', ({ ctx, body, params }) => {
    const c = store.byId('courses', params.id); if (!c) throw new HttpError(404, 'Course not found.');
    P.requireProgrammeScope(ctx, c.programmeId);
    c.name = L.required(body.name, 'Course name', 120); c.description = L.str(body.description, 1000);
    if (body.status) c.status = L.oneOf(body.status, ['active', 'retired'], 'Status');
    L.audit(ctx, 'course.updated', 'course', c.id, { programmeId: c.programmeId });
    store.save();
    return c;
  });

  /* ---------------- curriculum versions ---------------- */
  function canReadCurriculum(ctx, cur) {
    if (P.isPower(ctx.role) && P.inPowerScope(ctx, cur.programmeId)) return true;
    const cohortIds = P.visibleCohortIds(ctx);
    return store.filter('cohorts', (c) => c.curriculumId === cur.id).some((c) => cohortIds.indexOf(c.id) >= 0);
  }
  r.get('/api/curricula/:id', ({ ctx, params }) => {
    P.requireUser(ctx);
    const cur = store.byId('curricula', params.id);
    if (!cur || !canReadCurriculum(ctx, cur)) throw new HttpError(404, 'Curriculum not found.');
    const prog = store.byId('programmes', cur.programmeId);
    return Object.assign({}, cur, { programmeName: prog.name, programmeSlug: prog.slug,
      courses: store.filter('courses', (c) => c.programmeId === cur.programmeId).map((c) => ({ id: c.id, name: c.name })) });
  });
  r.post('/api/programmes/:id/curricula', ({ ctx, body, params }) => {
    const p = M.programmeOf(store, params.id); P.requireProgrammeScope(ctx, p.id);
    if (store.find('curricula', (c) => c.programmeId === p.id && c.status === 'draft')) throw new HttpError(409, 'This programme already has a draft version. Publish or delete it first.');
    const from = body.fromId ? store.byId('curricula', body.fromId) : M.latestCurriculum(store, p.id);
    if (from && from.programmeId !== p.id) throw new HttpError(400, 'That version belongs to another programme.');
    const n = store.filter('curricula', (c) => c.programmeId === p.id).length + 1;
    const cur = store.insert('curricula', { id: newId('cur'), programmeId: p.id, label: 'v' + n, status: 'draft', sample: from ? !!from.sample : true,
      weeks: from ? JSON.parse(JSON.stringify(from.weeks || [])) : [], assignments: from ? JSON.parse(JSON.stringify(from.assignments || [])) : [],
      basedOn: from ? from.id : null, createdAt: now(), createdBy: ctx.user.id });
    L.audit(ctx, 'curriculum.draft_created', 'curriculum', cur.id, { programmeId: p.id, basedOn: cur.basedOn });
    store.save();
    return cur;
  });
  function cleanWeek(w) {
    const s = (v, n) => L.str(v, n);
    const arr = (v) => (Array.isArray(v) ? v : []);
    return {
      title: s(w.title, 200) || 'To be added', summary: s(w.summary, 2000),
      objectives: arr(w.objectives).map((o) => s(o, 300)).filter(Boolean).slice(0, 20),
      sessions: arr(w.sessions).slice(0, 10).map((x) => ({ course: s(x.course, 120), topic: s(x.topic, 200), points: arr(x.points).map((p) => s(p, 300)).filter(Boolean).slice(0, 12) })),
      materials: arr(w.materials).slice(0, 30).map((m) => ({ type: s(m.type, 30) || 'Reading', label: s(m.label, 300), url: L.safeUrl(m.url) })),
      study: arr(w.study).slice(0, 10).map((x) => ({ day: s(x.day, 30), task: s(x.task, 400), mins: Math.max(0, Math.min(600, +x.mins || 0)) })),
      terms: arr(w.terms).slice(0, 30).map((t) => ({ term: s(t.term, 120), def: s(t.def, 600) })),
      quiz: arr(w.quiz).slice(0, 20).map((q) => { const opts = arr(q.options).map((o) => s(o, 300)).filter(Boolean).slice(0, 8); return { q: s(q.q, 500), options: opts, answer: Math.max(0, Math.min(opts.length - 1, +q.answer || 0)), explain: s(q.explain, 600) }; }),
      test: s(w.test, 300), note: s(w.note, 600)
    };
  }
  r.put('/api/curricula/:id', ({ ctx, body, params }) => {
    const cur = store.byId('curricula', params.id); if (!cur) throw new HttpError(404, 'Curriculum not found.');
    P.requireProgrammeScope(ctx, cur.programmeId);
    if (cur.status !== 'draft') throw new HttpError(409, 'Published versions are frozen so cohorts keep their snapshot. Create a draft to make changes.');
    const courses = store.filter('courses', (c) => c.programmeId === cur.programmeId).map((c) => c.id);
    cur.weeks = (Array.isArray(body.weeks) ? body.weeks : []).slice(0, 60).map(cleanWeek);
    cur.assignments = (Array.isArray(body.assignments) ? body.assignments : []).slice(0, 200).map((a) => {
      if (courses.indexOf(a.courseId) < 0) throw new HttpError(400, 'Each assignment needs a course from this programme.');
      return { week: Math.max(1, Math.min(60, +a.week || 1)), courseId: a.courseId, title: L.required(a.title, 'Assignment title', 200), instructions: L.str(a.instructions, 4000), dueOffsetDays: Math.max(0, Math.min(60, +a.dueOffsetDays || 6)) };
    });
    if (body.sample !== undefined) cur.sample = !!body.sample;
    cur.updatedAt = now();
    L.audit(ctx, 'curriculum.draft_saved', 'curriculum', cur.id, { programmeId: cur.programmeId, weeks: cur.weeks.length });
    store.save();
    return cur;
  });
  r.post('/api/curricula/:id/publish', ({ ctx, params }) => {
    const cur = store.byId('curricula', params.id); if (!cur) throw new HttpError(404, 'Curriculum not found.');
    P.requireProgrammeScope(ctx, cur.programmeId);
    if (cur.status !== 'draft') throw new HttpError(409, 'Only a draft can be published.');
    cur.status = 'published'; cur.publishedAt = now(); cur.publishedBy = ctx.user.id;
    L.audit(ctx, 'curriculum.published', 'curriculum', cur.id, { programmeId: cur.programmeId, label: cur.label });
    store.save();
    return cur;
  });
  r.del('/api/curricula/:id', ({ ctx, params }) => {
    const cur = store.byId('curricula', params.id); if (!cur) throw new HttpError(404, 'Curriculum not found.');
    P.requireProgrammeScope(ctx, cur.programmeId);
    if (cur.status !== 'draft') throw new HttpError(409, 'Published versions cannot be deleted.');
    store.remove('curricula', (c) => c.id === cur.id);
    L.audit(ctx, 'curriculum.draft_deleted', 'curriculum', cur.id, { programmeId: cur.programmeId });
    store.save();
    return { ok: true };
  });

  /* ---------------- cohorts ---------------- */
  function cleanSchedule(list, programmeId) {
    return (Array.isArray(list) ? list : []).slice(0, 20).map((s) => {
      const course = store.byId('courses', s.courseId);
      if (!course || course.programmeId !== programmeId) throw new HttpError(400, 'Each live session needs a course from this programme.');
      return { courseId: s.courseId, day: L.oneOf(s.day, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], 'Day'),
        time: L.str(s.time, 60, 'Time'), zoom: L.safeUrl(s.zoom), note: L.str(s.note, 300) };
    });
  }

  r.get('/api/cohorts', ({ ctx, query }) => {
    P.requireUser(ctx);
    return P.visibleCohortIds(ctx).map((id) => store.byId('cohorts', id)).filter(Boolean)
      .filter((c) => (!query.programmeId || c.programmeId === query.programmeId) && (!query.status || c.status === query.status))
      .sort((a, b) => (a.startDate < b.startDate ? 1 : -1)).map((c) => M.cohortSummary(store, c));
  });

  r.post('/api/cohorts', ({ ctx, body }) => {
    const prog = M.programmeOf(store, body.programmeId); P.requireProgrammeScope(ctx, prog.id);
    const name = L.required(body.name, 'Cohort name', 120);
    if (store.find('cohorts', (c) => c.programmeId === prog.id && c.name.toLowerCase() === name.toLowerCase())) throw new HttpError(409, 'This programme already has a cohort with that name.');
    const cur = body.curriculumId ? store.byId('curricula', body.curriculumId) : M.latestCurriculum(store, prog.id);
    if (!cur || cur.programmeId !== prog.id || cur.status !== 'published') throw new HttpError(400, 'Choose a published curriculum version of this programme.');
    const startDate = L.isoDate(body.startDate, 'Start date'), endDate = L.isoDate(body.endDate, 'End date');
    if (startDate && endDate && endDate < startDate) throw new HttpError(400, 'The end date is before the start date.');
    const c = store.insert('cohorts', { id: newId('coh'), programmeId: prog.id, name, status: 'planning', startDate, endDate,
      curriculumId: cur.id, schedule: cleanSchedule(body.schedule, prog.id), timezoneNote: L.str(body.timezoneNote, 500), createdAt: now(), createdBy: ctx.user.id });
    M.seedCohortAssignments(store, c, ctx.user.id);
    L.audit(ctx, 'cohort.created', 'cohort', c.id, { programmeId: prog.id, cohortId: c.id, name, curriculum: cur.label });
    store.save();
    return M.cohortSummary(store, c);
  });

  r.get('/api/cohorts/:id', ({ ctx, params }) => {
    P.requireUser(ctx);
    const c = M.visibleCohort(ctx, params.id);
    const prog = store.byId('programmes', c.programmeId), cur = store.byId('curricula', c.curriculumId);
    const power = P.isPower(ctx.role);
    const courses = store.filter('courses', (x) => x.programmeId === c.programmeId).map((x) => ({ id: x.id, name: x.name, status: x.status }));
    const out = Object.assign(M.cohortSummary(store, c), {
      schedule: (c.schedule || []).map((s) => Object.assign({}, s, { courseName: M.courseName(store, s.courseId) })),
      timezoneNote: c.timezoneNote || '', curriculumLabel: cur ? cur.label : '', courses,
      programmeSlug: prog.slug, metrics: prog.metrics || {}, writable: P.cohortWritable(c), canManage: power && P.inPowerScope(ctx, c.programmeId),
      canStaff: power && P.canStaff(ctx)
    });
    if (P.isStaff(ctx.role)) {
      const tas = P.taPairs(ctx);
      out.roster = store.filter('enrolments', (e) => e.cohortId === c.id)
        .filter((e) => power || ctx.role === 'instructor' || tas.has(c.id + '|' + e.userId))
        .map((e) => { const u = store.byId('users', e.userId); const ta = store.find('taAssignments', (t) => t.cohortId === c.id && t.internId === e.userId && t.status === 'active');
          return { enrolmentId: e.id, userId: e.userId, name: u.name, email: u.email, status: e.status, startedAt: e.startedAt, endedAt: e.endedAt, taId: ta ? ta.taId : null, taName: ta ? M.userName(store, ta.taId) : '' }; });
    }
    if (power) {
      out.courseInstructors = store.filter('courseInstructors', (x) => x.cohortId === c.id)
        .map((x) => Object.assign({}, x, { instructorName: M.userName(store, x.instructorId), courseName: M.courseName(store, x.courseId) }));
      out.taHistory = store.filter('taAssignments', (x) => x.cohortId === c.id)
        .map((x) => Object.assign({}, x, { taName: M.userName(store, x.taId), internName: M.userName(store, x.internId) }));
      out.staffOptions = {
        tas: store.filter('staffRoles', (s) => !s.revokedAt && s.role === 'ta').map((s) => ({ id: s.userId, name: M.userName(store, s.userId) })),
        instructors: store.filter('staffRoles', (s) => !s.revokedAt && s.role === 'instructor').map((s) => ({ id: s.userId, name: M.userName(store, s.userId) }))
      };
      out.statusHistory = store.filter('auditEvents', (a) => a.targetId === c.id && a.action === 'cohort.status_changed').map((a) => ({ at: a.at, by: M.userName(store, a.actorId), from: a.details.from, to: a.details.to, reason: a.details.reason }));
      out.curricula = store.filter('curricula', (x) => x.programmeId === c.programmeId && x.status === 'published').map((x) => ({ id: x.id, label: x.label }));
      out.transitions = TRANSITIONS[c.status];
    }
    return out;
  });

  r.put('/api/cohorts/:id', ({ ctx, body, params }) => {
    const c = M.cohortOf(store, params.id); P.requireProgrammeScope(ctx, c.programmeId);
    if (!P.cohortWritable(c)) throw new HttpError(409, 'Historical and archived cohorts are read-only. Reopen the cohort first.');
    const name = L.required(body.name, 'Cohort name', 120);
    if (store.find('cohorts', (x) => x.id !== c.id && x.programmeId === c.programmeId && x.name.toLowerCase() === name.toLowerCase())) throw new HttpError(409, 'This programme already has a cohort with that name.');
    const startDate = L.isoDate(body.startDate, 'Start date'), endDate = L.isoDate(body.endDate, 'End date');
    if (startDate && endDate && endDate < startDate) throw new HttpError(400, 'The end date is before the start date.');
    const next = { name, startDate, endDate, schedule: cleanSchedule(body.schedule, c.programmeId), timezoneNote: L.str(body.timezoneNote, 500) };
    if (body.curriculumId && body.curriculumId !== c.curriculumId) {
      if (c.status !== 'planning') throw new HttpError(409, 'The curriculum version can only change while a cohort is in Planning.');
      const cur = store.byId('curricula', body.curriculumId);
      if (!cur || cur.programmeId !== c.programmeId || cur.status !== 'published') throw new HttpError(400, 'Choose a published curriculum version of this programme.');
      next.curriculumId = cur.id;
    }
    const changed = Object.keys(next).filter((k) => JSON.stringify(c[k]) !== JSON.stringify(next[k]));
    const old = {}; changed.forEach((k) => { old[k] = c[k]; });
    Object.assign(c, next, { updatedAt: now() });
    L.audit(ctx, 'cohort.updated', 'cohort', c.id, { programmeId: c.programmeId, cohortId: c.id, fields: changed, old: Object.fromEntries(changed.filter((k) => k !== 'schedule').map((k) => [k, old[k]])) });
    store.save();
    return { ok: true, changed };
  });

  r.post('/api/cohorts/:id/status', ({ ctx, body, params }) => {
    const c = M.cohortOf(store, params.id); P.requireProgrammeScope(ctx, c.programmeId);
    const to = L.oneOf(body.status, M.COHORT_STATUSES, 'Status');
    if ((TRANSITIONS[c.status] || []).indexOf(to) < 0) throw new HttpError(409, 'A ' + c.status + ' cohort cannot move to ' + to + '.');
    const reason = L.str(body.reason, 500, 'Reason');
    if (c.status === 'archived' && !reason) throw new HttpError(400, 'Give a reason for reopening an archived cohort.');
    if (to === 'archived' && !reason) throw new HttpError(400, 'Give a reason for archiving.');
    const from = c.status; c.status = to; c.updatedAt = now();
    L.audit(ctx, 'cohort.status_changed', 'cohort', c.id, { programmeId: c.programmeId, cohortId: c.id, from, to, reason });
    store.save();
    return { ok: true, status: to };
  });

  /* Staged staffing save: the whole set of TA and Instructor assignments at once. */
  r.put('/api/cohorts/:id/staffing', ({ ctx, body, params }) => {
    const c = M.cohortOf(store, params.id); P.requireProgrammeScope(ctx, c.programmeId);
    if (!P.canStaff(ctx)) throw new HttpError(403, 'Your role cannot change staffing.');
    if (!P.cohortWritable(c)) throw new HttpError(409, 'Historical and archived cohorts are read-only.');
    const isRole = (uid, role) => !!store.find('staffRoles', (s) => s.userId === uid && s.role === role && !s.revokedAt);
    const today = now().slice(0, 10), changes = [];
    // Validate everything before changing anything.
    const taList = Array.isArray(body.taAssignments) ? body.taAssignments : [];
    taList.forEach((t) => {
      if (!M.activeEnrolment(store, t.internId, c.id)) throw new HttpError(400, 'Every TA assignment must be for an intern actively enrolled in this cohort.');
      if (t.taId && !isRole(t.taId, 'ta')) throw new HttpError(400, 'Choose a person with the Teaching Assistant role.');
    });
    const ciList = Array.isArray(body.courseInstructors) ? body.courseInstructors : [];
    ciList.forEach((x) => {
      const course = store.byId('courses', x.courseId);
      if (!course || course.programmeId !== c.programmeId) throw new HttpError(400, 'A course does not belong to this programme.');
      (x.instructorIds || []).forEach((id) => { if (!isRole(id, 'instructor')) throw new HttpError(400, 'Choose people with the Instructor role.'); });
    });
    taList.forEach((t) => {
      const cur = store.find('taAssignments', (a) => a.cohortId === c.id && a.internId === t.internId && a.status === 'active');
      if ((cur ? cur.taId : null) === (t.taId || null)) return;
      if (cur) { cur.status = t.taId ? 'reassigned' : 'ended'; cur.to = today; cur.endedBy = ctx.user.id; }
      if (t.taId) store.insert('taAssignments', { id: newId('taa'), cohortId: c.id, internId: t.internId, taId: t.taId, status: 'active', from: today, to: '', createdBy: ctx.user.id, createdAt: now() });
      changes.push({ type: 'ta', internId: t.internId, from: cur ? cur.taId : null, to: t.taId || null });
      if (t.taId) L.notify(store, t.taId, 'staffing', 'You were assigned ' + M.userName(store, t.internId) + ' in ' + c.name + '.', '/ta.html');
    });
    ciList.forEach((x) => {
      const want = Array.from(new Set(x.instructorIds || []));
      const cur = store.filter('courseInstructors', (a) => a.cohortId === c.id && a.courseId === x.courseId && a.status === 'active');
      cur.filter((a) => want.indexOf(a.instructorId) < 0).forEach((a) => { a.status = 'ended'; a.to = today; a.endedBy = ctx.user.id; changes.push({ type: 'instructor', courseId: x.courseId, removed: a.instructorId }); });
      want.filter((id) => !cur.some((a) => a.instructorId === id)).forEach((id) => {
        store.insert('courseInstructors', { id: newId('cin'), cohortId: c.id, courseId: x.courseId, instructorId: id, status: 'active', from: today, to: '', createdBy: ctx.user.id, createdAt: now() });
        changes.push({ type: 'instructor', courseId: x.courseId, added: id });
        L.notify(store, id, 'staffing', 'You were assigned to teach ' + M.courseName(store, x.courseId) + ' in ' + c.name + '.', '/instructor.html');
      });
    });
    if (changes.length) L.audit(ctx, 'cohort.staffing_changed', 'cohort', c.id, { programmeId: c.programmeId, cohortId: c.id, changes });
    store.save();
    return { ok: true, changes: changes.length };
  });

  /* Direct enrolment of an existing account (for example a second programme). */
  r.post('/api/cohorts/:id/enrolments', ({ ctx, body, params }) => {
    const c = M.cohortOf(store, params.id); P.requireProgrammeScope(ctx, c.programmeId);
    if (!P.cohortWritable(c)) throw new HttpError(409, 'Historical and archived cohorts are read-only.');
    const u = store.byId('users', body.userId); if (!u) throw new HttpError(404, 'Person not found.');
    if (P.staffRoleOf(store, u.id)) throw new HttpError(400, 'Staff accounts cannot be enrolled as interns.');
    const admitted = store.find('admissions', (a) => a.userId === u.id && a.status === 'approved');
    if (!admitted) throw new HttpError(409, 'This person has not been admitted yet. Use an invitation and the admission queue instead.');
    const adm = store.insert('admissions', { id: newId('adm'), userId: u.id, invitationId: null, programmeId: c.programmeId, cohortId: c.id, status: 'approved', source: 'direct',
      registeredAt: now(), decidedAt: now(), decidedBy: ctx.user.id, placementCohortId: c.id, history: [{ at: now(), status: 'approved', by: ctx.user.id, note: 'Direct enrolment by staff' }] });
    const e = M.createEnrolment(store, { userId: u.id, cohortId: c.id, admissionId: adm.id, source: 'direct' });
    L.audit(ctx, 'enrolment.created', 'enrolment', e.id, { programmeId: c.programmeId, cohortId: c.id, userId: u.id, source: 'direct' });
    L.notify(store, u.id, 'enrolment', 'You were enrolled in ' + c.name + '.', '/dashboard.html');
    store.save();
    return e;
  });

  r.post('/api/enrolments/:id/end', ({ ctx, body, params }) => {
    const e = store.byId('enrolments', params.id); if (!e) throw new HttpError(404, 'Enrolment not found.');
    P.requireProgrammeScope(ctx, e.programmeId);
    if (e.status !== 'active') throw new HttpError(409, 'This enrolment has already ended.');
    const status = L.oneOf(body.status || 'withdrawn', ['withdrawn', 'completed', 'suspended'], 'Status');
    e.status = status; e.endedAt = now(); e.endReason = L.str(body.reason, 500);
    if (status === 'completed') e.completedAt = now();
    store.filter('taAssignments', (t) => t.cohortId === e.cohortId && t.internId === e.userId && t.status === 'active')
      .forEach((t) => { t.status = 'ended'; t.to = now().slice(0, 10); });
    L.audit(ctx, 'enrolment.ended', 'enrolment', e.id, { programmeId: e.programmeId, cohortId: e.cohortId, userId: e.userId, status, reason: e.endReason });
    store.save();
    return e;
  });

  /* ---------------- site content and settings ---------------- */
  r.get('/api/content', () => store.db.content || {});
  r.put('/api/content', ({ ctx, body }) => {
    P.requireRole(ctx, ['admin', 'manager']);
    const arr = (v) => (Array.isArray(v) ? v : []);
    store.db.content = Object.assign({}, store.db.content, {
      announcements: arr(body.announcements).slice(0, 50).map((a) => ({ date: L.isoDate(a.date), text: L.required(a.text, 'Announcement', 1000), public: a.public !== false })),
      resources: arr(body.resources).slice(0, 40).map((x) => ({ title: L.required(x.title, 'Resource title', 200), text: L.str(x.text, 1000),
        links: arr(x.links).slice(0, 20).map((l) => ({ label: L.str(l.label, 200), url: L.safeUrl(l.url) })) })),
      contacts: arr(body.contacts).slice(0, 30).map((x) => ({ need: L.str(x.need, 200), contact: L.str(x.contact, 200), email: L.validEmail(L.normEmail(x.email)) ? L.normEmail(x.email) : '' })),
      typingTestUrl: L.safeUrl(body.typingTestUrl)
    });
    L.audit(ctx, 'content.updated', 'content', 'site', {});
    store.save();
    return store.db.content;
  });

  r.get('/api/settings', ({ ctx }) => { P.requirePower(ctx); return store.db.settings; });
  r.put('/api/settings', ({ ctx, body }) => {
    P.requireAdmin(ctx);
    const s = store.db.settings, p = body.policy || {};
    s.inviteExpiryDays = Math.max(1, Math.min(60, +body.inviteExpiryDays || s.inviteExpiryDays));
    const below = body.attendanceFollowUpBelow; // 0 is a valid value: never flag on attendance
    if (below !== undefined && below !== null && below !== '' && Number.isFinite(+below)) s.attendanceFollowUpBelow = Math.max(0, Math.min(100, +below));
    s.policy = {
      managerScope: p.managerScope === 'programmes' ? 'programmes' : 'organisation',
      managerCanStaff: !!p.managerCanStaff, coordinatorCanStaff: !!p.coordinatorCanStaff, powerUsersCanReview: !!p.powerUsersCanReview
    };
    L.audit(ctx, 'settings.updated', 'settings', 'org', { policy: s.policy, inviteExpiryDays: s.inviteExpiryDays });
    store.save();
    return s;
  });
};
