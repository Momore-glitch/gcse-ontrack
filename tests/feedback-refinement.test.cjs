const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Core = require("../js/ontrack-feedback-refinement-core.js");

test("homepage keeps outstanding sessions in priority until the 30-minute handover", () => {
  const now = new Date(2026, 11, 16, 16, 0, 0);
  const missed = { id: "missed", date: "2026-12-16", startMinutes: 900, durationMinutes: 25, subject: "Maths", topic: "Algebra", status: "missed" };
  const next = { id: "next", date: "2026-12-16", startMinutes: 991, durationMinutes: 30, subject: "Chemistry", topic: "Bonding", status: "planned" };
  assert.equal(Core.pickHomepageAction([missed, next], now).mode, "attention");
  next.startMinutes = 990;
  assert.equal(Core.pickHomepageAction([missed, next], now).mode, "upcoming");
});

test("homepage chooses the nearest planned session when no outstanding work exists", () => {
  const now = new Date(2026, 11, 16, 16, 0, 0);
  const sessions = [
    { id: "later", date: "2026-12-17", startMinutes: 900, status: "planned", subject: "Biology", topic: "Cells" },
    { id: "soon", date: "2026-12-16", startMinutes: 1000, status: "planned", subject: "Chemistry", topic: "Bonding" }
  ];
  assert.equal(Core.pickHomepageAction(sessions, now).session.id, "soon");
});

test("homepage ignores completed sessions and breaks", () => {
  const now = new Date(2026, 11, 16, 16, 0, 0);
  const sessions = [
    { id: "done", date: "2026-12-16", startMinutes: 900, status: "completed", subject: "Maths", topic: "Algebra" },
    { id: "break", date: "2026-12-16", startMinutes: 1000, status: "planned", kind: "break" }
  ];
  assert.equal(Core.pickHomepageAction(sessions, now).mode, "empty");
});

test("resource URL normalisation removes tracking parameters, fragments and www variation", () => {
  assert.equal(
    Core.normalizedResourceUrl("https://www.example.org/topic/?utm_source=tiktok&gclid=abc#section"),
    "https://example.org/topic"
  );
  assert.equal(Core.normalizedResourceUrl("https://example.org/topic/"), "https://example.org/topic");
});

test("blocked social, entertainment and shopping sites are rejected", () => {
  for (const url of ["https://www.tiktok.com/@study", "https://instagram.com/reel/abc", "https://amazon.co.uk/book", "https://bit.ly/shortlink", "https://pornhub.com/", "https://bet365.com/"]) {
    assert.equal(Core.isBlockedResource(url), true, url);
    assert.equal(Core.resourceRelevance(url, "GCSE Chemistry revision", "Chemistry", "Bonding").ok, false);
  }
});

test("recognised learning and exam providers are accepted", () => {
  for (const url of ["https://cognito.org/", "https://www.senecalearning.com/", "https://www.aqa.org.uk/", "https://www.mathsgenie.co.uk/"]) {
    assert.equal(Core.isKnownEducationResource(url), true, url);
    assert.equal(Core.resourceRelevance(url).ok, true, url);
  }
});

test("unknown sites require educational evidence in the URL or title, not a category selected in the form", () => {
  assert.equal(Core.resourceRelevance("https://example.org/random-page", "A random page").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/random-page", "GCSE revision worksheet").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/biology-lesson", "GCSE Biology lesson").ok, true);
  assert.equal(Core.resourceRelevance("https://example.org/video", "A useful clip", "Biology", "Cell structure").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/biology-cell-structure", "Biology cell structure lesson").ok, true);
});

test("invalid and credential-bearing resource URLs are rejected by normalisation", () => {
  assert.equal(Core.normalizedResourceUrl("javascript:alert(1)"), "");
  assert.equal(Core.normalizedResourceUrl("https://user:pass@example.org/"), "");
});

test("long mapped course descriptions receive session-safe labels and retain full detail", () => {
  const full = "Chemistry — Required practical: investigate how changing the concentration of sodium thiosulfate affects the rate of reaction by measuring the time taken for a cross to disappear, explaining collision theory and controlling temperature and volume";
  const compact = Core.compactCourseTopic(full);
  assert.ok(compact.label.length <= 120);
  assert.equal(compact.detail, full);
  assert.ok(compact.label.length >= 20);
});

