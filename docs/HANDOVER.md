# Handover and production prerequisites

This build is a **stakeholder demonstration prototype**, independently buildable
and testable from this repository. It does not depend on Lovable or any hosted
service. It is not approved by MRP for production use.

## What was built

* A Node.js server (`server/`) with no runtime dependencies that enforces every
  permission, replacing the original browser-only `localStorage` prototype and
  its incomplete Firebase layer.
* Six programmes with landing pages, curriculum versions and cohorts in all
  four lifecycle stages; a seventh programme can be added from the UI.
* Invitation-only admission: individual and bulk invitations with preview,
  duplicate detection, per-recipient outcomes, retry-failed-only, simulated
  outbox; Copy Link, Regenerate (confirmed), Revoke, Re-invite with history;
  pending-admission queue with bulk pre-check, per-record results, placement
  changes and audit.
* Multiple enrolments per person; duplicate active enrolment in a cohort blocked.
* Assignment drafts, proposals, approval and publishing with version history.
* TA reviews and Instructor decisions kept separately in an append-only history;
  the Instructor decision sets the official status.
* Attendance, module progress, programme-specific metrics, scoped reports,
  in-app notifications, audit log, staged Save/Cancel editing.
* Responsive layouts tested at 320, 375, 430, 768, 1024 and 1280 px.

## Decisions taken in the prototype (to confirm with MRP)

| Topic | Prototype behaviour | Where to change |
|---|---|---|
| Manager scope | Whole organisation | Settings |
| Who staffs cohorts | Admin, Manager and Coordinator (own programmes) | Settings |
| Power Users recording Instructor decisions | Off | Settings |
| Invitation expiry | 7 days | Settings |
| Follow-up threshold | Attendance below 80%, 2+ overdue, or revision required | Settings (attendance); `routes/ops.js` |
| Email | Simulated outbox only | `server/lib.js` `sendEmail` |
| Opening an invitation link | Counts as proof of email ownership (verified) | `routes/auth.js` |
| Existing account invited again | Invitation is sent; the person accepts after signing in ("Existing Account") | `routes/admissions.js` |
| Staff vs intern | A person cannot hold a staff role and an active enrolment at once | `routes/ops.js` |
| Suspended enrolment | No access to that cohort's assignments, curriculum, schedule or feedback until reinstated; completed and withdrawn enrolments stay readable | `server/policy.js`, `routes/work.js` |
| Staff role removed or changed | Their TA and course assignments end and are not restored if the role is granted again | `routes/ops.js` |
| Learning pages | Signed-in interns (own enrolments) and staff (preview of cohorts in scope); not public | `js/core.js` `learningContext` |
| Uploads | Up to 5 MB, document and image types only, stored on the server's disk | `routes/work.js` |
| Curriculum and non-Bookkeeping programme content | Labelled sample content | Programme pages and curriculum versions |

## Changes from the original prototype

* `js/app.js`, `js/store.js`, `js/config.js`, `js/content.js`, `staff.html` and
  `operations-dashboard.html` were replaced by the server and new pages.
  `/staff.html` redirects to the dashboard and `/operations-dashboard.html` to
  the rebuilt operations tracker (`/operations.html`).
  The original is preserved at git tag `prototype-baseline-2026-12-22`.
* The Bookkeeping/Accounting curriculum moved to `server/content/` and is
  curriculum version v1/v2; staff edit curricula under Programmes and cohorts.
* The animated explainers moved from the home page to the Bookkeeping/Accounting
  programme page and its module pages.
* The landing image is now `assets/landing-hero.jpg` (88 KB instead of 1.9 MB).
* Demo accounts use fictional names; the real instructor names from the old
  seed data were removed.
* Opening the HTML files directly (double-click) no longer works; run `npm start`.
* Firebase rules and notes are in `docs/legacy/` for reference only.

## Production prerequisites (not done; need MRP approval)

1. **Backend.** Move to the intended MRP-owned Supabase project: create tables
   from `docs/ARCHITECTURE.md`, replace `server/store.js` and route queries with
   a database adapter, and either keep this server as the trusted API or
   re-express `server/policy.js` as row-level security plus server functions.
   Keep the acceptance tests and run them against the new backend.
2. **Identity.** Choose the identity provider, add password reset and email
   verification by email, decide on multi-factor authentication for staff.
3. **Email.** Approve a provider and an MRP sender domain (never a personal
   address); implement `sendEmail`; add SPF/DKIM/DMARC.
4. **Hosting.** HTTPS only (`HUB_SECURE_COOKIES=1`, `HUB_PUBLIC_URL`), a reverse
   proxy, and a process manager. The server listens on 127.0.0.1 by design.
5. **Files.** Move uploads to managed storage with malware scanning and retention rules.
6. **Data protection.** Retention periods, export and deletion requests, privacy
   notice, data-processing terms. Never load real personal data into demo mode.
7. **Backup and restore.** Today: stop the server, copy `HUB_DATA_DIR` (data file,
   files and `server.key` together), restart; restore by copying back. Production:
   managed database backups with tested restores.
8. **Monitoring.** Uptime check on `/api/session`, error logging (the server logs
   unexpected errors to stderr), alerting, and periodic review of the audit log.
9. **Scale.** The JSON store is for demonstration: one process, whole-file
   writes. Use the database before real cohorts.
10. **LMS integration.** Optional and off; needs MRP approval and a design.

## Known limitations

* No real email, password reset or email change; Admins issue new invitations instead.
* Single server process; not designed for concurrent production load.
* Milestone test results are not recorded in the Hub, so the operations tracker shows certifications only.
* The certification and typing trackers find their course by name ("QuickBooks", "Soft Skills"); renaming those courses hides the tracker (`server/policy.js`).
* The profile icon shows initials; there is no photo upload.
* Attendance is recorded per session date; the schedule does not generate sessions automatically.
* Reports are computed on request and are not cached or scheduled.
* Accessibility was checked automatically (labels, alt text, contrast of key
  colours, keyboard skip link, focus styles, reduced motion) and by structure;
  no screen-reader user testing has been done.
