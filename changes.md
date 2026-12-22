Please add a new link for Weekly zoom meetings.
Please change the landing page with this image? ![alt text](<Landing page image.png>)

So I've Tried to Update it and the schedule but After Committing it, it didn't work. Kindly check it.

---

## Responses (22 Dec 2026, Hub build on branch feature/hub-build)

- **Weekly Zoom links:** every cohort's live-session schedule now has a Zoom link per session. Power Users set it under Programmes and cohorts → a cohort → Details and schedule. Interns see "Join on Zoom" on the Schedule page and on each module's live sessions.
- **Landing page image:** done. It is now `assets/landing-hero.jpg`, compressed from 1.9 MB to 88 KB; the original PNG is kept in git history.
- **Schedule edits not showing after committing:** the cause was that content saved from the old Staff page was stored in each browser and overrode the defaults in `js/content.js`, so committed changes never appeared for anyone who had saved once. Content now lives on the server, and schedules are edited per cohort in the Hub itself, so changes show for everyone immediately.