test("specific-topic labels are not expanded or altered when already within the session limit", () => {
  const value = "Ionic bonding";
  assert.deepEqual(Core.compactCourseTopic(value), { label: value, detail: value });
});

test("blocked shorteners and additional social or gaming domains are rejected", () => {
  for (const url of ["https://t.ly/abcd", "https://tiny.cc/abcd", "https://threads.net/@study", "https://steampowered.com/"]) {
    assert.equal(Core.isBlockedResource(url), true, url);
    assert.equal(Core.resourceRelevance(url, "GCSE Biology lesson").ok, false);
  }
});

test("topic labels replace the planner's list separator but retain the untouched full description", () => {
  const full = "Chemistry — Ionic bonding; electrostatic attraction between oppositely charged ions";
  const compact = Core.compactCourseTopic(full);
  assert.equal(compact.detail, full);
  assert.equal(compact.label.includes(";"), false);
  assert.ok(compact.label.length <= 120);
});

test("latest learning evidence keeps one newest outcome for each subject and topic", () => {
  const records = [
    { subject: "Chemistry", topic: "Ionic bonding", outcome: "practice", createdAt: "2026-12-10T10:00:00Z" },
    { subject: "Chemistry", topic: "Ionic bonding", outcome: "confident", createdAt: "2026-12-12T10:00:00Z" },
    { subject: "Chemistry", topic: "Covalent bonding", outcome: "fundamentals", createdAt: "2026-12-11T10:00:00Z" },
    { subject: "Biology", topic: "Cell structure", outcome: "practice", createdAt: "2026-12-12T10:00:00Z" }
  ];
  const latest = Core.latestTopicEvidence(records);
  assert.equal(latest.length, 3);
  assert.equal(latest.find(item => item.topic === "Ionic bonding").outcome, "confident");
  assert.deepEqual(Core.aggregateTopicEvidence(latest), [
    { subject: "Biology", confident: 0, practice: 1, fundamentals: 0, total: 1 },
    { subject: "Chemistry", confident: 1, practice: 0, fundamentals: 1, total: 2 }
  ]);
});

test("practice performance is weighted by available marks and excludes invalid results", () => {
  const scores = Core.practiceScoreBySubject([
    { subject: "Chemistry", topic: "Bonding", outcome: "practice", score: 6, maxScore: 10 },
    { subject: "Chemistry", topic: "Atomic structure", outcome: "confident", score: 8, maxScore: 10 },
    { subject: "Biology", topic: "Cells", outcome: "practice", score: 7, maxScore: 10 },
    { subject: "Physics", topic: "Waves", outcome: "practice", score: 12, maxScore: 0 }
  ]);
  assert.deepEqual(scores, [
    { subject: "Biology", score: 7, maximum: 10, topics: 1, percent: 70 },
    { subject: "Chemistry", score: 14, maximum: 20, topics: 2, percent: 70 }
  ]);
});

test("homepage overdue weekly templates stay in attention until the 30-minute handover", () => {
  const now = new Date(2026, 11, 16, 16, 0, 0);
  const missedTemplate = { id: "missed-template", day: "Mon", status: "missed", statusChangedAt: "2026-12-14T17:00:00", startMinutes: 900, subject: "Maths", topic: "Algebra" };
  const next = { id: "next", date: "2026-12-16", status: "planned", startMinutes: 991, subject: "Chemistry", topic: "Bonding" };
  assert.equal(Core.pickHomepageAction([missedTemplate, next], now).mode, "attention");
  next.startMinutes = 990;
  assert.equal(Core.pickHomepageAction([missedTemplate, next], now).mode, "upcoming");
});


test("generic subject-only links on unknown sites are not enough to pass the relevance gate", () => {
  assert.equal(Core.resourceRelevance("https://example.org/business", "Business").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/history", "History").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/business-marketing", "Marketing mix lesson").ok, true);
});

