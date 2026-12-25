'use strict';
/*
 * Seed data.
 *
 * Demo mode: six programmes, curriculum versions, 13 cohorts across all four
 * lifecycle stages, fictional staff and interns (example.test addresses only),
 * invitations, admissions, multiple enrolments, submissions, TA and Instructor
 * reviews, attendance, progress and notifications. Everything is labelled as
 * sample content. All demo accounts use the password "demo1234".
 *
 * Production mode (HUB_DEMO_MODE=0): programmes, courses, starter curricula and
 * site content only, no people. Create the first Admin with
 *   node server/create-admin.js
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { newId } = require('./store');
const C = require('./crypto');

const TODAY = () => new Date().toISOString().slice(0, 10);
const DAY = 864e5;
function addDays(iso, n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10); }
function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function bookkeepingCurriculum() {
  const w = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'content', 'bookkeeping-curriculum.js'), 'utf8'), { window: w });
  return w.HUB_CURRICULUM;
}

/* Sample curricula for programmes MRP has not supplied yet. Clearly labelled. */
const SAMPLE_TOPICS = {
  finance: ['Orientation and the finance function', 'Reading financial statements', 'Spreadsheet modelling basics', 'Ratio analysis', 'Budgeting and forecasting', 'Capstone: company snapshot'],
  'commercial-real-estate': ['Orientation and property types', 'Leases and tenants', 'Market research basics', 'Valuation approaches', 'Deal analysis', 'Capstone: property brief'],
  entrepreneurship: ['Orientation and the founder mindset', 'Finding a customer problem', 'Testing ideas cheaply', 'Small business finances', 'Pitching and storytelling', 'Capstone: venture plan'],
  'travel-tourism': ['Orientation and the tourism industry', 'Destination knowledge', 'Booking systems and itineraries', 'Customer service in travel', 'Sustainable tourism', 'Capstone: itinerary project'],
  'medical-billing-coding': ['Orientation and healthcare basics', 'Medical terminology', 'ICD-10-CM coding basics', 'CPT and HCPCS coding', 'Claims and reimbursement', 'Capstone: coding audit practice']
};

function sampleCurriculum(slug, courses) {
  const topics = SAMPLE_TOPICS[slug];
  const weeks = topics.map((t, i) => ({
    title: t,
    summary: 'Sample content (to be replaced when MRP supplies the curriculum): an introduction to ' + t.toLowerCase() + '.',
    objectives: ['Describe the key ideas of ' + t.toLowerCase(), 'Apply them in a short practical task', 'Reflect on how they connect to your internship goals'],
    sessions: courses.map((c) => ({ course: c.name, topic: t + ' (' + c.name + ')', points: ['Key concepts', 'Worked example', 'Questions and practice'] })),
    materials: [{ type: 'Reading', label: 'Sample reading: ' + t, url: '' }, { type: 'Video', label: 'Sample video: ' + t, url: '' }, { type: 'Slides', label: 'Session slides (week ' + (i + 1) + ')', url: '' }],
    study: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'].map((d, k) => ({ day: d, task: ['Read the week\'s material', 'Watch the video and take notes', 'Complete the practice task', 'Review and prepare questions'][k], mins: 60 })),
    terms: [{ term: 'Sample term', def: 'Placeholder definition until MRP supplies the real glossary.' }],
    quiz: [{ q: 'This week\'s content is:', options: ['Official MRP curriculum', 'Sample content for the demonstration', 'An external course'], answer: 1, explain: 'All non-Bookkeeping programme content is sample content.' }],
    test: '', note: 'Sample content for the stakeholder demonstration.'
  }));
  const assignments = topics.map((t, i) => ({ week: i + 1, courseId: courses[i % courses.length].id, title: 'Week ' + (i + 1) + ' task: ' + t, instructions: 'Sample assignment. Submit a link to a short document (1-2 pages) applying this week\'s ideas.', dueOffsetDays: 6 }));
  return { weeks, assignments };
}

const PROGRAMMES = [
  { slug: 'finance', name: 'Finance Internship', tagline: 'Analyse, model and communicate financial information.', duration: '14 weeks (sample)',
    courses: ['Financial Analysis', 'Excel for Finance', 'Professional Skills'], metrics: { modules: true, quizzes: true, milestoneTests: true, certifications: false, typingWpm: false, attendance: true },
    certifications: [], tests: ['Financial statements check'] },
  { slug: 'commercial-real-estate', name: 'Commercial Real Estate Internship', tagline: 'Learn how commercial property is researched, valued and managed.', duration: '12 weeks (sample)',
    courses: ['Real Estate Fundamentals', 'Property Valuation', 'Professional Skills'], metrics: { modules: true, quizzes: true, milestoneTests: false, certifications: false, typingWpm: false, attendance: true },
    certifications: [], tests: [] },
  { slug: 'entrepreneurship', name: 'Entrepreneurship Internship', tagline: 'Turn ideas into tested, practical small-business plans.', duration: '12 weeks (sample)',
    courses: ['Venture Design', 'Small Business Finance', 'Professional Skills'], metrics: { modules: true, quizzes: false, milestoneTests: false, certifications: false, typingWpm: false, attendance: true },
    certifications: [], tests: [] },
  { slug: 'travel-tourism', name: 'Travel and Tourism Internship', tagline: 'Plan journeys and deliver excellent traveller experiences.', duration: '10 weeks (sample)',
    courses: ['Tourism Operations', 'Customer Experience', 'Professional Skills'], metrics: { modules: true, quizzes: true, milestoneTests: false, certifications: true, typingWpm: false, attendance: true },
    certifications: ['Customer service certificate (sample)'], tests: [] },
  { slug: 'bookkeeping-accounting', name: 'Bookkeeping/Accounting Internship', tagline: 'Learn. Practise. Grow. Prepare for opportunities.', duration: '15 weeks',
    courses: ['Accounting', 'QuickBooks Online', 'Disciple Soft Skills'], metrics: { modules: true, quizzes: true, milestoneTests: true, certifications: true, typingWpm: true, attendance: true },
    certifications: ['QuickBooks Online Level 1', 'QuickBooks Online Level 2', 'Intuit Bookkeeping'], tests: ['Accounting milestone test', 'QuickBooks milestone test'] },
  { slug: 'medical-billing-coding', name: 'Medical Billing and Coding', tagline: 'Build accurate coding and claims skills for healthcare offices.', duration: '16 weeks (sample)',
    courses: ['Medical Terminology', 'Coding Systems (ICD-10 and CPT)', 'Billing and Claims'], metrics: { modules: true, quizzes: true, milestoneTests: true, certifications: true, typingWpm: true, attendance: true },
    certifications: ['Coding practice certificate (sample)'], tests: ['Coding accuracy check'] }
];

