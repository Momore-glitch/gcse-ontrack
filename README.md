# GCSE ONTRACK — Local-first study organiser

GCSE ONTRACK helps UK GCSE students plan study time, manage a calendar, organise their own learning links and review progress. It is an organiser, not a hosted revision-content library.

## Product principles

- No account, subscription, paid API or required hosted backend.
- Static HTML, CSS and vanilla JavaScript, suitable for GitHub Pages.
- Student data stays in the current browser. It does not automatically sync between devices or browsers.
- Export a full workspace backup from Progress before changing device, browser or clearing site data. Resource Centre also offers a resource-only backup.
- Existing storage keys and records are preserved. Opening the site must not silently clear a user's data.
- External learning links are third-party resources. In-page viewing depends on each provider's embedding rules; the original link remains available when embedding is blocked.

## Main areas

- **Home** — next scheduled session, current-week summary and shortcuts.
- **Planner** — course-aware topic planning, realistic availability windows, session-length and break preferences.
- **Timetable** — dated calendar, manual sessions, move/resize interactions and overlap checks.
- **Progress** — timetable activity, subject confidence, topic learning evidence, Mistake & Fix Log, and full workspace backup/restore.
- **Resource Centre** — local links, tags, notes, search, filter, favourites, pinning, archive, recycle bin and import/export.

## Curriculum-map boundaries

Automatic course checkpoints are selected by awarding organisation and qualification. They are representative planning checkpoints, not a claim that every specification sub-point or exam-tier exclusion has been fully mapped. Check the current course specification and your school's route.

- AQA Combined Science requires selecting Trilogy (8464) or Synergy (8465), plus Foundation/Higher. These have separate checkpoint lists. The Synergy list includes the 4.9 key-ideas synthesis checkpoint as well as topics 4.1–4.8.
- AQA History requires one school-selected option from each of the four option groups. Automatic checkpoints are currently available only for Germany 1890–1945, the inter-war years 1918–1939, Health and the people, and Elizabethan England. Other valid routes should use manual topic entry until mapped.
- AQA English Literature topic generation requires the student's actual Shakespeare text, 19th-century novel, modern text and poetry cluster.
- The BTEC Digital Information Technology map is restricted to Pearson BTEC Tech Award Digital Information Technology (2022), qualification 603/7050/6.

## Development and checks

The app uses browser-local storage. Important stores include the study plan, planner draft, timetable, learning evidence, resources, progress data, mistake log and revision-mission history. Progress provides a full workspace JSON export/import covering every established student-data store, including retained legacy records. Import restores only missing sections; an existing value in the current browser is never overwritten. The rolling automatic recovery snapshot remains separate from the downloadable backup. Do not rename, delete or overwrite storage keys without a tested migration and backup plan.

Legacy account, subscription and Premium-related scripts and SQL files remain in the repository for historical compatibility, but no current public HTML page loads them. The former account, subscription and Premium Tracker routes now explain the local-first approach and direct students to the free workspace.

The `tests/` folder contains Node's built-in test-runner tests for calendar manipulation, weekly dashboard metrics, storage safety, course mapping and full-workspace backup/restore. JavaScript syntax checks can be run for all files with `node --check`. No build step is required for the hosted site.

## Uploading a complete replacement

Back up the current repository first. Extract the supplied ZIP, open the `gcse-ontrack-main` folder, and upload its contents to the repository root so `index.html`, `plan.html`, `css/`, `js/`, `assets/` and root-level compatibility files retain their paths. Upload the complete extracted contents, not the ZIP file itself. Do not delete browser data when replacing website files. The site is static; there is no package installation or build step.
Deployment refresh requested — 10 December 2026.
