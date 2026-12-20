/*
 * Data layer. Two interchangeable back ends with the same async API:
 *   - DemoStore:     everything in this browser's localStorage (no setup)
 *   - FirebaseStore: Firebase Auth + Cloud Firestore (shared, real accounts)
 * window.Store is picked from HUB_CONFIG.firebase.
 */
(function () {
  var cfg = window.HUB_CONFIG;
  var DEFAULTS = window.HUB_DEFAULT_CONTENT;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function mergeContent(saved) {
    saved = saved ? clone(saved) : {};
    // Content saved by the first version of the site had short weeks without
    // titles; ignore those so the full curriculum shows instead.
    if (saved.weeks && !saved.weeks.some(function (w) { return w && w.title; })) delete saved.weeks;
    return Object.assign(clone(DEFAULTS), saved);
  }
  function nowISO() { return new Date().toISOString(); }
  function normEmail(e) { return String(e || '').trim().toLowerCase(); }
  function courseKey(c) {
    c = String(c || '').toLowerCase();
    if (c.indexOf('quickbooks') >= 0) return 'quickbooks';
    if (c.indexOf('soft') >= 0) return 'soft-skills';
    if (c.indexOf('account') >= 0) return 'accounting';
    return c.trim();
  }

  /* ------------------------------------------------------------------ */
  /* Demo store                                                          */
  /* ------------------------------------------------------------------ */
  function DemoStore() {
    var KEY = 'mrpHubDemo_v3';
    var current = null;

    function weeksUpTo(n, missing) {
      var a = {};
      for (var i = 1; i <= n; i++) if (missing.indexOf(i) < 0) a[i] = true;
      return a;
    }
    function seed() {
      return {
        users: [
          { uid: 'u_admin', name: 'Demo Administrator', email: 'admin@demo.test', pw: 'demo1234', demoRole: 'admin' },
          { uid: 'u_manager', name: 'Demo Manager', email: 'manager@demo.test', pw: 'demo1234', demoRole: 'manager' },
          { uid: 'u_coordinator', name: 'Demo Coordinator', email: 'coordinator@demo.test', pw: 'demo1234', demoRole: 'coordinator' },
          { uid: 'u_staff', name: 'Demo Coordinator', email: 'staff@demo.test', pw: 'demo1234', demoRole: 'coordinator' },
          { uid: 'staff-ta-demo', name: 'Demo Teaching Assistant', email: 'ta@demo.test', pw: 'demo1234', demoRole: 'ta' },
          { uid: 'staff-accounting-demo', name: 'Doug Barton (Demo)', email: 'accounting.instructor@demo.test', pw: 'demo1234', demoRole: 'instructor', assignedCourse: 'Accounting' },
          { uid: 'staff-qb-demo', name: 'Jenny Groberg (Demo)', email: 'quickbooks.instructor@demo.test', pw: 'demo1234', demoRole: 'instructor', assignedCourse: 'QuickBooks' },
          { uid: 'staff-soft-demo', name: 'Rebecca Archibald (Demo)', email: 'softskills.instructor@demo.test', pw: 'demo1234', demoRole: 'instructor', assignedCourse: 'Soft Skills' },
          { uid: 'staff-byu-accounting-demo', name: 'BYU Accounting Instructor (Demo)', email: 'byu.accounting.instructor@demo.test', pw: 'demo1234', demoRole: 'instructor', assignedCourse: 'Accounting' },
          { uid: 'u_intern', name: 'Demo Intern', email: 'intern@demo.test', pw: 'demo1234' },
          { uid: 'u_a', name: 'Intern A', email: 'intern.a@demo.test', pw: 'demo1234' },
          { uid: 'u_b', name: 'Intern B', email: 'intern.b@demo.test', pw: 'demo1234' },
          { uid: 'u_c', name: 'Intern C', email: 'intern.c@demo.test', pw: 'demo1234' }
        ],
        staffEmails: ['admin@demo.test', 'manager@demo.test', 'coordinator@demo.test', 'staff@demo.test', 'ta@demo.test', 'accounting.instructor@demo.test', 'quickbooks.instructor@demo.test', 'softskills.instructor@demo.test', 'byu.accounting.instructor@demo.test'],
        session: null,
        content: null,
        progress: {
          u_a: genProgress(15, [4, 4, 3, 4, 4, 3, 4, 4, 4, 3, 4, 4, 4, 4, 3]),
          u_b: genProgress(8, [3, 2, 3, 2, 3, 2, 2, 3]),
          u_c: genProgress(14, [4, 3, 3, 4, 3, 4, 4, 3, 4, 4, 3, 4, 3, 4]),
          u_intern: genProgress(12, [4, 3, 4, 3, 4, 4, 3, 4, 2, 4, 3, 4], 13)
        },
        records: {
          u_a: { attendance: weeksUpTo(15, [6]), tests: { 0: true, 1: true }, followUp: false, notes: '' },
          u_b: { attendance: weeksUpTo(15, [3, 7, 9, 12]), tests: { 0: true }, followUp: true, notes: 'Missed several Friday sessions.' },
          u_c: { attendance: weeksUpTo(15, [4, 10]), tests: { 0: true, 1: true }, followUp: false, notes: '' },
          u_intern: { attendance: weeksUpTo(15, [2]), tests: { 0: true }, followUp: false, notes: '' }
        },
        submissions: [].concat(
          genSubs('u_a', 'Intern A', []),
          genSubs('u_b', 'Intern B', [3, 7, 9, 11, 12, 14]),
          genSubs('u_c', 'Intern C', [14]),
          genSubs('u_intern', 'Demo Intern', [13, 14, 15])
        )
      };
    }
    // Sample submissions for weeks 1-15, skipping the weeks in `missing`.
    function genSubs(uid, name, missing) {
      var start = Date.parse(cfg.programmeStart + 'T15:00:00Z'), out = [];
      for (var w = 1; w <= 15; w++) {
        if (missing.indexOf(w) >= 0) continue;
        var reviewed = w <= 12, revise = uid === 'u_b' && w === 5;
        out.push({ id: 's_' + uid + '_' + w, uid: uid, name: name, cohortId: 'cohort-13', assignmentId: 'a' + w, link: 'https://example.com/week' + w + '-' + uid,
          note: '', status: revise ? 'Needs revision' : reviewed ? 'Reviewed' : 'Submitted',
          feedback: revise ? 'Please check your trial balance totals and resubmit.' : reviewed ? 'Good work. Clear and accurate.' : '',
          submittedAt: new Date(start + ((w - 1) * 7 + 5) * 864e5).toISOString() });
      }
      return out;
    }
    // Sample module progress: weeks 1..n complete with the given quiz scores (out of 4).
    function genProgress(n, scores, partialWeek) {
      var modules = {};
      function allDone() { var d = {}; for (var i = 0; i < 6; i++) d['m' + i] = true; for (var j = 0; j < 5; j++) d['s' + j] = true; return d; }
      for (var w = 1; w <= n; w++) modules[w] = { done: allDone(), quiz: { best: scores[w - 1], total: 4 }, complete: true };
      if (partialWeek) modules[partialWeek] = { done: { m0: true, m1: true, s0: true } };
      return { modules: modules, certs: {}, wpm: [] };
    }
    function load() {
      try {
        var d = JSON.parse(localStorage.getItem(KEY));
        if (d && d.users) {
          var additions = [
            { uid: 'u_admin', name: 'Demo Administrator', email: 'admin@demo.test', pw: 'demo1234', demoRole: 'admin' },
            { uid: 'u_manager', name: 'Demo Manager', email: 'manager@demo.test', pw: 'demo1234', demoRole: 'manager' },
            { uid: 'u_coordinator', name: 'Demo Coordinator', email: 'coordinator@demo.test', pw: 'demo1234', demoRole: 'coordinator' },
            { uid: 'staff-ta-demo', name: 'Demo Teaching Assistant', email: 'ta@demo.test', pw: 'demo1234', demoRole: 'ta' },
            { uid: 'staff-accounting-demo', name: 'Doug Barton (Demo)', email: 'accounting.instructor@demo.test', pw: 'demo1234', demoRole: 'instructor', assignedCourse: 'Accounting' },
            { uid: 'staff-qb-demo', name: 'Jenny Groberg (Demo)', email: 'quickbooks.instructor@demo.test', pw: 'demo1234', demoRole: 'instructor', assignedCourse: 'QuickBooks' },
            { uid: 'staff-soft-demo', name: 'Rebecca Archibald (Demo)', email: 'softskills.instructor@demo.test', pw: 'demo1234', demoRole: 'instructor', assignedCourse: 'Soft Skills' },
            { uid: 'staff-byu-accounting-demo', name: 'BYU Accounting Instructor (Demo)', email: 'byu.accounting.instructor@demo.test', pw: 'demo1234', demoRole: 'instructor', assignedCourse: 'Accounting' }
          ];
          var changed = false;
          d.users.forEach(function (u) { if (u.uid === 'u_staff' && !u.demoRole) { u.demoRole = 'coordinator'; changed = true; } });
          additions.forEach(function (u) {
            var old = d.users.filter(function (x) { return x.uid === u.uid; })[0];
            if (!old) { d.users.push(u); changed = true; }
            else if (old.name !== u.name || old.demoRole !== u.demoRole || old.assignedCourse !== u.assignedCourse) { Object.assign(old, u); changed = true; }
          });
          d.staffEmails = (d.staffEmails || []).concat(additions.map(function (u) { return u.email; })).filter(function (e, i, a) { return a.indexOf(e) === i; });
          if (changed) save(d);
          return d;
        }
      } catch (e) {}
      var s = seed(); save(s); return s;
    }
    function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
    function db() { return load(); }
    function publicUser(u, d) {
      return { uid: u.uid, name: u.name, email: u.email, verified: true,
        role: u.demoRole || (d.staffEmails.indexOf(normEmail(u.email)) >= 0 ? 'staff' : 'intern'), assignedCourse: u.assignedCourse || null };
    }
    function refresh() {
      var d = db(), u = d.users.filter(function (x) { return x.uid === d.session; })[0];
      current = u ? publicUser(u, d) : null;
    }
    function requireStaff() { if (!current || current.role === 'intern') throw new Error('Staff only.'); }
    function assignedInternUids() {
      try {
        var p = JSON.parse(localStorage.getItem('mrpHubPeopleAssignments_v1') || 'null');
        if (p && p.assignments) return p.assignments.filter(function (a) { return a.taId === current.uid && a.status !== 'Ended' && a.status !== 'Reassigned'; }).map(function (a) { return a.internUid; });
      } catch (e) {}
      return current && current.uid === 'staff-ta-demo' ? ['u_a', 'u_b'] : [];
    }
    function peopleScope() { try { return JSON.parse(localStorage.getItem('mrpHubPeopleAssignments_v1') || 'null') || {}; } catch (e) { return {}; } }
    function courseAssignments(d, cohortId) {
      var p = peopleScope(), list = p.courseAssignmentsByCohort && p.courseAssignmentsByCohort[cohortId];
      if (list) return list;
      return (mergeContent(d.content).assignments || []).map(function (a) { var copy = clone(a); if (cohortId !== 'cohort-13') copy.id = cohortId + '-' + copy.id; copy.cohortId = cohortId; return copy; });
    }
    function instructorCohortIds(course) {
      var p = peopleScope();
      var found = (p.courseInstructors || []).filter(function (a) { return a.instructorId === current.uid && courseKey(a.courseId) === courseKey(course); }).map(function (a) { return a.cohortId; });
      if (!found.length && !p.courseInstructors) {
        var known = ['staff-accounting-demo', 'staff-byu-accounting-demo'].indexOf(current.uid) >= 0 ? 'accounting' : current.uid === 'staff-qb-demo' ? 'quickbooks' : current.uid === 'staff-soft-demo' ? 'soft-skills' : '';
        if (known && courseKey(course) === known) return ['cohort-13', 'cohort-14'];
      }
      return found;
    }
    function mayAccessSubmission(s, d) {
      if (!current) return false;
      if (['admin', 'manager', 'coordinator', 'staff'].indexOf(current.role) >= 0) return true;
      if (current.role === 'ta') return assignedInternUids().indexOf(s.uid) >= 0;
      if (current.role === 'instructor') {
        var cohortId = s.cohortId || 'cohort-13';
        if (instructorCohortIds(current.assignedCourse).indexOf(cohortId) < 0) return false;
        var a = courseAssignments(d, cohortId).filter(function (x) { return x.id === s.assignmentId; })[0];
        return !!a && courseKey(a.course) === courseKey(current.assignedCourse);
      }
      return false;
    }
    function mayReviewSubmission(s, d) {
      if (!mayAccessSubmission(s, d)) return false;
      if (current.role === 'instructor' || current.role === 'ta') {
        var cohortId = s.cohortId || 'cohort-13', p = peopleScope(), c = (p.cohorts || []).filter(function (x) { return x.id === cohortId; })[0];
        return !(c && c.state === 'Archived');
      }
      return true;
    }

    return {
      mode: 'demo',
      init: function () { refresh(); return Promise.resolve(); },
      user: function () { return current; },
      signIn: async function (email, pw) {
        var d = db(), e = normEmail(email);
        var u = d.users.filter(function (x) { return normEmail(x.email) === e && x.pw === pw; })[0];
        if (!u) throw new Error('Email or password is incorrect.');
        d.session = u.uid; save(d); refresh(); return current;
      },
      signUp: async function (name, email, pw) {
        var d = db(), e = normEmail(email);
        if (d.users.some(function (x) { return normEmail(x.email) === e; })) throw new Error('An account with this email already exists.');
        var u = { uid: 'u_' + Date.now().toString(36), name: name, email: e, pw: pw };
        d.users.push(u); d.session = u.uid; save(d); refresh(); return current;
      },
      resetPassword: async function () { throw new Error('Password reset emails work once the site is connected to Firebase.'); },
      resendVerification: async function () {},
      signOut: async function () { var d = db(); d.session = null; save(d); current = null; },
      resetDemo: function () { localStorage.removeItem(KEY); },

      getContent: async function () { return mergeContent(db().content); },
      saveContent: async function (c) { requireStaff(); var d = db(); d.content = c; save(d); },
      getAssignmentsForCohort: async function (cohortId) { var d = db(); return courseAssignments(d, cohortId); },
      getCourseAssignments: async function (course, cohortId) { var d = db(); return courseAssignments(d, cohortId).filter(function (a) { return courseKey(a.course) === courseKey(course); }); },
      saveCourseAssignments: async function (course, cohortId, list) {
        requireStaff();
        if (current.role === 'instructor' && courseKey(course) !== courseKey(current.assignedCourse)) throw new Error('You can only manage assignments for your assigned course.');
        if (current.role === 'instructor' && instructorCohortIds(course).indexOf(cohortId) < 0) throw new Error('You are not assigned to this course in the selected cohort.');
        var cohort = (peopleScope().cohorts || []).filter(function (x) { return x.id === cohortId; })[0];
        if (cohort && cohort.state === 'Archived') throw new Error('Archived cohort assignments are read-only.');
        if (['admin', 'manager', 'coordinator', 'staff', 'instructor'].indexOf(current.role) < 0) throw new Error('You cannot manage course assignments.');
        if ((list || []).some(function (a) { return courseKey(a.course) !== courseKey(course) || a.cohortId !== cohortId; })) throw new Error('The assignment list must stay within this course and cohort.');
        var p = peopleScope(); p.courseAssignmentsByCohort = p.courseAssignmentsByCohort || {};
        var currentList = courseAssignments(db(), cohortId).filter(function (a) { return courseKey(a.course) !== courseKey(course); });
        p.courseAssignmentsByCohort[cohortId] = currentList.concat(clone(list || []));
        localStorage.setItem('mrpHubPeopleAssignments_v1', JSON.stringify(p));
      },

      getProgress: async function (uid) { return db().progress[uid] || {}; },
      allProgress: async function () { requireStaff(); return db().progress; },
      saveProgress: async function (uid, p) { var d = db(); d.progress[uid] = p; save(d); },

      getRecord: async function (uid) { return db().records[uid] || {}; },
      allRecords: async function () { requireStaff(); var d = db(); if (current.role === 'ta') { var out = {}; assignedInternUids().forEach(function (uid) { if (d.records[uid]) out[uid] = d.records[uid]; }); return out; } return d.records; },
      saveRecord: async function (uid, r) { requireStaff(); if (current.role === 'ta' && assignedInternUids().indexOf(uid) < 0) throw new Error('You can only update attendance for your assigned interns.'); var d = db(); d.records[uid] = r; save(d); },

      listInterns: async function () {
        requireStaff(); var d = db();
        return d.users.filter(function (u) { return d.staffEmails.indexOf(normEmail(u.email)) < 0; })
          .map(function (u) { return { uid: u.uid, name: u.name, email: u.email }; });
      },

      addSubmission: async function (s) {
        if (!current) throw new Error('Please sign in first.');
        var d = db();
        var rec = Object.assign({}, s, { id: 's' + Date.now().toString(36), uid: current.uid, name: current.name, status: 'Submitted', feedback: '', submittedAt: nowISO() });
        d.submissions.push(rec); save(d); return rec;
      },
      mySubmissions: async function () {
        if (!current) return [];
        return db().submissions.filter(function (s) { return s.uid === current.uid; });
      },
      allSubmissions: async function () { requireStaff(); var d = db(); return d.submissions.filter(function (s) { return mayAccessSubmission(s, d); }); },
      updateSubmission: async function (id, patch) {
        requireStaff(); var d = db();
        var target = d.submissions.filter(function (s) { return s.id === id; })[0];
        if (!target || !mayReviewSubmission(target, d)) throw new Error('You cannot review this submission under your demo role.');
        Object.assign(target, patch);
        save(d);
      },


      getStaffEmails: async function () { return db().staffEmails.slice(); },
      saveStaffEmails: async function (list) { requireStaff(); var d = db(); d.staffEmails = list.map(normEmail).filter(Boolean); save(d); refresh(); }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Firebase store                                                      */
  /* ------------------------------------------------------------------ */
  function FirebaseStore() {
    var V = '10.12.2', auth, fs, current = null;

    function loadScript(src) {
      return new Promise(function (res, rej) {
        var s = document.createElement('script'); s.src = src; s.onload = res;
        s.onerror = function () { rej(new Error('Could not load ' + src)); };
        document.head.appendChild(s);
      });
    }
    function docs(snap) { return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); }
    async function staffEmails() {
      try { var s = await fs.doc('config/staff').get(); return ((s.exists && s.data().emails) || []).map(normEmail); }
      catch (e) { return []; }
    }
    async function setUser(u) {
      if (!u) { current = null; return; }
      var name = u.displayName || '';
      try { var p = await fs.doc('users/' + u.uid).get(); if (p.exists && p.data().name) name = p.data().name; } catch (e) {}
      var staff = u.emailVerified && (await staffEmails()).indexOf(normEmail(u.email)) >= 0;
      current = { uid: u.uid, name: name || u.email, email: u.email, verified: u.emailVerified, role: staff ? 'staff' : 'intern' };
    }
    function friendly(e) {
      var map = {
        'auth/invalid-credential': 'Email or password is incorrect.',
        'auth/wrong-password': 'Email or password is incorrect.',
        'auth/user-not-found': 'Email or password is incorrect.',
        'auth/email-already-in-use': 'An account with this email already exists.',
        'auth/weak-password': 'Please choose a password of at least 6 characters.',
        'auth/invalid-email': 'Please enter a valid email address.',
        'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
        'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'The Firebase settings in js/config.js are not valid. Check apiKey.',
        'auth/operation-not-allowed': 'Email/password sign-in is not turned on in Firebase (Authentication > Sign-in method).',
        'auth/unauthorized-domain': 'This website address is not authorised in Firebase (Authentication > Settings > Authorized domains).',
        'auth/network-request-failed': 'Could not reach the server. Check your internet connection.',
        'permission-denied': 'You do not have permission to do that.'
      };
      return new Error(map[e && e.code] || (e && e.message) || 'Something went wrong.');
    }
    function wrap(fn) { return async function () { try { return await fn.apply(null, arguments); } catch (e) { throw friendly(e); } }; }

    return {
      mode: 'firebase',
      init: async function () {
        var base = 'https://www.gstatic.com/firebasejs/' + V + '/';
        await loadScript(base + 'firebase-app-compat.js');
        await Promise.all([loadScript(base + 'firebase-auth-compat.js'), loadScript(base + 'firebase-firestore-compat.js')]);
        firebase.initializeApp(cfg.firebase);
        auth = firebase.auth(); fs = firebase.firestore();
        await new Promise(function (res) {
          var un = auth.onAuthStateChanged(async function (u) { un(); await setUser(u); res(); });
        });
      },
      user: function () { return current; },
      signIn: wrap(async function (email, pw) {
        var c = await auth.signInWithEmailAndPassword(email.trim(), pw);
        await c.user.reload(); await setUser(auth.currentUser); return current;
      }),
      signUp: wrap(async function (name, email, pw) {
        var c = await auth.createUserWithEmailAndPassword(email.trim(), pw);
        await c.user.updateProfile({ displayName: name });
        await fs.doc('users/' + c.user.uid).set({ name: name, email: normEmail(email), createdAt: nowISO() });
        try { await c.user.sendEmailVerification(); } catch (e) {}
        await setUser(c.user); return current;
      }),
      resetPassword: wrap(async function (email) { await auth.sendPasswordResetEmail(email.trim()); }),
      resendVerification: wrap(async function () { if (auth.currentUser) await auth.currentUser.sendEmailVerification(); }),
      signOut: wrap(async function () { await auth.signOut(); current = null; }),

      getContent: async function () {
        try { var s = await fs.doc('content/site').get(); return mergeContent(s.exists ? s.data() : null); }
        catch (e) { return mergeContent(null); }
      },
      saveContent: wrap(async function (c) { await fs.doc('content/site').set(c); }),
      getAssignmentsForCohort: async function () { var s = await fs.doc('content/site').get(), c = mergeContent(s.exists ? s.data() : null); return c.assignments || []; },
      getCourseAssignments: async function (course) { var s = await fs.doc('content/site').get(), c = mergeContent(s.exists ? s.data() : null); return c.assignments.filter(function (a) { return courseKey(a.course) === courseKey(course); }); },
      saveCourseAssignments: async function () { throw new Error('Cohort- and course-scoped assignment editing is not enabled in Firebase yet. Add the course assignment collection and reviewed Firestore rules before enabling this account.'); },

      getProgress: wrap(async function (uid) { var s = await fs.doc('progress/' + uid).get(); return s.exists ? s.data() : {}; }),
      saveProgress: wrap(async function (uid, p) { await fs.doc('progress/' + uid).set(p); }),
      allProgress: wrap(async function () {
        var out = {}; docs(await fs.collection('progress').get()).forEach(function (p) { out[p.id] = p; delete p.id; }); return out;
      }),

      getRecord: wrap(async function (uid) { var s = await fs.doc('records/' + uid).get(); return s.exists ? s.data() : {}; }),
      // Staff notes live in a separate staff-only collection so interns can't read them.
      allRecords: wrap(async function () {
        var res = await Promise.all([fs.collection('records').get(), fs.collection('staffNotes').get()]);
        var out = {};
        docs(res[0]).forEach(function (r) { out[r.id] = r; delete r.id; });
        docs(res[1]).forEach(function (n) { out[n.id] = Object.assign(out[n.id] || {}, { notes: n.notes || '' }); });
        return out;
      }),
      saveRecord: wrap(async function (uid, r) {
        var pub = Object.assign({}, r); delete pub.notes;
        await Promise.all([fs.doc('records/' + uid).set(pub), fs.doc('staffNotes/' + uid).set({ notes: r.notes || '' })]);
      }),

      listInterns: wrap(async function () {
        var staff = await staffEmails();
        return docs(await fs.collection('users').get())
          .filter(function (u) { return staff.indexOf(normEmail(u.email)) < 0; })
          .map(function (u) { return { uid: u.id, name: u.name, email: u.email }; });
      }),

      addSubmission: wrap(async function (s) {
        if (!current) throw new Error('Please sign in first.');
        var rec = Object.assign({}, s, { uid: current.uid, name: current.name, status: 'Submitted', feedback: '', submittedAt: nowISO() });
        var ref = await fs.collection('submissions').add(rec);
        return Object.assign({ id: ref.id }, rec);
      }),
      mySubmissions: wrap(async function () {
        if (!current) return [];
        return docs(await fs.collection('submissions').where('uid', '==', current.uid).get());
      }),
      allSubmissions: wrap(async function () { return docs(await fs.collection('submissions').get()); }),
      updateSubmission: wrap(async function (id, patch) { await fs.doc('submissions/' + id).update(patch); }),

      getStaffEmails: staffEmails,
      saveStaffEmails: wrap(async function (list) { await fs.doc('config/staff').set({ emails: list.map(normEmail).filter(Boolean) }); })
    };
  }

  window.Store = cfg.firebase ? FirebaseStore() : DemoStore();
})();