const CONTENT = {
  announcements: [
    { date: '2026-12-16', text: 'Bookkeeping/Accounting Cohort 13 finished on 16 December. Thank you all! Their records stay available as a historical cohort.', public: true },
    { date: '2026-12-01', text: 'Medical Billing and Coding Cohort 2 has started. Welcome!', public: true },
    { date: '2026-11-30', text: 'Bookkeeping/Accounting Cohort 14 is under way. Live sessions are on Tuesdays, Wednesdays and Fridays (Mountain Time).', public: true }
  ],
  resources: [
    { title: 'Getting started', text: 'How the Hub works: your enrolments, weekly modules, assignments and feedback.', links: [{ label: 'Support and contacts', url: '' }] },
    { title: 'Meeting recordings', text: 'Organised by cohort, date and topic.', links: [{ label: 'Recordings folder (link coming soon)', url: '' }] }
  ],
  contacts: [
    { need: 'Lessons, assignments, attendance', contact: 'Your Teaching Assistant', email: '' },
    { need: 'Assignment decisions and course content', contact: 'Your course Instructor', email: '' },
    { need: 'Admission, enrolment and programme information', contact: 'Programme Coordinator', email: '' }
  ],
  typingTestUrl: 'https://monkeytype.com/',
  homeClips: [
    { label: 'Learn', text: 'Weekly lessons and independent study, at your own pace.', alt: 'A young Black woman studying on a laptop in a library',
      src: 'https://videos.pexels.com/video-files/5939918/5939918-sd_960_540_25fps.mp4', poster: 'https://images.pexels.com/videos/5939918/pexels-photo-5939918.jpeg?auto=compress&cs=tinysrgb&w=640', page: 'https://www.pexels.com/video/woman-using-a-laptop-in-a-library-5939918/' },
    { label: 'Practise', text: 'Hands-on practice every week, with feedback from your TA and Instructor.', alt: 'Hands working a calculator beside a notebook',
      src: 'https://videos.pexels.com/video-files/7490517/7490517-sd_960_540_30fps.mp4', poster: 'https://images.pexels.com/videos/7490517/pexels-photo-7490517.jpeg?auto=compress&cs=tinysrgb&w=640', page: 'https://www.pexels.com/video/person-using-a-calculator-7490517/' },
    { label: 'Grow', text: 'Teamwork, mentoring and professional skills for your career.', alt: 'A team of young Black professionals in a meeting',
      src: 'https://videos.pexels.com/video-files/9365449/9365449-sd_960_540_25fps.mp4', poster: 'https://images.pexels.com/videos/9365449/pexels-photo-9365449.jpeg?auto=compress&cs=tinysrgb&w=640', page: 'https://www.pexels.com/video/people-having-a-meeting-9365449/' }
  ]
};