test("AQA Literature course checkpoints keep the actual text and skill in compact session labels", () => {
  const full = "AQA Literature — Macbeth: analyse the presentation of ambition, kingship, supernatural forces, moral choices, characterisation, dramatic structure, historical context and the writer's intentions across the whole play";
  const compact = Core.compactCourseTopic(full);
  assert.ok(compact.label.length <= 120);
  assert.match(compact.label, /^Macbeth:/);
  assert.equal(compact.detail, full);
});

test("common video-share parameters do not create duplicate Resource Centre links", () => {
  assert.equal(
    Core.normalizedResourceUrl("https://www.youtube.com/watch?v=abc&si=sharetoken&feature=shared"),
    Core.normalizedResourceUrl("https://youtube.com/watch?v=abc")
  );
});


test("broad public portals are accepted only on their education sections", () => {
  assert.equal(Core.isKnownEducationResource("https://www.bbc.co.uk/bitesize/guides"), true);
  assert.equal(Core.isKnownEducationResource("https://www.bbc.co.uk/news"), false);
  assert.equal(Core.isKnownEducationResource("https://www.gov.uk/government/organisations/ofsted"), false);
  assert.equal(Core.isKnownEducationResource("https://www.gov.uk/education"), true);
});


const readProjectFile = relative => fs.readFileSync(path.join(__dirname, "..", relative), "utf8");

test("shared shell presents the original logo and requested brand lockup on every product page", () => {
  const shell = readProjectFile("js/ontrack-shell.js");
  assert.match(shell, /assets\/gcse-ontrack-mark\.png/);
  assert.match(shell, /GCSE ONTRACK/);
  assert.match(shell, /A clearer way to organise your GCSE study/);
  assert.match(shell, /FEEDBACK_PAGES.*resources\.html/s);
});

test("homepage uses the 30-minute attention handover and removes storage/export notices", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(ui, /pickHomepageAction\(model\.sessions, new Date\(\), 30\)/);
  assert.match(ui, /\$\(\"\.gco-home-trust\"\)\?\.remove\(\)/);
  assert.match(ui, /function refreshHomeSummary/);
  assert.match(ui, /activityCore\?\.weekSeconds/);
});

test("homepage keeps one top-left brand lockup and removes duplicated metric and backup clutter", () => {
  const home = readProjectFile("index.html");
  const shell = readProjectFile("js/ontrack-shell.js");
  const workspace = readProjectFile("js/ontrack-core-workspace.js");
  assert.match(shell, /assets\/gcse-ontrack-mark\.png/);
  assert.doesNotMatch(home, /class="gco-home-metrics"|class="gco-home-trust"|id="gcoHomeContext"/);
  assert.match(workspace, /single top-left logo \+ wordmark lockup/);
  assert.match(home, /Your week at a glance/);
});

test("homepage weekly attention metric has an explicit sessions-needing-attention identity", () => {
  const home = readProjectFile("index.html");
  const dashboard = readProjectFile("js/ontrack-dashboard.js");
  const coordinated = readProjectFile("js/ontrack-coordinated-release.js");
  const refinement = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(home, /id="gcoWeekAttentionCount"[^>]*>[^<]*<\/strong><span>Sessions needing attention/);
  assert.doesNotMatch(dashboard, /gcoWeekResourceCount/);
  assert.match(coordinated, /getElementById\("gcoWeekAttentionCount"\)/);
  assert.match(refinement, /\$\("#gcoWeekAttentionCount"\)/);
});

test("legacy workspace enhancer no longer wraps hidden planner, calendar or progress interfaces", () => {
  const workspace = readProjectFile("js/ontrack-core-workspace.js");
  assert.match(workspace, /if \(page === "index" \|\| page === "index\.html"\) enhanceHome\(doc\)/);
  assert.doesNotMatch(workspace, /enhancePlanner|enhanceTimetable|enhanceProgress|gco-home-trust/);
});

test("homepage and calendar copy match automatic achievement and the planner-led schedule workflow", () => {
  const home = readProjectFile("index.html");
  const homeActions = readProjectFile("js/home-action-policy.js");
  const calendar = readProjectFile("js/ontrack-calendar.js");
  const workspace = readProjectFile("js/ontrack-core-workspace.js");
  assert.doesNotMatch(home, /add catch-up time|Record activity, paper practice, targets/);
  assert.match(homeActions, /Session achievement is recorded automatically/);
  assert.doesNotMatch(homeActions, /mark them complete/i);
  assert.match(calendar, /Use the Planner to choose a subject, topic and study time/);
  assert.doesNotMatch(calendar, /Add a session for this date/);
  assert.match(workspace, /View, move, reschedule and open your planned sessions/);
});

test("keyboard focus styling removes outward glow without removing a visible focus indicator", () => {
  const styles = readProjectFile("css/ontrack-feedback-refinement.css");
  assert.match(styles, /:focus-visible[^}]*outline: 2px solid/);
  assert.match(styles, /:focus-visible[^}]*box-shadow: none/);
});

