/*
 * Site settings.
 *
 * DEMO MODE: while `firebase` is null, the site runs in demo mode. Every
 * feature works, but accounts and data are stored only in the visitor's own
 * browser. Use this to try the site out.
 *
 * LIVE MODE: create a free Firebase project (see README.md), then paste the
 * config object Firebase gives you in place of `null` below. Example:
 *
 *   firebase: {
 *     apiKey: "AIza...",
 *     authDomain: "mrp-hub.firebaseapp.com",
 *     projectId: "mrp-hub",
 *     appId: "1:123:web:abc"
 *   },
 */
window.HUB_CONFIG = {
  firebase: null,

  siteName: 'MRP Internship Hub',
  tagline: 'Learn. Practise. Grow. Prepare for opportunities.',
  footer: 'Mountain River Partners · Bookkeeping/Accounting Internship',

  // Cohort dates (YYYY-MM-DD). Used for "This is week N" and attendance %.
  programmeStart: '2026-09-09',
  programmeEnd: '2026-12-16',
  weeks: 15,

  // An intern is flagged for follow-up below this attendance percentage.
  attendanceThreshold: 80
};