function catalogue(db, at) {
  const byslug = {};
  PROGRAMMES.forEach((p, i) => {
    const prog = { id: 'prg_' + p.slug.replace(/-/g, '_'), slug: p.slug, name: p.name, tagline: p.tagline, duration: p.duration, order: i + 1, status: 'active',
      sample: p.slug !== 'bookkeeping-accounting', createdAt: at, metrics: p.metrics, certifications: p.certifications, tests: p.tests,
      description: p.slug === 'bookkeeping-accounting'
        ? 'A 15-week internship in bookkeeping and accounting: weekly lessons in Accounting, QuickBooks Online and Disciple Soft Skills, with assignments reviewed by Teaching Assistants and Instructors. (Curriculum content is starter material until MRP confirms it.)'
        : 'Sample description for the demonstration. MRP will supply the official programme description, curriculum and admission details.',
      objectives: p.slug === 'bookkeeping-accounting'
        ? ['Record and report financial transactions accurately', 'Use QuickBooks Online for everyday bookkeeping', 'Communicate professionally with clients and teams']
        : ['Sample objective: build practical, job-ready skills', 'Sample objective: complete reviewed weekly assignments', 'Sample objective: develop professional communication'],
      admissionInfo: 'Admission is by invitation only. The Internship team sends a personal invitation link; after you register, a Coordinator reviews and approves your admission.',
      resources: [{ title: p.name + ' resources', text: 'Programme resources will be listed here.', public: false, links: [] }] };
    db.programmes.push(prog);
    const courses = p.courses.map((name, k) => ({ id: 'crs_' + p.slug.replace(/-/g, '_') + '_' + (k + 1), programmeId: prog.id, name, description: '', status: 'active', createdAt: at }));
    db.courses.push(...courses);
    byslug[p.slug] = { prog, courses };
  });

  // Bookkeeping: v1 from the original prototype curriculum; v2 adds a note (shows that cohorts keep their own snapshot).
  const bk = byslug['bookkeeping-accounting'];
  const cur = bookkeepingCurriculum();
  const courseFor = (label) => bk.courses.find((c) => c.name.toLowerCase().indexOf(label.toLowerCase().split(' ')[0]) >= 0) || bk.courses[0];
  const weeks = cur.map((w) => { const c = JSON.parse(JSON.stringify(w)); delete c.assignment; return c; });
  const asg = cur.map((w, i) => ({ week: i + 1, courseId: courseFor(w.assignment.course).id, title: w.assignment.task, instructions: w.assignment.details || '', dueOffsetDays: 6 }));
  db.curricula.push({ id: 'cur_bk_v1', programmeId: bk.prog.id, label: 'v1', status: 'published', sample: false, weeks, assignments: asg, createdAt: '2026-08-01T12:00:00.000Z', publishedAt: '2026-08-01T12:00:00.000Z', basedOn: null });
  const weeks2 = JSON.parse(JSON.stringify(weeks)); weeks2[0].note = 'Cohort 14 and later: meet your Teaching Assistant in the first Friday session.';
  db.curricula.push({ id: 'cur_bk_v2', programmeId: bk.prog.id, label: 'v2', status: 'published', sample: false, weeks: weeks2, assignments: JSON.parse(JSON.stringify(asg)), createdAt: '2026-11-01T12:00:00.000Z', publishedAt: '2026-11-01T12:00:00.000Z', basedOn: 'cur_bk_v1' });
  Object.keys(SAMPLE_TOPICS).forEach((slug) => {
    const s = sampleCurriculum(slug, byslug[slug].courses);
    db.curricula.push({ id: 'cur_' + slug.replace(/-/g, '_') + '_v1', programmeId: byslug[slug].prog.id, label: 'v1', status: 'published', sample: true, weeks: s.weeks, assignments: s.assignments, createdAt: at, publishedAt: at, basedOn: null });
  });
  return byslug;
}