test("timetable refinement no longer contains a dormant Exactly what to do renderer", () => {
  const ui = readProjectFile("js/study-planner-final-refinement.js");
  assert.doesNotMatch(ui, /Exactly what to do/);
  assert.doesNotMatch(ui, /function renderGuide\(/);
  assert.match(ui, /function renderResources\(/);
});


test("mapped topic menus replace the manual text field while unsupported menus retain a labelled fallback", () => {
  assert.deepEqual(Core.topicPickerDisplayState("whole", true), {
    pickerVisible: false, manualInputVisible: false, requiresMenuSelection: false, manualFallback: false
  });
  assert.deepEqual(Core.topicPickerDisplayState("specific", true), {
    pickerVisible: true, manualInputVisible: false, requiresMenuSelection: true, manualFallback: false
  });
  assert.deepEqual(Core.topicPickerDisplayState("specific", false), {
    pickerVisible: true, manualInputVisible: true, requiresMenuSelection: false, manualFallback: true
  });
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  const coordinator = readProjectFile("js/ontrack-coordinated-release.js");
  assert.match(ui, /topicField\.hidden = !display\.manualInputVisible/);
  assert.match(ui, /Choose at least one topic from this subject's verified course list/);
  assert.match(coordinator, /topicLabel\.hidden = mode !== "specific" \|\| hasVerifiedMenu/);
});

test("Planner gives every selected subject its own topic, purpose and date-slot tab", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  const release = readProjectFile("js/ontrack-coordinated-release.js");
  assert.match(release, /gco-subject-tab-list/);
  assert.match(release, /addSubjectChoiceGroup\(card, "What do you need to study\?", "topicMode"/);
  assert.match(release, /addSubjectChoiceGroup\(card, "How would you like to study this subject\?", "planMode"/);
  assert.match(release, /gco-subject-slots/);
  assert.match(release, /prepareSubjectPlans/);
  assert.match(release, /topicMode: card\.querySelector/);
  assert.match(ui, /Choose the topics for this subject/);
  assert.match(ui, /checkbox\.type = "checkbox"/);
  assert.match(ui, /function prepareWholeCourse/);
  assert.match(ui, /compactCourseTopic/);
  assert.match(ui, /has-slot-error/);
  assert.doesNotMatch(release, /Monday Maths · Tuesday Biology/);
});

test("Timetable leaves the calendar visible and provides the detail drawer, timer and resource access", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(ui, /legacySessionHost\.hidden = true/);
  assert.match(ui, /function openSessionDrawer/);
  assert.match(ui, /function renderDrawerResources/);
  assert.match(ui, /timerControl\.click\(\)/);
  assert.match(ui, /prepareSessionEdit/);
});

test("Progress removes exports and old confidence sections while adding evidence and activity charts", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(ui, /#workspaceBackups/);
  assert.match(ui, /removeProgressExports/);
  assert.match(ui, /gcoDailyFocusChart/);
  assert.match(ui, /gcoSubjectFocusChart/);
  assert.match(ui, /gcoTopicProgressChart/);
  assert.match(ui, /gcoPracticeScoreChart/);
});

test("Resource Centre rejects duplicates, respects current visibility filters and rerenders the active library", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  const resourceUi = readProjectFile("js/ontrack-resource-centre.js");
  assert.match(ui, /Core\.resourceRelevance/);
  assert.match(ui, /duplicateRows/);
  assert.match(ui, /Keep the student's selected library filters and search unchanged/);
  assert.doesNotMatch(ui, /subjectFilter\.value = \"all\"/);
  assert.match(ui, /dialog\.isConnected/);
  assert.match(resourceUi, /state\.view = \"active\";\s*render\(\);/);
  assert.match(resourceUi, /Your current filters hide it/);
});

test("unknown external links need both educational intent and a subject or topic signal", () => {
  assert.equal(Core.resourceRelevance("https://example.org/education", "Education and opportunities").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/learn", "Learn about our services").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/classroom", "Classroom information").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/random-page", "GCSE revision worksheet").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/biology-cells", "GCSE Biology cell structure lesson").ok, true);
  assert.equal(Core.resourceRelevance("https://example.org/maths-worksheet", "Maths exam worksheet").ok, true);
});

test("timetable edits reload the saved occurrence and can reopen the requested session drawer", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(ui, /window\.location\.href = `timetable\.html\?session=/);
  assert.match(ui, /new URLSearchParams\(window\.location\.search\)\.get\("session"\)/);
  assert.match(ui, /revealRequestedSession/);
});


test("specific-topic menu shows an actionable empty state without exposing its hidden data field", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(ui, /Choose at least one topic from this subject's verified course list/);
  assert.match(ui, /status\.classList\.toggle\("is-error", amount === 0\)/);
  assert.match(ui, /if \(area && area\.dataset\.topicTouched === "true"\) validateTopicField\(area, false\)/);
});


test("timetable drawer omits revision instructions but retains planner-matched and saved resources", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  const phase3 = readProjectFile("js/study-planner-phase3.js");
  assert.doesNotMatch(ui, /function renderDrawerStudyApproach|renderDrawerStudyApproach\(drawer, session\)/);
  assert.doesNotMatch(ui, /gco-drawer-study-approach/);
  assert.match(ui, /function renderRecommendedResources/);
  assert.match(ui, /Recommended for this topic/);
  assert.match(ui, /GCOTopicResourceCatalog/);
  assert.match(phase3, /window\.GCOTopicResourceCatalog = Object\.freeze/);
  assert.match(phase3, /getForSession: session => topicResources\(session\)/);
  assert.match(ui, /renderRecommendedResources\(drawer, session\)/);
  assert.match(ui, /renderDrawerResources\(drawer, session\)/);
});

test("timetable recommendations save without duplicating normalised, archived or deleted library links", () => {
  const phase3 = readProjectFile("js/study-planner-phase3.js");
  assert.match(phase3, /function resourceIdentity\(raw\)/);
  assert.ok(phase3.includes('url.hostname = url.hostname.toLowerCase().replace(/^www\\./, "")'));
  assert.match(phase3, /resources\.find\(row => row && resourceIdentity\(row\.url\) === identity\)/);
  assert.match(phase3, /existing\?\.deleted \|\| existing\?\.archived/);
  assert.match(phase3, /Already in Recycle Bin/);
  assert.match(phase3, /Already in Archive/);
});

test("timetable rendering preserves subject-specific study guidance and recalculates it after duration changes", () => {
  const phase3 = readProjectFile("js/study-planner-phase3.js");
  assert.match(phase3, /function studyStepsForSession\(session = \{\}\)/);
  assert.match(phase3, /const steps = studyStepsForSession\(session\)/);
  assert.match(phase3, /getStudySteps: session => studyStepsForSession\(session\)/);
  assert.match(phase3, /type === "exam-practice"/);
});

test("timetable does not add generic study-method text to older sessions", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.doesNotMatch(ui, /sessionSteps\(duration, topic/);
  assert.doesNotMatch(ui, /gco-drawer-study-approach/);
  assert.match(ui, /renderDrawerResources\(drawer, session\)/);
});

test("legacy study-step data remains available without being rendered in the calendar workspace", () => {
  const phase3 = readProjectFile("js/study-planner-phase3.js");
  assert.match(phase3, /function studyStepsForSession\(session = \{\}\)/);
  assert.match(phase3, /type === "fundamentals"/);
  assert.match(phase3, /type === "guided-application"/);
  assert.match(phase3, /type === "exam-practice"/);
  assert.match(phase3, /getStudySteps: session => studyStepsForSession\(session\)/);
  assert.match(phase3, /card\.querySelectorAll\("\.session-steps"\)\.forEach\(node => node\.remove\(\)\)/);
  assert.doesNotMatch(phase3, /details\.appendChild\(makeElement\("summary", "", "How to study this topic"\)\)/);
});

test("study activity preserves unknown ledger metadata and syncs edited session durations", () => {
  const ui = readProjectFile("js/ontrack-study-activity.js");
  const core = readProjectFile("js/ontrack-study-activity-core.js");
  assert.match(ui, /\.\.\.\(data\.studyActivity && typeof data\.studyActivity === "object" \? data\.studyActivity : \{\}\)/);
  assert.match(core, /function syncTargetDuration\(entry, durationMinutes\)/);
  assert.match(ui, /ActivityCore\?\.syncTargetDuration\?\.\(entry, session\.durationMinutes\)/);
  assert.match(ui, /entry\.state === "paused" && entry\.focusSeconds >= entry\.targetSeconds/);
});


test("Planner enhancement observer only processes newly inserted subject cards and text updates are idempotent", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(ui, /const next = String\(value \?\? ""\);[\s\S]*node\.textContent !== next/);
  assert.match(ui, /const subjectCardsAdded = records\.some\([\s\S]*node\.matches\?\.\("\.gco-course-card"\)[\s\S]*enhanceAfterRender\(\)/);
});


test("Planner replacement is scoped to the selected subjects and explains what is preserved", () => {
  const release = readProjectFile("js/ontrack-coordinated-release.js");
  assert.match(release, /function makePreview\(plan, mode, replaceFuture, replacementSubjects = null\)/);
  assert.match(release, /removableGeneratedSessions\(model\.sessions, new Date\(\), linkedIds, replacementSubjects\)/);
  assert.match(release, /countProtectedGeneratedSessions\(model\.sessions, new Date\(\), linkedIds, replacementSubjects\)/);
  assert.match(release, /future ONTRACK-generated sessions for the selected subject\(s\) only/);
  assert.match(release, /Other subjects, completed, missed, historical, manually added and resource-linked sessions/);
});

test("Progress learning evidence does not depend on legacy quick-action markup", () => {
  const dashboard = readProjectFile("js/ontrack-dashboard.js");
  assert.match(dashboard, /hasProgressWorkspace = Boolean\(document\.getElementById\("progressPage"\)\)/);
  assert.match(dashboard, /hasLegacyProgressAnchor = Boolean\(document\.getElementById\("quickActions"\)\)/);
});

test("calendar contracts into a scrollable panel when its session drawer is open", () => {
  const css = readProjectFile("css/ontrack-feedback-refinement.css");
  assert.match(css, /has-session-drawer > #gcoCalendarPanel[^}]*max-height: min\(72vh,680px\)/);
  assert.match(css, /has-session-drawer > #gcoCalendarPanel \{ max-height: 48vh; overflow: auto; \}/);
});


test("topic evidence can install on the Progress page without the retired quick-action panel", () => {
  const evidence = readProjectFile("js/ontrack-learning-evidence.js");
  assert.match(evidence, /!doc\.getElementById\("progressPage"\) && !doc\.getElementById\("quickActions"\)/);
  assert.match(evidence, /else if \(mistake && mistake\.parentNode\) mistake\.parentNode\.insertBefore\(section, mistake\)/);
});

test("planner form focus treatment stays inside fields instead of glowing into surrounding layout", () => {
  const css = readProjectFile("css/ontrack-feedback-refinement.css");
  assert.match(css, /:is\(input, select, textarea\):focus-visible[^}]*outline-offset: -2px/);
  assert.match(css, /\.gco-calendar-event\.is-selected[^}]*outline-offset: -2px/);
});
