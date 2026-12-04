const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");

function loadDashboardHelpers() {
  const document = {
    addEventListener() {},
    getElementById() { return null; },
    querySelector() { return null; }
  };
  const window = { __GCO_HOME_TEST_MODE__: true };
  const localStorage = { getItem() { return null; } };
  const source = fs.readFileSync(path.join(root, "js/ontrack-dashboard.js"), "utf8");
  vm.runInNewContext(source, { window, document, localStorage, console, Date });
  assert.ok(window.GCOHomeDashboardTest, "dashboard test helpers should be exposed in test mode");
  return window.GCOHomeDashboardTest;
}

function loadStorageLayer(seed = {}) {
  class MemoryStorage {
    constructor() { this.values = new Map(); }
    getItem(key) { return this.values.has(String(key)) ? this.values.get(String(key)) : null; }
    setItem(key, value) { this.values.set(String(key), String(value)); }
    removeItem(key) { this.values.delete(String(key)); }
    clear() { this.values.clear(); }
  }

  const localStorage = new MemoryStorage();
  Object.entries(seed).forEach(([key, value]) => localStorage.setItem(key, value));
  const window = { crypto: { randomUUID: () => "test-id" } };
  const document = {
    addEventListener() {},
    createElement() { return { set textContent(value) { this._text = value; }, get innerHTML() { return this._text || ""; } }; },
    querySelectorAll() { return []; }
  };
  const context = { Storage: MemoryStorage, localStorage, window, document, location: { pathname: "/progress.html" }, console, Date };
  const source = fs.readFileSync(path.join(root, "storage.js"), "utf8");
  vm.runInNewContext(source, context);
  return localStorage;
}

test("weekly metrics include this Monday–Sunday window, not historical dated sessions", () => {
  const api = loadDashboardHelpers();
  const now = new Date(2026, 11, 4, 10, 0);
  const sessions = [
    { id: "prev-week", date: "2026-11-29", status: "completed", completedAt: "2026-11-29T12:00:00Z" },
    { id: "late-completed", date: "2026-11-29", status: "completed", completedAt: "2026-12-01T12:00:00Z" },
    { id: "late-missed", date: "2026-11-29", status: "missed", statusChangedAt: "2026-12-02T18:00:00Z" },
    { id: "monday", date: "2026-11-30", status: "planned" },
    { id: "next-week", date: "2026-12-07", status: "planned" },
    { id: "weekly-template", day: "Fri", status: "planned" },
    { id: "done-this-week", day: "Wed", status: "completed", completedAt: "2026-12-02T12:00:00Z" },
    { id: "done-last-week", day: "Wed", status: "completed", completedAt: "2026-11-25T12:00:00Z" },
    { id: "missed-this-week", day: "Thu", status: "missed", statusChangedAt: "2026-12-03T18:00:00Z" },
    { id: "missed-last-week", day: "Thu", status: "missed", statusChangedAt: "2026-11-26T18:00:00Z" },
    { id: "missed-unknown-date", day: "Tue", status: "missed" },
    { id: "break", date: "2026-12-04", kind: "break", status: "planned" }
  ];
  const ids = api.sessionsForCurrentWeek(sessions, now).map(item => item.id).sort();
  assert.deepEqual(ids, ["done-this-week", "late-completed", "late-missed", "monday", "missed-this-week", "weekly-template"].sort());
});

test("week bounds start Monday and end before the following Monday", () => {
  const api = loadDashboardHelpers();
  const bounds = api.currentWeekBounds(new Date(2026, 11, 4, 10, 0));
  assert.equal(bounds.start.getFullYear(), 2026);
  assert.equal(bounds.start.getMonth(), 10);
  assert.equal(bounds.start.getDate(), 30);
  assert.equal(bounds.end.getMonth(), 11);
  assert.equal(bounds.end.getDate(), 7);
});

test("stale missed and overdue dated sessions do not outrank the upcoming schedule", () => {
  const api = loadDashboardHelpers();
  const now = new Date(2026, 11, 4, 10, 0);
  const items = api.nextOccurrences([
    { id: "old-missed", date: "2026-10-01", status: "missed", startMinutes: 600, durationMinutes: 25 },
    { id: "old-overdue", date: "2026-11-20", status: "planned", startMinutes: 600, durationMinutes: 25 },
    { id: "recent-missed", date: "2026-12-02", status: "missed", startMinutes: 600, durationMinutes: 25 },
    { id: "soon", date: "2026-12-04", status: "planned", startMinutes: 660, durationMinutes: 25 },
    { id: "later", date: "2026-12-04", status: "planned", startMinutes: 840, durationMinutes: 25 }
  ], now);
  assert.deepEqual(items.map(item => item.session.id), ["recent-missed", "soon", "later"]);
});

