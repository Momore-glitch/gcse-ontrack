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
  assert.equal(Core.resourceRelevance("https://example.org/random-page", "GCSE revision worksheet").ok, true);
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
  assert.match(ui, /activityCore\?\.currentStreak/);
});

test("Planner removes fixed weekly rotation and replacement controls and provides a course topic checkbox picker", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(ui, /rotationLabel\?\.remove\(\)/);
  assert.match(ui, /replacement\.checked = true/);
  assert.match(ui, /label\.hidden = true/);
  assert.match(ui, /Choose the topics for this subject/);
  assert.match(ui, /checkbox\.type = \"checkbox\"/);
  assert.match(ui, /compactCourseTopic/);
  assert.match(ui, /has-slot-error/);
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

test("Resource Centre rejects duplicate and irrelevant links and restores visibility filters after a successful save", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(ui, /Core\.resourceRelevance/);
  assert.match(ui, /duplicateRows/);
  assert.match(ui, /subjectFilter\.value = \"all\"/);
  assert.match(ui, /dialog\.isConnected/);
});

test("generic education or learning wording alone does not make an unrelated external page relevant", () => {
  assert.equal(Core.resourceRelevance("https://example.org/education", "Education and opportunities").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/learn", "Learn about our services").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/classroom", "Classroom information").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/biology-cells", "GCSE Biology cell structure lesson").ok, true);
});

test("timetable edits reload the saved occurrence and can reopen the requested session drawer", () => {
  const ui = readProjectFile("js/ontrack-feedback-refinement.js");
  assert.match(ui, /window\.location\.href = `timetable\.html\?session=/);
  assert.match(ui, /new URLSearchParams\(window\.location\.search\)\.get\("session"\)/);
  assert.match(ui, /revealRequestedSession/);
});