function run(store, opts) {
  opts = opts || {};
  const db = store.empty();
  const at = new Date().toISOString();
  db.content = JSON.parse(JSON.stringify(CONTENT));
  const P = catalogue(db, at);
  if (!opts.demoMode) { store.replace(db); return; }
  const rand = rng(20261222);
  const today = TODAY();
  const pw = C.hashPassword('demo1234'); // one hash for every fictional demo account (demo only)

  function user(id, name, email, extra) {
    const u = Object.assign({ id, name, email, emailVerified: true, passwordHash: pw, status: 'active', createdAt: '2026-08-15T09:00:00.000Z', demo: true }, extra || {});
    db.users.push(u); return u;
  }
  function role(userId, r, programmeIds) { db.staffRoles.push({ id: newId('srl'), userId, role: r, programmeIds: programmeIds || [], createdAt: '2026-08-15T09:00:00.000Z', createdBy: 'usr_admin' }); }

  // ---- staff ----
  user('usr_admin', 'Adaeze Okafor', 'admin@example.test', { demoLogin: 'Admin' }); role('usr_admin', 'admin');
  user('usr_manager', 'Kwame Asante', 'manager@example.test', { demoLogin: 'Manager' }); role('usr_manager', 'manager');
  user('usr_coord', 'Thandiwe Nkosi', 'coordinator@example.test', { demoLogin: 'Coordinator (Bookkeeping, Finance)' }); role('usr_coord', 'coordinator', [P['bookkeeping-accounting'].prog.id, P.finance.prog.id]);
  user('usr_coord2', 'Mateo Rivera', 'coordinator.health@example.test', { demoLogin: 'Coordinator (Medical Billing, Travel)' }); role('usr_coord2', 'coordinator', [P['medical-billing-coding'].prog.id, P['travel-tourism'].prog.id]);
  const instructors = [
    ['usr_inst_acc', 'Samuel Mensah', 'instructor.accounting@example.test', 'Instructor (Accounting)'],
    ['usr_inst_qbo', 'Grace Boateng', 'instructor.quickbooks@example.test', 'Instructor (QuickBooks)'],
    ['usr_inst_soft', 'Daniel Osei', 'instructor.softskills@example.test', 'Instructor (Soft Skills)'],
    ['usr_inst_fin', 'Priya Raman', 'instructor.finance@example.test', null],
    ['usr_inst_cre', 'Jonas Weber', 'instructor.realestate@example.test', null],
    ['usr_inst_ent', 'Nadia Haddad', 'instructor.ventures@example.test', null],
    ['usr_inst_mbc', 'Helen Achieng', 'instructor.medical@example.test', null],
    ['usr_inst_trv', 'Tomas Silva', 'instructor.travel@example.test', null]
  ];
  instructors.forEach(([id, n, e, l]) => { user(id, n, e, l ? { demoLogin: l } : {}); role(id, 'instructor'); });
  [['usr_ta1', 'Efua Sarpong', 'ta@example.test', 'Teaching Assistant'], ['usr_ta2', 'Kofi Darko', 'ta2@example.test', null], ['usr_ta3', 'Lerato Mokoena', 'ta3@example.test', null]]
    .forEach(([id, n, e, l]) => { user(id, n, e, l ? { demoLogin: l } : {}); role(id, 'ta'); });

  // ---- cohorts ----
  const cohortDefs = [
    ['coh_bk12', 'bookkeeping-accounting', 'Cohort 12', 'archived', '2026-04-06', 'cur_bk_v1'],
    ['coh_bk13', 'bookkeeping-accounting', 'Cohort 13', 'historical', '2026-09-09', 'cur_bk_v1'],
    ['coh_bk14', 'bookkeeping-accounting', 'Cohort 14', 'active', '2026-11-30', 'cur_bk_v2'],
    ['coh_bk15', 'bookkeeping-accounting', 'Cohort 15', 'planning', '2027-04-05', 'cur_bk_v2'],
    ['coh_fin1', 'finance', 'Finance Cohort 2026-B', 'active', '2026-11-02', null],
    ['coh_fin2', 'finance', 'Finance Cohort 2027-A', 'planning', '2027-03-01', null],
    ['coh_cre3', 'commercial-real-estate', 'CRE Cohort 3', 'historical', '2026-06-01', null],
    ['coh_cre4', 'commercial-real-estate', 'CRE Cohort 4', 'active', '2026-12-07', null],
    ['coh_ent1', 'entrepreneurship', 'Venture Cohort 1', 'active', '2026-11-16', null],
    ['coh_trv0', 'travel-tourism', 'Travel Pilot Cohort', 'archived', '2026-03-02', null],
    ['coh_trv1', 'travel-tourism', 'Travel Cohort 1', 'planning', '2027-02-01', null],
    ['coh_mbc1', 'medical-billing-coding', 'MBC Cohort 1', 'historical', '2026-05-04', null],
    ['coh_mbc2', 'medical-billing-coding', 'MBC Cohort 2', 'active', '2026-12-01', null]
  ];
  const cohorts = {};
  cohortDefs.forEach(([id, slug, name, status, start, curId]) => {
    const { prog, courses } = P[slug];
    const curriculumId = curId || 'cur_' + slug.replace(/-/g, '_') + '_v1';
    const cur = db.curricula.find((c) => c.id === curriculumId);
    const weeks = slug === 'bookkeeping-accounting' ? 15 : cur.weeks.length * 2;
    const schedule = slug === 'bookkeeping-accounting'
      ? [{ courseId: courses[1].id, day: 'Tuesday', time: '10:00 am MT', zoom: '', note: '' }, { courseId: courses[2].id, day: 'Wednesday', time: '10:00 am MT', zoom: '', note: '' }, { courseId: courses[0].id, day: 'Friday', time: '9:30 am MT', zoom: '', note: '' }]
      : courses.map((c, k) => ({ courseId: c.id, day: ['Monday', 'Wednesday', 'Thursday'][k], time: ['11:00 am MT', '11:00 am MT', '9:00 am MT'][k], zoom: '', note: 'Sample schedule' }));
    const c = { id, programmeId: prog.id, name, status, startDate: start, endDate: addDays(start, weeks * 7 - 5), curriculumId, schedule,
      timezoneNote: 'Times are in Mountain Time (MT). Check your calendar invitation for the time where you are.', createdAt: '2026-03-01T09:00:00.000Z', createdBy: 'usr_coord' };
    db.cohorts.push(c); cohorts[id] = c;
    // Published assignments copied from the curriculum snapshot.
    const s = Date.parse(start + 'T00:00:00Z');
    cur.assignments.forEach((a, i) => {
      const fields = { title: a.title, instructions: a.instructions, week: a.week, dueDate: new Date(s + ((a.week - 1) * 7 + a.dueOffsetDays) * DAY).toISOString().slice(0, 10) };
      const vid = newId('ver');
      db.assignments.push({ id: 'asg_' + id + '_' + (i + 1), cohortId: id, programmeId: prog.id, courseId: a.courseId, status: 'published', order: i,
        published: Object.assign({ versionId: vid }, fields), createdAt: c.createdAt,
        versions: [{ id: vid, n: 1, kind: 'create', fields, state: 'approved', authorId: 'usr_coord', createdAt: c.createdAt, submittedAt: c.createdAt, decision: { by: 'usr_coord', at: c.createdAt, action: 'approve', comment: 'Copied from curriculum ' + cur.label } }] });
    });
  });

  // ---- course instructors ----
  const ci = (cohortId, courseIdx, instId) => {
    const c = cohorts[cohortId], course = db.courses.filter((x) => x.programmeId === c.programmeId)[courseIdx];
    db.courseInstructors.push({ id: newId('cin'), cohortId, courseId: course.id, instructorId: instId, status: 'active', from: c.startDate, to: '', createdBy: 'usr_coord', createdAt: c.createdAt });
  };
  ['coh_bk12', 'coh_bk13', 'coh_bk14', 'coh_bk15'].forEach((id) => { ci(id, 0, 'usr_inst_acc'); ci(id, 2, 'usr_inst_soft'); });
  ['coh_bk13', 'coh_bk14'].forEach((id) => ci(id, 1, 'usr_inst_qbo'));
  ['coh_fin1', 'coh_fin2'].forEach((id) => { ci(id, 0, 'usr_inst_fin'); ci(id, 1, 'usr_inst_fin'); ci(id, 2, 'usr_inst_soft'); });
  ['coh_cre3', 'coh_cre4'].forEach((id) => { ci(id, 0, 'usr_inst_cre'); ci(id, 1, 'usr_inst_cre'); ci(id, 2, 'usr_inst_soft'); });
  ci('coh_ent1', 0, 'usr_inst_ent'); ci('coh_ent1', 1, 'usr_inst_ent'); ci('coh_ent1', 2, 'usr_inst_soft');
  ['coh_trv0', 'coh_trv1'].forEach((id) => { ci(id, 0, 'usr_inst_trv'); ci(id, 1, 'usr_inst_trv'); });
  ['coh_mbc1', 'coh_mbc2'].forEach((id) => { ci(id, 0, 'usr_inst_mbc'); ci(id, 1, 'usr_inst_mbc'); ci(id, 2, 'usr_inst_mbc'); });

  // ---- interns (fictional names) ----
  const FIRST = ['Abena', 'Kojo', 'Zanele', 'Tunde', 'Amina', 'Chidi', 'Naledi', 'Yusuf', 'Esi', 'Musa', 'Fatou', 'Kwesi', 'Lindiwe', 'Ifeoma', 'Jabari', 'Akosua', 'Sipho', 'Halima', 'Nana', 'Obinna', 'Rutendo', 'Selam', 'Baraka', 'Imani', 'Delali', 'Wanjiru', 'Ayo', 'Thabo', 'Mariam', 'Kofi', 'Nia', 'Emeka', 'Zola', 'Ama', 'Bisi', 'Kamau'];
  const LAST = ['Agyeman', 'Bello', 'Dlamini', 'Eze', 'Fofana', 'Gyasi', 'Hassan', 'Ibrahim', 'Juma', 'Kariuki', 'Lamptey', 'Mahlangu', 'Nwosu', 'Opoku', 'Phiri', 'Quaye', 'Sesay', 'Tetteh', 'Uche', 'Wanjala', 'Yeboah', 'Zulu'];
  let ni = 0;
  function intern(extra) {
    const f = FIRST[ni % FIRST.length], l = LAST[(ni * 7) % LAST.length]; ni++;
    const id = 'usr_int_' + ni;
    return user(id, f + ' ' + l, (f + '.' + l).toLowerCase() + ni + '@example.test', extra);
  }
  function enrol(u, cohortId, status) {
    const c = cohorts[cohortId];
    const adm = { id: newId('adm'), userId: u.id, invitationId: null, programmeId: c.programmeId, cohortId, status: 'approved', source: 'seed',
      registeredAt: addDays(c.startDate, -20) + 'T10:00:00.000Z', decidedAt: addDays(c.startDate, -14) + 'T10:00:00.000Z', decidedBy: 'usr_coord', placementCohortId: cohortId,
      history: [{ at: addDays(c.startDate, -20) + 'T10:00:00.000Z', status: 'pending', by: u.id }, { at: addDays(c.startDate, -14) + 'T10:00:00.000Z', status: 'approved', by: 'usr_coord', placementCohortId: cohortId }] };
    db.admissions.push(adm);
    const ended = status !== 'active';
    const e = { id: newId('enr'), userId: u.id, programmeId: c.programmeId, cohortId, admissionId: adm.id, source: 'admission', status,
      startedAt: c.startDate + 'T00:00:00.000Z', endedAt: ended ? c.endDate + 'T00:00:00.000Z' : null, completedAt: status === 'completed' ? c.endDate + 'T00:00:00.000Z' : null };
    db.enrolments.push(e); return e;
  }
  function ta(cohortId, internId, taId) {
    db.taAssignments.push({ id: newId('taa'), cohortId, internId, taId, status: 'active', from: cohorts[cohortId].startDate, to: '', createdBy: 'usr_coord', createdAt: cohorts[cohortId].createdAt });
  }

  const demoIntern = user('usr_intern', 'Ama Owusu', 'intern@example.test', { demoLogin: 'Intern' });
  const rosters = {};
  function fill(cohortId, n, status, tas) {
    rosters[cohortId] = rosters[cohortId] || [];
    for (let i = 0; i < n; i++) {
      const u = intern(); const e = enrol(u, cohortId, status); rosters[cohortId].push(e);
      if (tas) ta(cohortId, u.id, tas[i % tas.length]);
    }
  }
  // Demo intern: two programmes at once (Bookkeeping Cohort 14 and Venture Cohort 1).
  rosters.coh_bk14 = [enrol(demoIntern, 'coh_bk14', 'active')]; ta('coh_bk14', demoIntern.id, 'usr_ta1');
  rosters.coh_ent1 = [enrol(demoIntern, 'coh_ent1', 'active')]; ta('coh_ent1', demoIntern.id, 'usr_ta2');
  fill('coh_bk14', 7, 'active', ['usr_ta1', 'usr_ta1', 'usr_ta2']);
  fill('coh_bk13', 6, 'completed', ['usr_ta1', 'usr_ta2']);
  fill('coh_bk12', 3, 'completed', ['usr_ta2']);
  fill('coh_fin1', 5, 'active', ['usr_ta2']);
  fill('coh_cre4', 4, 'active', ['usr_ta3']);
  fill('coh_cre3', 3, 'completed', ['usr_ta3']);
  fill('coh_ent1', 3, 'active', ['usr_ta2']);
  fill('coh_mbc2', 5, 'active', ['usr_ta3']);
  fill('coh_mbc1', 3, 'completed', ['usr_ta3']);
  fill('coh_trv0', 2, 'completed', null);
  // A Cohort 13 graduate who continues in Finance (sequential enrolments in two programmes).
  const grad = db.users.find((u) => u.id === rosters.coh_bk13[0].userId);
  rosters.coh_fin1.push(enrol(grad, 'coh_fin1', 'active')); ta('coh_fin1', grad.id, 'usr_ta2');
  // One withdrawn intern for reporting.
  rosters.coh_bk14[rosters.coh_bk14.length - 1].status = 'withdrawn';
  rosters.coh_bk14[rosters.coh_bk14.length - 1].endedAt = '2026-12-15T00:00:00.000Z';
  db.taAssignments.filter((t) => t.internId === rosters.coh_bk14[rosters.coh_bk14.length - 1].userId).forEach((t) => { t.status = 'ended'; t.to = '2026-12-15'; });

  // ---- submissions, reviews, progress, attendance ----
  const quality = {}; // per intern: chance of on-time, good work
  db.enrolments.forEach((e) => { quality[e.id] = 0.55 + rand() * 0.45; });
  quality[rosters.coh_bk14[2].id] = 0.35; // a struggling intern -> follow-up flags
  const reviewers = (cohortId, courseId, internId) => ({
    ta: (db.taAssignments.find((t) => t.cohortId === cohortId && t.internId === internId && t.status === 'active') || {}).taId,
    inst: (db.courseInstructors.find((x) => x.cohortId === cohortId && x.courseId === courseId && x.status === 'active') || {}).instructorId
  });
  function tsAt(dateIso, hour) { return dateIso + 'T' + String(hour).padStart(2, '0') + ':' + String(Math.floor(rand() * 60)).padStart(2, '0') + ':00.000Z'; }

  db.enrolments.forEach((e) => {
    const c = cohorts[e.cohortId];
    if (c.status === 'planning') return;
    const asgs = db.assignments.filter((a) => a.cohortId === c.id);
    const q = quality[e.id];
    const end = e.endedAt ? e.endedAt.slice(0, 10) : today;
    asgs.forEach((a) => {
      const due = a.published.dueDate;
      const historical = c.status === 'historical' || c.status === 'archived';
      if (due > today && !historical) return; // not due yet
      if (due > end && e.status === 'withdrawn') return;
      if (rand() > q + 0.15) return; // missing
      const late = rand() > q;
      const subDate = addDays(due, late ? 2 : -1 - Math.floor(rand() * 3));
      if (subDate > today) return;
      const s = { id: newId('sub'), assignmentId: a.id, enrolmentId: e.id, userId: e.userId, cohortId: c.id, programmeId: c.programmeId, courseId: a.courseId,
        link: 'https://example.com/sample-work/' + a.id + '/' + e.userId, note: '', fileId: null, attempt: 1, submittedAt: tsAt(subDate, 14 + Math.floor(rand() * 6)),
        taStatus: 'pending', instructorDecision: 'pending', officialStatus: 'submitted' };
      db.submissions.push(s);
      const rv = reviewers(c.id, a.courseId, e.userId);
      const age = (Date.parse(today) - Date.parse(subDate)) / DAY;
      const good = rand() < q + 0.2;
      if (rv.ta && (historical || age > 1.5 || rand() < 0.3)) {
        db.reviews.push({ id: newId('rev'), submissionId: s.id, reviewerId: rv.ta, role: 'ta', status: good ? 'reviewed' : 'needs_revision',
          comment: good ? 'Clear and well organised. Your totals reconcile and the explanation is easy to follow.' : 'Good start. Check the totals in section 2 and explain each step before resubmitting.',
          recommendations: good ? 'Next time, add a one-line summary at the top.' : 'Re-read the worked example in this week\'s module.', createdAt: tsAt(addDays(subDate, 1), 16) });
        s.taStatus = good ? 'reviewed' : 'needs_revision';
      }
      if (rv.inst && (historical || (age > 3 && rand() < 0.75))) {
        const dec = good || historical ? 'accepted' : 'revision_required';
        db.reviews.push({ id: newId('rev'), submissionId: s.id, reviewerId: rv.inst, role: 'instructor', status: dec,
          comment: dec === 'accepted' ? 'Accepted. Meets the requirements for this week.' : 'Please revise using your TA\'s notes and resubmit by the end of the week.', recommendations: '', createdAt: tsAt(addDays(subDate, 2), 18) });
        s.instructorDecision = dec; s.officialStatus = dec;
      }
    });
    // Module progress for weeks already reached.
    const cur = db.curricula.find((x) => x.id === c.curriculumId);
    const reached = Math.max(0, Math.min(cur.weeks.length, Math.floor((Date.parse(end) - Date.parse(c.startDate)) / (7 * DAY)) + 1));
    const modules = {};
    for (let w = 1; w <= reached; w++) {
      if (rand() > q + 0.1) continue;
      const wk = cur.weeks[w - 1], done = {};
      wk.materials.forEach((_, i) => { done['m' + i] = true; }); wk.study.forEach((_, i) => { done['s' + i] = true; });
      const total = wk.quiz.length;
      modules[w] = { done, complete: w < reached || rand() < 0.5, quiz: total ? { best: Math.max(0, Math.min(total, Math.round(total * (q + rand() * 0.3)))), last: 0, total, at: c.startDate } : undefined };
    }
    const prog = db.programmes.find((p) => p.id === c.programmeId);
    const wpm = prog.metrics.typingWpm ? Array.from({ length: Math.min(6, reached) }, (_, i) => ({ wpm: Math.round(28 + q * 20 + i * 3 + rand() * 6), date: addDays(c.startDate, i * 7 + 3) })) : [];
    const certs = {}; (prog.certifications || []).forEach((name, i) => { if (reached > 6 + i * 4) certs[name] = rand() < q ? 'Passed' : 'In progress'; });
    db.progress.push({ id: e.id, userId: e.userId, cohortId: c.id, programmeId: c.programmeId, data: { modules, certs, wpm }, updatedAt: at });
    // Attendance per scheduled session.
    const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    for (let d = c.startDate; d <= end && d <= c.endDate && d < today; d = addDays(d, 1)) {
      const dow = DOW[new Date(d + 'T00:00:00Z').getUTCDay()];
      c.schedule.filter((s) => s.day === dow).forEach((s) => {
        const rv = reviewers(c.id, s.courseId, e.userId);
        const r = rand();
        db.attendance.push({ id: newId('att'), cohortId: c.id, programmeId: c.programmeId, courseId: s.courseId, internId: e.userId, date: d,
          status: r < q + 0.25 ? 'present' : r < q + 0.32 ? 'excused' : 'absent', recordedBy: rv.ta || rv.inst || 'usr_coord', recordedAt: d + 'T20:00:00.000Z' });
      });
    }
  });

  // An assignment proposal waiting for approval, and an Instructor draft.
  const pendingA = db.assignments.find((a) => a.id === 'asg_coh_bk14_5');
  pendingA.versions.push({ id: newId('ver'), n: 2, kind: 'edit', fields: Object.assign({}, pendingA.published, { instructions: (pendingA.published.instructions || '') + ' Include a screenshot of the Profit and Loss report.' }),
    state: 'pending', authorId: 'usr_inst_qbo', createdAt: at, submittedAt: at });
  delete pendingA.versions[1].fields.versionId;
  const bk14 = cohorts.coh_bk14, acc = db.courses.find((c) => c.programmeId === bk14.programmeId && c.name === 'Accounting');
  db.assignments.push({ id: 'asg_coh_bk14_extra', cohortId: bk14.id, programmeId: bk14.programmeId, courseId: acc.id, status: 'unpublished', published: null, createdAt: at, order: 99,
    versions: [{ id: newId('ver'), n: 1, kind: 'create', fields: { title: 'Optional: bank reconciliation challenge', instructions: 'Reconcile the sample bank statement and explain two differences.', week: 6, dueDate: addDays(bk14.startDate, 40) },
      state: 'draft', authorId: 'usr_inst_acc', createdAt: at, updatedAt: at }] });

  // ---- invitations, batches, pending admissions ----
  const keys = opts.keys;
  function invitation(email, cohortId, status, createdDaysAgo, batchId) {
    const token = C.randomToken();
    const created = new Date(Date.now() - createdDaysAgo * DAY).toISOString();
    const inv = { id: newId('inv'), kind: 'intern', email, programmeId: cohorts[cohortId].programmeId, cohortId, role: null, programmeIds: [],
      tokenHash: C.sha256(token), tokenEnc: keys ? keys.encrypt(token) : '', status: status === 'expired' ? 'sent' : status,
      expiresAt: new Date(Date.parse(created) + 7 * DAY).toISOString(), batchId: batchId || null, previousInvitationId: null, invitedBy: 'usr_coord', createdAt: created,
      history: [{ at: created, action: 'created', by: 'usr_coord' }, { at: created, action: status === 'failed' ? 'email_failed' : 'email_sent', by: null }] };
    if (status === 'revoked') inv.history.push({ at: created, action: 'revoked', by: 'usr_coord', reason: 'Sent to the wrong address' });
    db.invitations.push(inv);
    db.outbox.push({ id: newId('out'), to: email, subject: 'Your invitation to the MRP Internship Hub', invitationId: inv.id, batchId: inv.batchId, createdAt: created, simulated: true,
      status: status === 'failed' ? 'failed' : 'delivered-simulated', error: status === 'failed' ? 'Simulated delivery failure (test address)' : null,
      body: 'You have been invited to join the ' + P[Object.keys(P).find((k) => P[k].prog.id === inv.programmeId)].prog.name + ' (' + cohorts[cohortId].name + ').\n\nOpen this personal link to accept (it expires on ' + inv.expiresAt.slice(0, 10) + ' and can be used once):\n{{invitation_link}}\n\nIf you did not expect this message you can ignore it.' });
    return inv;
  }
  const b1 = { id: newId('bat'), programmeId: cohorts.coh_bk15.programmeId, cohortId: 'coh_bk15', createdBy: 'usr_coord', createdAt: new Date(Date.now() - 2 * DAY).toISOString(), source: 'pasted list', results: [] };
  db.invitationBatches.push(b1);
  [['lebo.khumalo@example.test', 'sent'], ['kwabena.adjei@example.test', 'sent'], ['farida.musa+bounce@example.test', 'failed']].forEach(([e, s]) => {
    const inv = invitation(e, 'coh_bk15', s, 2, b1.id);
    b1.results.push({ email: e, invitationId: inv.id, outcome: s === 'failed' ? 'Failed' : 'Sent', reason: s === 'failed' ? 'Simulated delivery failure (test address)' : '' });
  });
  b1.results.push({ email: 'not-an-email', outcome: 'Invalid Email', reason: 'Not a valid email address', invitationId: null });
  invitation('olu.adebayo@example.test', 'coh_bk15', 'expired', 12);
  invitation('wrong.address@example.test', 'coh_fin2', 'revoked', 5);
  invitation('maya.chen@example.test', 'coh_fin2', 'sent', 1);
  invitation('ken.otieno@example.test', 'coh_mbc2', 'sent', 3);

  function applicant(id, name, email, cohortId, daysAgo, extra) {
    const u = user(id, name, email, extra);
    const inv = invitation(email, cohortId, 'accepted', daysAgo + 2);
    inv.acceptedAt = new Date(Date.now() - daysAgo * DAY).toISOString(); inv.acceptedBy = u.id;
    inv.history.push({ at: inv.acceptedAt, action: 'accepted', by: u.id });
    db.admissions.push({ id: newId('adm'), userId: u.id, invitationId: inv.id, programmeId: cohorts[cohortId].programmeId, cohortId, status: 'pending', registeredAt: inv.acceptedAt,
      history: [{ at: inv.acceptedAt, status: 'pending', by: u.id, note: 'Registered from invitation' }] });
  }
  applicant('usr_applicant', 'Yaw Boakye', 'applicant@example.test', 'coh_bk14', 1, { demoLogin: 'Applicant (pending admission)' });
  applicant('usr_app2', 'Sade Balogun', 'sade.balogun@example.test', 'coh_bk15', 2);
  applicant('usr_app3', 'Tariq Mensah', 'tariq.mensah@example.test', 'coh_fin2', 3);
  applicant('usr_app4', 'Lina Haile', 'lina.haile@example.test', 'coh_mbc2', 1);
  // Invited to a cohort that has since become historical: needs a placement change before approval.
  applicant('usr_app5', 'Pierre Ndiaye', 'pierre.ndiaye@example.test', 'coh_cre3', 4);
  // A rejected applicant (history kept).
  const rj = db.admissions.find((a) => a.userId === 'usr_app3');
  const u6 = user('usr_app6', 'Grace Ansah', 'grace.ansah@example.test');
  db.admissions.push({ id: newId('adm'), userId: u6.id, invitationId: null, programmeId: rj.programmeId, cohortId: 'coh_fin1', status: 'rejected', registeredAt: '2026-10-20T10:00:00.000Z',
    decidedAt: '2026-10-25T10:00:00.000Z', decidedBy: 'usr_coord', reason: 'Programme full for this cohort; invited to apply for 2027-A.',
    history: [{ at: '2026-10-20T10:00:00.000Z', status: 'pending', by: u6.id }, { at: '2026-10-25T10:00:00.000Z', status: 'rejected', by: 'usr_coord', note: 'Programme full' }] });

  // ---- audit and notifications ----
  const ev = (at2, actorId, actorRole, action, targetType, targetId, details) => db.auditEvents.push({ id: newId('aud'), at: at2, actorId, actorRole, action, targetType, targetId,
    programmeId: details.programmeId || null, cohortId: details.cohortId || null, details });
  ev('2026-12-17T09:00:00.000Z', 'usr_coord', 'coordinator', 'cohort.status_changed', 'cohort', 'coh_bk13', { programmeId: cohorts.coh_bk13.programmeId, cohortId: 'coh_bk13', from: 'active', to: 'historical', reason: 'Cohort finished on 16 December' });
  ev('2026-09-01T09:00:00.000Z', 'usr_manager', 'manager', 'cohort.status_changed', 'cohort', 'coh_bk12', { programmeId: cohorts.coh_bk12.programmeId, cohortId: 'coh_bk12', from: 'historical', to: 'archived', reason: 'Records retained; archived after review' });
  ev('2026-11-30T08:00:00.000Z', 'usr_coord', 'coordinator', 'cohort.status_changed', 'cohort', 'coh_bk14', { programmeId: cohorts.coh_bk14.programmeId, cohortId: 'coh_bk14', from: 'planning', to: 'active', reason: '' });
  ev(at, null, null, 'demo.seeded', 'system', null, { note: 'Fictional demonstration data loaded' });
  const n = (userId, type, text, link) => db.notifications.push({ id: newId('ntf'), userId, type, text, link, createdAt: at, readAt: null });
  n('usr_intern', 'feedback', 'Your Teaching Assistant reviewed "Professional email practice".', '/assignments.html');
  n('usr_intern', 'assignment', 'New assignment published in Cohort 14.', '/assignments.html');
  n('usr_ta1', 'submission', 'New submissions are waiting in your review queue.', '/reviews.html');
  n('usr_coord', 'admission', 'Yaw Boakye registered and is waiting for an admission decision.', '/admissions.html#queue');
  n('usr_coord', 'approval', 'Assignment proposal waiting: ' + pendingA.published.title + '.', '/approvals.html');

  store.replace(db);
}

module.exports = { run, PROGRAMMES };
