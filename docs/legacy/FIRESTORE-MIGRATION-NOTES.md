# Cohorts and access model: Firestore migration notes

This document describes the intended shared-data shape for the People & Assignments prototype. It is a design note, not a security configuration. Firebase is not connected in this prototype; the existing Firestore rules must be reviewed and replaced before using real learner data.

## Stable identifiers and suggested collections

- `cohorts/{cohortId}` — name, status (`planning`, `active`, `archived`), programme ID, curriculum version ID, start/end dates when confirmed, created/updated timestamps.
- `programmes/{programmeId}/curriculumVersions/{versionId}` — immutable cohort curriculum snapshot or version reference. Do not make an old cohort point at a mutable “latest” curriculum document.
- `users/{uid}` — identity profile only. Authentication UID is the stable key; email is a contact attribute, not the authorization key.
- `cohortMemberships/{membershipId}` — `cohortId`, `internUid`, status (`invited`, `active`, `ended`), effective dates, inviter, and invite metadata as appropriate. A learner can have separate memberships across cohorts without reusing or moving old progress. Unenrollment ends a membership; it does not erase historical records.
- `staffRoles/{uid}` — staff role and programme/cohort/course scopes. Avoid a client-editable email allowlist as the authorization source.
- `programmes/{programmeId}` — programme name and a catalogue of stable `courseId` values. Each cohort references a programme; cohort membership automatically includes that programme’s courses unless an explicit exception is recorded.
- `internAssignments/{assignmentId}` — `cohortId`, `internUid`, `taUid`, effective dates, created/updated metadata, and an ended/reassigned status. This assigns a TA to an intern once for the cohort; it does not assign the intern to just one class.
- `courseInstructorAssignments/{assignmentId}` — `cohortId`, `programmeId`, `courseId`, `instructorUid`, effective dates, and status. Store one row per instructor-course relationship so a course can have several instructors and one instructor can teach several courses.
- `courseAssignments/{assignmentId}` — `cohortId`, `programmeId`, `courseId`, week, task, instructions, due date, author, and revision metadata. Instructors can edit only rows for courses assigned to them; power users can manage all courses.
- `records/{recordId}` — include `cohortId`, `internUid`, and the relevant record type. Suggested subcollections: `attendance`, `milestones`, and `typingLogs`; each event should carry its cohort and author IDs.
- `submissions/{submissionId}` and `progress/{progressId}` — include `cohortId`, `internUid`, `courseId`, assignment/module ID, timestamps, and status as relevant. Instructors can review all cohort submissions for their assigned course; TAs can review submissions from their assigned interns across the programme’s courses.
- `auditEvents/{eventId}` — append-only role, membership, assignment, and record-change events with actor, target, cohort, action, timestamp, and changed fields where appropriate.

## Access behavior to enforce in server rules

- Administrators, Managers, and Coordinators can read across authorized cohorts; only an Administrator can grant or remove those three power roles.
- TAs can read assigned intern records and write attendance for their current assignment scope. They cannot grant roles or alter another TA’s scope.
- Instructors can read course-scoped learner records and course submissions for assigned courses; content editing is limited to those courses.
- Interns can read their own records and cohort materials, and create their own submissions and typing logs.
- Cohort IDs and scope fields must be checked on writes as well as reads. A query must be scoped to the caller’s allowed cohort/intern/course; rules do not filter an overbroad query.
- Historical cohorts remain readable under policy, and curriculum snapshots and historical assignments are not silently overwritten. Corrections should create an auditable amendment.

## Migration sequence

1. Agree on role definitions, cohort lifecycle, and record-retention policy.
2. Connect Firebase Auth and establish trusted role administration.
3. Add the collections and indexes, then implement and review Firestore rules before importing sensitive records.
4. Migrate each existing record with an explicit cohort ID; verify counts and sample history before opening cohort views.
5. Update every dashboard and submission query to require cohort and role scope; exercise TA, instructor, coordinator, manager, and intern accounts.
6. Enable the cohort picker only after each role’s permitted cohort list is computed from trusted membership/assignment data.

## Cohort launch workflow

1. A Coordinator creates the next cohort from an approved programme template and pins an immutable curriculum version to it. This creates a new cohort workspace; it does not edit a past cohort.
2. Staff confirm the start/end dates, schedule, course instructors, TAs, assignments, and submission links for that cohort.
3. For an existing account, the Coordinator attaches a cohort membership to that account’s Auth UID; the person signs in normally and sees the new cohort. For a new participant, the Coordinator issues an email invitation with a single-use, expiring token bound to the intended cohort and email. Sign-up validates the token server-side, verifies the email, then creates the account and membership. A learner should not gain membership merely by choosing a cohort from a public list.
4. The Coordinator opens the cohort and publishes it. The public Home page can announce the active cohort, while signed-in users see only cohorts attached to their own memberships or staff assignments.
5. On completion, staff close enrollment and archive the cohort. Its curriculum version, records, membership, and assignment history remain available under read-only policy.

For a January Cohort 14 launch, keep it in Planning until dates and course materials are confirmed. Build and review its content snapshot first, enroll participants through invitations, then mark it Active and publish. Do not edit Cohort 13’s curriculum to prepare Cohort 14.

The current People & Assignments screen stores illustrative data in browser `localStorage`. Its IDs and fields are examples for discussion. It does not apply cohort filtering to the existing dashboard, submissions, or operations snapshot and must not be treated as access control.
