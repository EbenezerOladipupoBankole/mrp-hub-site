# Architecture, data model and permissions

## Shape

MRP Organisation → Programme → Cohort → Courses → Modules (curriculum version) →
Assignments → Submissions → Reviews.

```
Browser (HTML + js/pages/*.js)  ──JSON over /api──►  Node server (server/)
  shows what the role may see                          policy.js decides what the role may do
                                                       store.js keeps data/hub.json
```

* **One source of truth.** The browser keeps no business data. The original
  prototype's two browser stores (`mrpHubDemo_v3`, `mrpHubPeopleAssignments_v1`)
  and the incomplete Firebase store were removed; the only browser storage left
  is `sessionStorage` for the last chosen enrolment or cohort.
* **Server-side enforcement.** Every route calls `server/policy.js`. Hiding a
  button is never the only control. Cross-site requests are refused (custom
  request header, same-origin check, `SameSite=Strict` session cookie).
* **Replaceable backend.** The browser talks only to `/api`. To move to an
  MRP-owned Supabase (Postgres) project, replace `server/store.js` and the
  queries in `server/routes/*.js`; the collections below map one-to-one onto
  tables. The HTTP contract and the pages do not change.

## Data model

All records have a string `id`. Times are ISO 8601 UTC. Nothing is hard-deleted
except draft curricula and discarded drafts are kept as `discarded`.

| Collection | Key fields | Relationships and rules |
|---|---|---|
| `users` | name, email (unique, lower case), emailVerified, passwordHash (scrypt), status, demo | A person. Separate from enrolments. |
| `staffRoles` | userId, role (admin, manager, coordinator, instructor, ta), programmeIds, revokedAt | One active row per person. Changes create a new row and revoke the old one (history). Only Admin writes. |
| `sessions` | id = SHA-256 of cookie value, userId, expiresAt | 12-hour sessions; raw session ids are never stored. |
| `programmes` | slug (unique), name, description, objectives, duration, admissionInfo, certifications, tests, resources, metrics, status, sample | Six seeded; more added from the UI. `metrics` switches programme-specific reporting. |
| `courses` | programmeId, name, status | Belong to a programme. |
| `curricula` | programmeId, label (v1, v2…), status (draft, published), weeks[], assignments[], sample | Published versions are frozen. A cohort pins one version (snapshot). |
| `cohorts` | programmeId, name, status (planning, active, historical, archived), startDate, endDate, curriculumId, schedule[], timezoneNote | Lifecycle transitions are enforced; status changes are audited with a reason. |
| `courseInstructors` | cohortId, courseId, instructorId, status, from, to | Instructor scope = (cohort, course). Several instructors per course allowed. |
| `taAssignments` | cohortId, internId, taId, status (active, reassigned, ended), from, to | TA scope = (cohort, intern). Reassignment keeps the old row. |
| `invitations` | kind (intern, staff), email, programmeId, cohortId, tokenHash, tokenEnc, status (sent, failed, accepted, revoked), expiresAt, batchId, previousInvitationId, history[] | `expired` is derived from `expiresAt`. Token: 32 random bytes; stored as SHA-256 (lookup) and AES-256-GCM (Copy Link only). |
| `invitationBatches` | programmeId, cohortId, createdBy, source, results[] | Per-recipient outcome for bulk invitations. |
| `outbox` | to, subject, body, invitationId, status, simulated = true | Simulated email. Bodies hold a placeholder, never the link. |
| `admissions` | userId, invitationId, programmeId, cohortId (invited), placementCohortId (final), status (pending, approved, rejected, withdrawn, suspended), decidedBy, decidedAt, reason, history[] | Registration creates `pending`; only approval creates an enrolment. |
| `enrolments` | userId, programmeId, cohortId, admissionId, status (active, completed, withdrawn, suspended) | One active enrolment per (person, cohort); several programmes allowed. |
| `assignments` | cohortId, programmeId, courseId, status (unpublished, published, retired, discarded), published{}, versions[] | Versions: kind (create, edit, removal), state (draft, pending, changes_requested, approved, rejected, withdrawn, discarded). Interns see only `published`. |
| `submissions` | assignmentId, enrolmentId, userId, cohortId, courseId, link, fileId, attempt, taStatus, instructorDecision, officialStatus | Each resubmission is a new attempt. Official status follows the Instructor decision only. |
| `reviews` | submissionId, reviewerId, role (ta, instructor), status, comment, recommendations | Append-only; never edited or deleted. |
| `files` | ownerId, name, size, sha256, submissionId | Bytes in `data/files/`; downloads are access-checked and sent as attachments. |
| `attendance` | cohortId, courseId, internId, date, status (present, absent, excused), recordedBy | One row per (cohort, course, intern, date). |
| `progress` | id = enrolmentId, data {modules, certs, wpm} | Per enrolment, so separate programmes never mix. |
| `notifications` | userId, type, text, link, readAt | In-app. |
| `auditEvents` | actorId, actorRole, action, targetType, targetId, programmeId, cohortId, details | Append-only. Never contains tokens or passwords. |