test("recent date-less missed entries require a timestamp and are anchored to that event date", () => {
  const api = loadDashboardHelpers();
  const now = new Date(2026, 11, 4, 10, 0);
  const items = api.nextOccurrences([
    { id: "legacy-unknown", day: "Thu", status: "missed", startMinutes: 600, durationMinutes: 25 },
    { id: "old-missed", day: "Thu", status: "missed", statusChangedAt: "2026-11-20T18:00:00Z", startMinutes: 600, durationMinutes: 25 },
    { id: "recent-missed", day: "Thu", status: "missed", statusChangedAt: "2026-12-03T18:00:00Z", startMinutes: 600, durationMinutes: 25 },
    { id: "next-week", day: "Sat", status: "planned", startMinutes: 600, durationMinutes: 25 }
  ], now);
  assert.deepEqual(items.map(item => item.session.id), ["recent-missed", "next-week"]);
  assert.equal(items[0].dateISO, "2026-12-03");
  assert.equal(items[0].status, "missed");
});

test("pickNextSession uses the same recent-first, stale-filtered ordering", () => {
  const api = loadDashboardHelpers();
  const next = api.pickNextSession([
    { id: "stale", date: "2026-10-01", status: "missed", startMinutes: 600 },
    { id: "future", date: "2026-12-05", status: "planned", startMinutes: 600 }
  ], new Date(2026, 11, 4, 10, 0));
  assert.equal(next.s.id, "future");
  assert.equal(next.status, "planned");
});

test("the shared storage layer adds status-change dates without losing session fields", () => {
  const initialModel = { mode: "weekly", sessions: [{ id: "s1", status: "planned", subject: "Maths", topic: "Algebra" }] };
  const storage = loadStorageLayer({
    gcoStudyPlanner_v1: JSON.stringify(initialModel),
    gcoPlannerDraft_v1: JSON.stringify({ topic: "Fractions" }),
    gcoLearningEvidence_v1: JSON.stringify({ records: [{ subject: "Maths", topic: "Algebra" }] }),
    resources: JSON.stringify([{ id: "r1", title: "Past paper" }])
  });

  const changed = { ...initialModel, sessions: [{ ...initialModel.sessions[0], status: "missed" }] };
  storage.setItem("gcoStudyPlanner_v1", JSON.stringify(changed));
  const saved = JSON.parse(storage.getItem("gcoStudyPlanner_v1"));
  assert.equal(saved.sessions[0].status, "missed");
  assert.equal(saved.sessions[0].subject, "Maths");
  assert.equal(saved.sessions[0].topic, "Algebra");
  assert.ok(Number.isFinite(Date.parse(saved.sessions[0].statusChangedAt)));

  const timestamp = saved.sessions[0].statusChangedAt;
  storage.setItem("gcoStudyPlanner_v1", JSON.stringify({
    sessions: [{ id: "s1", status: "missed", subject: "Maths", topic: "Algebra" }]
  }));
  const savedAgain = JSON.parse(storage.getItem("gcoStudyPlanner_v1"));
  assert.equal(savedAgain.sessions[0].statusChangedAt, timestamp);
  assert.equal(savedAgain.mode, undefined);
});

test("automatic backup includes planner drafts and topic-learning evidence", () => {
  const storage = loadStorageLayer({
    gcoStudyPlanner_v1: JSON.stringify({ sessions: [] }),
    gcoPlannerDraft_v1: JSON.stringify({ topic: "Fractions" }),
    gcoLearningEvidence_v1: JSON.stringify({ records: [] }),
    resources: JSON.stringify([])
  });
  const backup = JSON.parse(storage.getItem("gcoAutoBackup_v1"));
  assert.equal(backup.version, 1);
  assert.ok(Object.hasOwn(backup.data, "gcoPlannerDraft_v1"));
  assert.ok(Object.hasOwn(backup.data, "gcoLearningEvidence_v1"));
  assert.ok(Object.hasOwn(backup.data, "gcoStudyPlanner_v1"));
});

test("Progress page loads the same root storage module as the other core pages", () => {
  const html = fs.readFileSync(path.join(root, "progress.html"), "utf8");
  assert.match(html, /<script src="storage\.js"><\/script>/);
  assert.doesNotMatch(html, /<script src="js\/storage\.js"><\/script>/);
});


