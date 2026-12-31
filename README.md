# GATE DA Planner · 2027

A free, unofficial study planner for GATE Data Science and Artificial Intelligence. Pick your study days, set a target and see what to work on today. The planner runs entirely in your browser.

**Start here** — Download [index.html](./index.html) using GitHub’s **Download raw file** button and open the saved file in a modern browser. You can also choose **Code → Download ZIP**, extract the folder and open `index.html`. The app, icons and font are bundled in that single file. Only links to external resources need internet access.

## Try a realistic week

1. Open **Adjust plan**. Set daily hours to 2, weekend hours to 4, and deselect Sunday. That gives you 14 hours across six days. Choose a focus subject, a start time and your own marks target.
2. Open **Study plan**. Check Saturday for longer study blocks. A full mock needs 180 minutes, so the planner skips two-hour weekdays when scheduling one.
3. If an assignment takes over Friday, choose **Edit schedule → Take this day off**. The week now has 12 hours. Completed sessions stay recorded, and unfinished syllabus topics return to the queue. Unlinked custom tasks on that date are removed.
4. Use **Syllabus** to mark topics you already know. Each of the 70 study units includes a short exercise. Checking a linked session also completes its topics.
5. In **PYQ practice**, choose a year and subject, then log attempts, correct answers, marks after penalties and notes. Use **Mock tests** for full scores out of 100. Logging marks and completing a study block are separate actions.

## How the planner adapts

| Common problem                       | What the app does                                                                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| A full timetable is overwhelming     | A day under 90 minutes gets one lesson and one practice block.                                                                         |
| A weak subject needs attention       | Pick a subject to bring its high-priority units forward and give its section more time. The default focus is maths foundations.        |
| Small practice sets distort averages | Accuracy uses total correct answers divided by total attempts. Mixed sets count toward the overall result only.                        |
| Scores are hard to act on            | The planner suggests a subject to revisit when accuracy is below 75% after at least five attempts. You decide whether to switch focus. |
| The exam is approaching              | Remaining hours, new topics, practice targets and mocks reflect available days and completed work. Warnings flag an overloaded plan.   |
| A device change could erase progress | Export a JSON backup and restore it in another browser. The app validates it before asking you to replace your plan.                   |

**Planning assumptions.** The default example uses 4½ hours a day, a 50–60+ mark target, six mocks, 195 attempts and seven revision days. Change these in **Adjust plan**. Repeated questions count as attempts. No score or rank is predicted. Time budgets exclude 10-minute breaks. Dates follow Indian Standard Time and exclude exam day. Explicitly edited future dates override the weekly pattern. The schedule starts with high-priority units, then covers the rest. Priority labels and review thresholds are study suggestions.

## Privacy and backups

- There is no account, analytics service or remote database. Browser storage belongs to the browser profile and file location. People sharing that profile may see the same data.
- Use **Backup & restore → Download backup** regularly, especially before clearing site data, moving the file, using private browsing or installing a new version. Some browsers restrict storage for local files. Watch for the storage warning.
- The backup contains your scores and notes in plain text. Keep it private. Sharing a fresh copy of the HTML file does not share the stored progress.
- To transfer your plan, open the planner on the other device, choose **Import a backup**, check the summary, then select **Replace plan**. This replaces the existing plan instead of merging records.

## Official resources

The 2027 DA paper and General Aptitude are organized into study units for practice. Check the original PDFs for exact wording and verify your session on your admit card.

