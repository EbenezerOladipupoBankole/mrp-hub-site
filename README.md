# MRP Internship Hub

A working version of the MRP Internship Hub prototype: a static website
(plain HTML, CSS and JavaScript, no build step) with sign-in and shared data
provided by Firebase (free tier).

## What it does

| Who | Can |
|---|---|
| Anyone | Read Home, About, Learning, Assignments, Schedule, Resources, Support. Open any of the **15 detailed weekly modules** (objectives, dated live-session notes, materials, a day-by-day study plan, key terms, a self-check quiz, the week's assignment), tick off the checklist, take the quiz |
| Interns (signed in) | Submit assignments (paste a link to their work), resubmit, see status and TA feedback, see their attendance, test results and per-week module progress and quiz scores on **My progress**, track certifications and typing speed against their account |
| Staff (signed in) | **Dashboard** of all interns (attendance %, submissions, modules completed, quiz average, tests, automatic follow-up flags, CSV download), record attendance/tests/notes per intern, **review submissions** and give feedback, **edit all site content** (announcements, every part of each weekly module, assignments and instructions, the live session schedule and Zoom links, resources, contacts, tests, certifications), manage **staff access** |

## Files

```
index.html, about.html, learning.html, module.html (one week in full),
assignments.html, schedule.html, resources.html, support.html, login.html,
progress.html, staff.html
css/style.css     – look and feel
js/config.js      – settings: Firebase keys, cohort dates, footer text
js/curriculum.js  – the 15-week curriculum (starter content; staff can override it)
js/content.js     – other default content: assignments, schedule, resources, contacts, home clips
js/explainers.js  – the animated 30-second explainers (weeks 1, 3 and 8)
js/store.js       – data layer (demo mode / Firebase)
js/app.js         – page behaviour
firestore.rules   – database security rules to paste into Firebase
assets/           – logo and icon
```

## 1. Try it now (demo mode)

Open `index.html` in a browser (double-click it). With no Firebase settings
the site runs in **demo mode**: everything works, but data is stored only in
that browser. Demo accounts (password `demo1234`):

- `staff@demo.test` – coordinator view
- `admin@demo.test` – Administrator view
- `manager@demo.test` – Manager view
- `coordinator@demo.test` – Coordinator view
- `ta@demo.test` – assigned-intern TA workspace
- `accounting.instructor@demo.test` – Doug Barton’s Accounting demo workspace
- `byu.accounting.instructor@demo.test` – additional BYU Accounting instructor demo workspace
- `quickbooks.instructor@demo.test` – Jenny Groberg’s QuickBooks demo workspace
- `softskills.instructor@demo.test` – Rebecca Archibald’s Soft Skills demo workspace
- `intern@demo.test` – intern view (Intern A, B and C are sample interns too)

The instructor workspace filters weekly session topics, assignments and
schedule to the demo account's course. Instructors can add or edit assignments
for that course and review its submissions. This is a browser-side
demonstration only; Firebase roles and Firestore rules must enforce course
access before real instructor accounts are used.
The TA workspace similarly demonstrates assigned-intern attendance and
submission review. Admin, Manager, and Coordinator accounts open the full
Staff workspace. All role boundaries are simulated in local demo mode.

"Reset demo data" in the yellow bar restores the samples.

## 2. Go live with Firebase (about 15 minutes, free)

1. Go to <https://console.firebase.google.com>, click **Create a project**
   (Google Analytics is not needed).
2. **Build → Authentication → Get started → Email/Password → Enable → Save.**
3. **Build → Firestore Database → Create database** → choose a location near
   your users → start in **production mode**.
4. In Firestore, open the **Rules** tab, replace everything with the contents
   of `firestore.rules`, and click **Publish**.
5. **Project settings (gear icon) → General → Your apps → Web (`</>`)**,
   register an app (no hosting needed), and copy the `firebaseConfig` object.
6. Paste it into `js/config.js`, replacing `firebase: null`:
   ```js
   firebase: { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." },
   ```
   These keys are safe to publish; the security rules protect the data.
7. **Make yourself the first staff member:**
   - Open the site and **Create account** with your email, then click the
     confirmation link sent to your inbox (check spam).
   - In Firestore → **Data**, click **Start collection** → ID `config` →
     Document ID `staff` → field `emails`, type **array**, add one string item:
     your email in lower case → Save.
   - Sign out and sign in again. A **Staff** link appears in the menu. Add
     other coordinators/TAs from **Staff → Staff access** (each must create an
     account and confirm their email).
8. Interns create their own accounts on the **Sign in** page.

## 3. Put it on the internet

Any static host works. Two easy free options:

- **Netlify Drop:** go to <https://app.netlify.com/drop> and drag this whole
  folder onto the page. You get a link like `https://mrp-hub.netlify.app`.
- **GitHub Pages:** push the folder to a GitHub repository, then
  **Settings → Pages → Deploy from branch → main / root**.

After deploying, add the site's domain in Firebase:
**Authentication → Settings → Authorized domains → Add domain**.

## Editing

- Day to day, staff edit content from **Staff → Edit site content**. No code
  is needed.
- In **Edit site content → Weekly modules**, each list is one item per line,
  with fields separated by `|`. For example a material is
  `Video | Intro to debits | https://...` and a quiz question is
  `Question | option; option; option | number of the correct option | explanation`.
  Materials with no link show as "link coming soon".
- The curriculum is starter content written to fit the programme (Accounting
  on Fridays, QuickBooks Online on Tuesdays, Disciple Soft Skills on
  Wednesdays). Replace it with MRP's own material as it becomes available.
- Cohort dates, the follow-up attendance threshold and footer text are in
  `js/config.js`.
- The About and Schedule pages are fixed text: edit `about.html` and
  `schedule.html` directly.

## Videos

- **Watch here:** a module material whose link is a YouTube, Vimeo or Google
  Drive video, or a direct `.mp4` file, gets a **Watch here** button that plays
  it in a pop-up on the page (and ticks it off the checklist). YouTube plays
  through `youtube-nocookie.com`. For Google Drive, share the file as
  "Anyone with the link". Other links open in a new tab as before.
- **Home page clips:** three short, muted, looping clips ("Learn. Practise.
  Grow."). They play only while on screen and each has a pause button. Visitors
  who ask their device for reduced motion get them paused. To change them, edit
  `homeClips` in `js/content.js` (`src` = video file, `poster` = still image).
  Delete all three to hide the section.
- **Animated explainers:** 30-second animations built in HTML/CSS, so there
  are no video files to host. They are on the home page and on the module pages
  for weeks 1 (the accounting equation), 3 (debits and credits) and 8 (the
  accounting cycle). Each has play/pause, a seek bar and captions. To add
  another one, copy an entry in `js/explainers.js` and give it a `week`.

## Notes and limits

- The home page photo is by Daniel Thomas on Unsplash (free to use under the
  Unsplash License). It loads from Unsplash's servers. To use your own photo,
  put it in `assets/` and change the `<img src="...">` in `index.html` (and
  its `alt` text) to point to it.
- The home page video clips are free stock footage from Pexels (free to use
  under the Pexels License) and stream from Pexels' servers. For full control,
  download them and put them in `assets/`, then change the `src` in
  `js/content.js`.

- Submissions are **links** (Google Drive, OneDrive…), not file uploads.
  Firebase file storage requires a paid plan.
- Staff notes are stored separately and interns cannot read them. Interns can
  see their own attendance, test results, submissions and feedback.
- In demo mode, demo passwords are stored in the browser. That is fine for
  demos only. Never put real data in demo mode.
