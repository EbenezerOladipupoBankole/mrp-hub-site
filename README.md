# MRP Internship Hub

An invitation-only internship operations platform for Mountain River Partners:
controlled admission, programmes and cohorts, weekly learning, assignments with
Teaching Assistant and Instructor feedback, attendance, progress, notifications,
reporting and an audit log.

> **Status: stakeholder demonstration prototype.** It is not an approved MRP
> production service. All people and records in demo mode are fictional, and
> email is simulated (nothing is sent). See [docs/HANDOVER.md](docs/HANDOVER.md)
> for what production needs.

## Run it

Requirements: [Node.js](https://nodejs.org) 20 or later (tested with 24). No
other software or internet service is needed to run the Hub.

```
npm start
```

Open <http://localhost:3000>. On first start the server creates `data/` (git-ignored)
with the demo database and a server encryption key, and loads the sample data.

### Demo accounts

Every demo account uses the password `demo1234`. The **Sign in** page lists them as
one-click buttons, and the yellow banner on every page has a **View as** role
switcher that opens a fresh session for another demo account.

| Role | Email | What to try |
|---|---|---|
| Admin | admin@example.test | Staff roles (People), settings, **Reset demo data** (banner) |
| Manager | manager@example.test | Organisation-wide admissions, cohorts, reports |
| Coordinator | coordinator@example.test | Bookkeeping/Accounting and Finance only |
| Coordinator | coordinator.health@example.test | Medical Billing and Travel only |
| Instructor | instructor.accounting@example.test | Accounting course: drafts, proposals, decisions |
| Instructor | instructor.quickbooks@example.test | QuickBooks course, certification tracker |
| Instructor | instructor.softskills@example.test | Soft Skills course, typing tracker |
| Teaching Assistant | ta@example.test | Assigned interns, review queue, attendance |
| Intern | intern@example.test | Enrolled in two programmes at once |
| Applicant | applicant@example.test | Registered, waiting for an admission decision |

Test hook: an invitation address containing `+bounce` fails on its first
simulated delivery, so **Retry failed only** can be demonstrated.

### Settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port to listen on (the server listens on 127.0.0.1 only) |
| `HUB_DATA_DIR` | `./data` | Data file, uploaded files and server key |
| `HUB_DEMO_MODE` | `1` | `0` blocks demo accounts (even in a folder that has demo data), the role switcher and reset. Use a new, empty `HUB_DATA_DIR` for real use |
| `HUB_PUBLIC_URL` | address in use | Base address for invitation links |
| `HUB_SECURE_COOKIES` | `0` | `1` when served over HTTPS |

Outside demo mode, create the first Admin with `node server/create-admin.js you@your-domain`.

## Test it

```
npm install        # once: installs playwright-core (development only)
npm test           # API acceptance and security tests (about 15 seconds)
npm run test:browser   # every page x every role x six widths, plus the workflows at all six widths (uses installed Chrome or Edge)
```

## What is where

```
server/            Node.js server, no runtime dependencies
  app.js           sessions, request protection, routing, static files
  policy.js        roles, scopes and every permission check
  routes/          auth, catalogue (programmes, cohorts), admissions, work (assignments, reviews), ops (attendance, reports, people)
  seed.js          fictional demonstration data
  content/         Bookkeeping/Accounting curriculum (from the original prototype)
*.html             pages (one shared shell each)
js/core.js         shared browser code: API, layout, navigation, dialogs, tables
js/pages/*.js      one script per page
js/learn.js        weekly-module helpers; js/explainers.js animated explainers
css/style.css      MRP visual identity (original), extended for the new screens
tests/api          acceptance and security tests (node:test)
tests/browser      page, viewport and workflow tests (playwright-core)
docs/              architecture, data model, permissions, handover
docs/legacy/       Firestore rules and notes from the original prototype (reference only)
```

The original browser-only prototype is preserved at git tag
`prototype-baseline-2026-12-22`.