- [DA syllabus](https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf) and [General Aptitude](https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/GA_GATE2027_Syllabus.pdf)
- [IIT Madras paper schedule](https://gate2027.iitm.ac.in/examination_schedule) and [important dates](https://gate2027.iitm.ac.in/important_dates)
- [Previous papers and answer keys](https://gate2027.iitm.ac.in/download) and [official mock links](https://gate2027.iitm.ac.in/mock_test_links)

The schedule checked on 25 December 2026 lists both DA sessions on **14 February 2027**, tentatively. The offline app cannot receive date changes automatically. If the official date changes, update **Planning date**. This project has no affiliation with the GATE organizing institute.

## Build and contribute

Use Node.js 22.18+ or 24 and npm. The checked-in HTML is generated from the TypeScript source.

```sh
npm ci
npm run verify
```

This checks types, runs the test suite, and rebuilds both `index.html` and `dist/index.html`. Open the generated file directly. No API key, server or deployment is required.

| File                                 | Purpose                                                             |
| ------------------------------------ | ------------------------------------------------------------------- |
| `src/planner.ts`                     | Time allocation, mock dates, topic selection and score calculations |
| `src/syllabus.ts`                    | Study units, priority suggestions and official sources              |
| `src/storage.ts` and `src/backup.ts` | Browser storage, tab conflicts and backup validation                |
| `src/page.tsx` and `src/dialogs.tsx` | Dashboard, charts and editing controls                              |
| `tests/`                             | Calendar, workload, scoring and backup cases                        |

Contributions are welcome. Explain the student problem, add a small reproducible test and rebuild the HTML. Use fictional examples in bug reports. Please keep personal backups and screenshots containing private information out of commits.

## License

The original project code and artwork use the [MIT license](LICENSE). Geist is covered by its [SIL Open Font License](assets/geist-license.txt). The generated HTML contains license notices for the bundled font, React, React DOM, Scheduler, Lucide and Zod. Linked exam materials remain with their respective owners.


## GATE DA Mock Studio v1.1

### Features
- Covers all official GATE DA 2027 subjects: Probability & Statistics, Linear Algebra, Calculus & Optimization, Programming & Data Structures, Algorithms, Database Management & Warehousing, Machine Learning, Artificial Intelligence, and General Aptitude.
- Supports MCQ, MSQ, and NAT question types with difficulty levels (Easy, Medium, Adaptive) and 5, 10, 20, or 30 question sets.
- Timers for 15, 30, or 180 minutes with `< 1 min` warning and automatic submission at zero.
- Question navigator palette (answered, unanswered, marked-for-review) and a pre-submission Review Answers screen.
- Section-wise DA vs. General Aptitude scoring, projected score out of 100, topic-wise accuracy, weakest-topic detection, and personalized revision mocks.
- Automatic sync to the existing Mock Tracker and `localStorage` / JSON backup & restore.

### Scoring Rules
- **MCQ:** +1 or +2 for correct; `-1/3` (1-mark) or `-2/3` (2-mark) for wrong answers.
- **MSQ & NAT:** Full marks for exact/within-tolerance answers; no negative marking.

### Privacy
- 100% client-side. No paid APIs, API keys, analytics, tracking, or login. All data stays in your browser's `localStorage` and JSON backups.

### Running Locally & Tests
```bash
npm install
npm run check
npm test
npm run build
npm run verify
```

### Exam Date & Official Schedule
- **Default Exam Date:** `2027-02-14` (Sunday, 14 February 2027 — tentative IIT Madras GATE 2027 schedule: DA1 9:30 am–12:30 pm IST, DA2 2:30–5:30 pm IST).
- **Official Timetable:** https://gate2027.iitm.ac.in/examination_schedule

### Question Bank & Paper Counts
- **3 Independent Full Papers (Papers A, B, C):** `195` distinct original questions (`65` per paper: `10` GA / `15` marks + `55` DA / `85` marks = `100` marks, `180` minutes).
- **Separate Maths & Drill Bank (`DRILL_BANK`):** `71` isolated practice/revision questions (covering Probability, Statistics, Linear Algebra, Calculus, Optimization, Machine Learning, Algorithms, DBMS, AI, and General Aptitude with `Beginner -> Worked -> Follow-up` stages) so routine drills never reveal unseen full-paper questions.

### Full Release Feature Summary & Limitations
- **Planning & Analytics:** Daily study schedule, 7-day Weekly Adaptive Planner, Weekly Progress Review (with recovery plans & JSON export), Monthly Progress Dashboard (30-day & calendar-month consistency, score growth, phase progress), **Study consistency** streak tracker, and longitudinal Mock Analytics (`First attempt`, `Retake`, `Practice`, `Legacy / Unassigned`).
- **Offline Tutor:** `71` reviewed drill notes covering 100% of `DRILL_BANK` across all 9 GATE DA areas with deterministic `"Worked solution"` explanations, first-step hints for unanswered items, and zero external API dependency.
- **Learning Outcomes & Persistent Delayed Retries:** Links chosen revision activities (`Worked Example`, `Easier Drill`, `Delayed Retry`) via a stable `interventionId` (including scheduled retries persisted across reloads) to fresh follow-up results under the baseline rule-based policy (`baseline-rule`), excluding unlinked/legacy records and gating comparisons on `>= 10` linked outcomes per activity.
- **Optional Revision Activity Experiment & Data Quality Audit:** Opt-in balanced seeded assignment across `worked-example`, `easier-drill`, and `delayed-retry` using reviewed non-repeating drills, active per-question response timing (marked `Unavailable` after reload or when skipped), a Collection Progress panel, and an observational Data Quality Audit with privacy-safe schema-versioned JSON export (`gate-da-experiment-audit`).
- **Experimental AI Question Generator:** Disabled by default; requires a separate server-side endpoint (`scripts/ai-question-server.mjs`) with server-only environment variables. Generated items remain `"AI draft"` and never affect official mock scores.
- **Limitations:** Papers A, B, and C (`195` questions) are in-repo practice material verified structurally and mathematically in-repo, but independent external subject-matter sign-off is still pending. Learning-outcome and experiment summaries are single-student observational data and cannot establish causal effectiveness.