## Permission matrix (prototype defaults)

Policy switches are under **Settings** (Admin) because MRP has not confirmed
the final role split.

| Action | Admin | Manager | Coordinator | Instructor | TA | Intern |
|---|---|---|---|---|---|---|
| Change staff roles, invite staff | ✓ | – | – | – | – | – |
| Add a programme | ✓ | ✓ | – | – | – | – |
| Edit programme, courses, curricula; create cohorts; lifecycle | ✓ | ✓ all | ✓ own programmes | – | – | – |
| Invite (individual, bulk), decide admissions, placement | ✓ | ✓ all | ✓ own programmes | – | – | – |
| Assign Instructors and TAs | ✓ | setting (on) | setting (on), own programmes | – | – | – |
| Approve/publish assignment proposals | ✓ | ✓ | ✓ own programmes | – | – | – |
| Draft/propose assignments | ✓ | ✓ | ✓ | own (cohort, course) | – | – |
| See submissions | in scope | in scope | in scope | own (cohort, course), all interns | own (cohort, intern) | own |
| Review: TA status | – | – | – | – | own (cohort, intern) | – |
| Review: official decision | setting (off) | setting (off) | setting (off) | own (cohort, course) | – | – |
| Record attendance | in scope | in scope | in scope | own (cohort, course) | own (cohort, intern) | – |
| See own attendance, progress, feedback | – | – | – | – | – | ✓ |
| Read published assignments and weekly learning | in scope | in scope | own programmes | own cohorts, all courses | own cohorts, all courses | own enrolments |
| Certification summary (Assignments page) | – | – | – | QuickBooks course only | – | own status |
| Typing tracker and logs (Assignments page) | – | – | – | Soft Skills course only | – | own scores |
| Operations tracker (interns shown by label, not name) | all | all | own programmes | – | – | – |
| Reports and audit log | all | all | own programmes | – | – | – |
| Demo reset (demo mode only) | ✓ | – | – | – | – | – |

Historical and archived cohorts are read-only for normal operations: no
reviews, submissions, attendance, staffing or assignment changes until a Power
User reopens the cohort (audited, reason required).

## Where each rule is enforced

| Rule | Code |
|---|---|
| Role and scope of the caller | `server/policy.js` `context`, `powerProgrammeIds`, `instructorPairs`, `taPairs` |
| Submission visibility and review rights | `policy.canSeeSubmission`, `policy.canReviewSubmission` |
| Attendance | `policy.canRecordAttendance`, `routes/ops.js` |
| Admin-only roles | `routes/ops.js` `PUT /api/staff-roles`; `routes/admissions.js` staff invitations |
| Invitation lifecycle and tokens | `routes/admissions.js`, `routes/auth.js` accept |
| Admission transitions and placement | `routes/admissions.js` `check`, `decide`, `status` |
| Duplicate active enrolment | `model.createEnrolment` |
| Assignment versioning and approval | `routes/work.js` |
| Cohort lifecycle transitions | `routes/catalogue.js` `TRANSITIONS` |
| Request protection, static file allow-list, security headers | `server/app.js`, `server/http.js` |