test("automatic backup covers every standalone student record store", () => {
  const storage = loadStorageLayer({
    gcoStudyPlanner_v1: JSON.stringify({ sessions: [] }),
    gcoPlannerDraft_v1: JSON.stringify({ topic: "Fractions" }),
    gcoLearningEvidence_v1: JSON.stringify({ records: [] }),
    gcoRevisionMission_v1: JSON.stringify({ mission: null, history: [] }),
    gcoPremiumEvidence_v1: JSON.stringify([{ id: "e1", topic: "Algebra" }]),
    resources: JSON.stringify([]),
    progressData: JSON.stringify([{}]),
    gcoFreeMistakes_v1: JSON.stringify([]),
    premiumStudySessions: JSON.stringify([]),
    premiumErrorBank: JSON.stringify([])
  });
  const backup = JSON.parse(storage.getItem("gcoAutoBackup_v1"));
  [
    "gcoStudyPlanner_v1", "gcoPlannerDraft_v1", "gcoLearningEvidence_v1",
    "gcoRevisionMission_v1", "gcoPremiumEvidence_v1", "resources",
    "progressData", "gcoFreeMistakes_v1", "premiumStudySessions", "premiumErrorBank"
  ].forEach(key => assert.ok(Object.hasOwn(backup.data, key), `${key} should be included in the automatic backup`));
});

test("explicit removal of a protected key persists and is not restored on reload", () => {
  const storage = loadStorageLayer({
    gcoStudyPlanner_v1: JSON.stringify({ sessions: [] }),
    premiumStudySessions: JSON.stringify([{ id: "old-session", subject: "Maths" }])
  });

  storage.removeItem("premiumStudySessions");
  assert.equal(storage.getItem("premiumStudySessions"), null);

  const backup = JSON.parse(storage.getItem("gcoAutoBackup_v1"));
  assert.equal(Object.hasOwn(backup.data, "premiumStudySessions"), false);

  // A fresh page load must not resurrect the deliberately removed record.
  const reloaded = loadStorageLayer({ gcoAutoBackup_v1: JSON.stringify(backup) });
  assert.equal(reloaded.getItem("premiumStudySessions"), null);
});

test("deleting the final protected key writes an empty recovery snapshot", () => {
  const storage = loadStorageLayer({
    gcoRevisionMission_v1: JSON.stringify({ mission: { topic: "Fractions" }, history: [] })
  });

  storage.removeItem("gcoRevisionMission_v1");
  const backup = JSON.parse(storage.getItem("gcoAutoBackup_v1"));
  assert.deepEqual(Object.keys(backup.data), []);

  const reloaded = loadStorageLayer({ gcoAutoBackup_v1: JSON.stringify(backup) });
  assert.equal(reloaded.getItem("gcoRevisionMission_v1"), null);
});

test("recovery restores missing records but never overwrites a present value", () => {
  const backup = {
    version: 1,
    savedAt: new Date().toISOString(),
    data: {
      resources: JSON.stringify([{ id: "backup", title: "Backup resource" }]),
      progressData: JSON.stringify([{ papers: 2 }])
    }
  };
  const storage = loadStorageLayer({
    gcoAutoBackup_v1: JSON.stringify(backup),
    resources: JSON.stringify([{ id: "current", title: "Current resource" }])
  });

  assert.deepEqual(JSON.parse(storage.getItem("resources")).map(x => x.id), ["current"]);
  assert.deepEqual(JSON.parse(storage.getItem("progressData")).map(x => x.papers), [2]);
});


test("Mission and Premium Tracker load shared storage before writing student records", () => {
  const mission = fs.readFileSync(path.join(root, "mission.html"), "utf8");
  const premium = fs.readFileSync(path.join(root, "premium-tracker.html"), "utf8");
  const missionStorage = mission.indexOf('<script src="storage.js"></script>');
  const missionFeature = mission.indexOf('<script src="js/revision-mission.js"></script>');
  const premiumStorage = premium.indexOf('<script src="storage.js"></script>');
  const premiumFeature = premium.indexOf('<script src="js/premium-tracker.js"></script>');
  assert.ok(missionStorage >= 0 && missionStorage < missionFeature, "Mission must load storage.js before revision-mission.js");
  assert.ok(premiumStorage >= 0 && premiumStorage < premiumFeature, "Premium Tracker must load storage.js before premium tracker scripts");
});
