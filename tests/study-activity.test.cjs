const test = require("node:test");
const assert = require("node:assert/strict");
const Activity = require("../js/ontrack-study-activity-core.js");
const Release = require("../js/ontrack-coordinated-release.js");

const date = (year, monthIndex, day, hour = 12) => new Date(year, monthIndex, day, hour, 0, 0);
const memoryStorage = initial => {
  const values = new Map(Object.entries(initial || {}));
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
    inspect: key => values.get(key)
  };
};
const planned = (id, values = {}) => ({
  id, day: "Mon", date: "2026-12-14", startMinutes: 960, durationMinutes: 25,
  kind: "study", subject: "Maths", topic: "Sequences", status: "planned", source: "generated", ...values
});

test("foreground timer checkpoints correctly parse ISO timestamps and stop at the planned duration", () => {
  const entry = { state: "active", lastStartedAt: "2026-12-14T16:00:00.000Z", targetSeconds: 600, focusSeconds: 120, dailySeconds: {} };
  const added = Activity.applyFocusCheckpoint(entry, Date.parse("2026-12-14T16:05:00.000Z"));
  assert.equal(added, 300);
  assert.equal(entry.focusSeconds, 420);
  assert.equal(entry.dailySeconds["2026-12-14"], 300);
  assert.equal(entry.lastStartedAt, "2026-12-14T16:05:00.000Z");
  const capped = Activity.applyFocusCheckpoint(entry, Date.parse("2026-12-14T16:20:00.000Z"));
  assert.equal(capped, 180);
  assert.equal(entry.focusSeconds, 600);
});

test("timer checkpoints split tracked focus time correctly at local midnight", () => {
  const started = new Date(2026, 11, 16, 23, 59, 50);
  const ended = new Date(2026, 11, 17, 0, 0, 10);
  const entry = { state: "active", lastStartedAt: started.toISOString(), targetSeconds: 120, focusSeconds: 0, dailySeconds: {} };
  assert.equal(Activity.applyFocusCheckpoint(entry, ended.getTime()), 20);
  assert.equal(entry.dailySeconds[Activity.localISO(started)], 10);
  assert.equal(entry.dailySeconds[Activity.localISO(ended)], 10);
  assert.equal(entry.focusSeconds, 20);
});

test("editing a planned duration updates an active or paused timer target without changing tracked focus", () => {
  const entry = { state: "paused", targetSeconds: 1500, focusSeconds: 420, updatedAt: "old" };
  assert.equal(Activity.syncTargetDuration(entry, 30), true);
  assert.equal(entry.targetSeconds, 1800);
  assert.equal(entry.focusSeconds, 420);
  assert.equal(Activity.syncTargetDuration(entry, 30), false);
  entry.state = "completed";
  assert.equal(Activity.syncTargetDuration(entry, 20), false);
  assert.equal(entry.targetSeconds, 1800);
});

test("daily totals sum tracked focus time without counting scheduled duration", () => {
  const totals = Activity.sumDaily([
    { dailySeconds: { "2026-12-14": 300, "2026-12-15": 600 } },
    { dailySeconds: { "2026-12-14": 420 } }
  ]);
  assert.deepEqual(totals, { "2026-12-14": 720, "2026-12-15": 600 });
});

test("weekly study time uses a Monday-to-Sunday week boundary", () => {
  const daily = { "2026-12-13": 900, "2026-12-14": 600, "2026-12-20": 1200, "2026-12-21": 300 };
  assert.equal(Activity.weekSeconds(daily, date(2026, 11, 16)), 1800);
});

test("study streak requires at least ten tracked focus minutes per day", () => {
  const daily = {
    "2026-12-12": 600,
    "2026-12-13": 720,
    "2026-12-14": 599,
    "2026-12-15": 600
  };
  assert.equal(Activity.currentStreak(daily, "2026-12-15"), 1);
  assert.equal(Activity.currentStreak(daily, "2026-12-14"), 2);
  assert.equal(Activity.currentStreak({ "2026-12-14": 599 }, "2026-12-14"), 0);
});

test("activity aggregation keeps subject topic coverage separate from grades", () => {
  const metrics = Activity.aggregate([
    { subject: "Biology", topic: "Cell structure", state: "completed", focusSeconds: 1500, dailySeconds: { "2026-12-14": 1500 } },
    { subject: "Biology", topic: "Cell structure", state: "paused", focusSeconds: 300, dailySeconds: { "2026-12-14": 300 } },
    { subject: "Chemistry", topic: "Atomic structure", state: "completed", focusSeconds: 900, dailySeconds: { "2026-12-15": 900 } }
  ], date(2026, 11, 15));
  assert.equal(metrics.achieved, 2);
  assert.equal(metrics.topicsWorked, 2);
  assert.equal(metrics.subjects.length, 2);
  assert.equal(metrics.subjects.find(item => item.subject === "Biology").topics.size, 1);
  assert.equal(metrics.weekSeconds, 2700);
});

test("study report duration formatting stays readable", () => {
  assert.equal(Activity.formatDuration(0), "0 min");
  assert.equal(Activity.formatDuration(3599), "59 min");
  assert.equal(Activity.formatDuration(3660), "1h 1m");
});

test("recent study activity reduces immediate topic repetition", () => {
  const today = "2026-12-15";
  const activity = [{ subject: "Maths", topic: "Sequences", dailySeconds: { "2026-12-14": 1500 } }];
  const ranked = Release.rankTopicsByEvidence([], "Maths", ["Sequences", "Algebraic fractions"], today, activity);
  assert.deepEqual(ranked, ["Algebraic fractions", "Sequences"]);
});

test("weak repeated practice evidence outranks recent study activity", () => {
  const today = "2026-12-15";
  const evidence = [
    { subject: "Maths", topic: "Sequences", outcome: "fundamentals", createdAt: "2026-12-15T08:00:00Z" },
    { subject: "Maths", topic: "Algebraic fractions", outcome: "practice", nextReview: today, score: 2, maxScore: 10, createdAt: "2026-12-15T08:00:00Z" }
  ];
  const activity = [{ subject: "Maths", topic: "Sequences", dailySeconds: { "2026-12-15": 1500 } }];
  const ranked = Release.rankTopicsByEvidence(evidence, "Maths", ["Sequences", "Algebraic fractions"], today, activity);
  assert.equal(ranked[0], "Algebraic fractions");
});

test("topic rotation includes actual study activity when selecting a future session", () => {
  const plan = Release.preparePlanSessions({
    subjects: [{ name: "Maths", examBoard: "Pearson Edexcel", topics: ["Sequences", "Algebraic fractions"] }],
    slots: [{ date: "2026-12-15", start: "16:00", duration: 25 }],
    existingSessions: [], evidence: [],
    activity: [{ subject: "Maths", topic: "Sequences", dailySeconds: { "2026-12-14": 1200 } }],
    mode: "weekly", weeklyRotation: false, now: date(2026, 11, 14, 8)
  });
  assert.equal(plan.sessions[0].topic, "Algebraic fractions");
});

test("timer achievement completes a dated study session and records actual focus time", () => {
  const storage = memoryStorage({
    gcoStudyPlanner_v1: JSON.stringify({ version: 2, subjects: [], sessions: [planned("dated", { date: "2026-12-14" })], otherSetting: "preserve" })
  });
  const result = Release.completeSessionFromActivity("dated", date(2026, 11, 14, 16), storage, 1500);
  const model = JSON.parse(storage.inspect("gcoStudyPlanner_v1"));
  assert.equal(result.ok, true);
  assert.equal(model.sessions[0].status, "completed");
  assert.equal(model.sessions[0].actualFocusSeconds, 1500);
  assert.equal(model.sessions[0].completionSource, "study-session-timer");
  assert.equal(model.otherSetting, "preserve");
});

test("timer achievement records a dated occurrence and preserves the next weekly template", () => {
  const storage = memoryStorage({
    gcoStudyPlanner_v1: JSON.stringify({ version: 2, subjects: [], sessions: [planned("weekly", { date: "", day: "Mon", nextOccurrenceDate: "2026-12-14" })] })
  });
  const result = Release.completeSessionFromActivity("weekly", date(2026, 11, 14, 17), storage, 1500);
  const model = JSON.parse(storage.inspect("gcoStudyPlanner_v1"));
  assert.equal(result.ok, true);
  assert.ok(result.templateId);
  assert.equal(model.sessions.length, 2);
  assert.equal(model.sessions[0].status, "completed");
  assert.equal(model.sessions[0].actualFocusSeconds, 1500);
  assert.equal(model.sessions[1].id, result.templateId);
  assert.equal(model.sessions[1].status, "planned");
  assert.equal(model.sessions[1].nextOccurrenceDate, "2026-12-21");
});

test("timer completion cannot complete an already-missed or completed record", () => {
  const storage = memoryStorage({
    gcoStudyPlanner_v1: JSON.stringify({ version: 2, subjects: [], sessions: [planned("closed", { status: "missed" })] })
  });
  assert.deepEqual(Release.completeSessionFromActivity("closed", date(2026, 11, 14), storage, 1500), { ok: false, reason: "session-not-planned" });
  assert.equal(JSON.parse(storage.inspect("gcoStudyPlanner_v1")).sessions[0].status, "missed");
});


test("topic coverage ignores brief accidental timer taps and counts meaningful focus records", () => {
  const metrics = Activity.aggregate([
    { subject: "Biology", topic: "Cell structure", state: "paused", focusSeconds: 30, dailySeconds: { "2026-12-14": 30 } },
    { subject: "Biology", topic: "Osmosis", state: "paused", focusSeconds: 60, dailySeconds: { "2026-12-14": 60 } }
  ], date(2026, 11, 15));
  assert.equal(metrics.topicsWorked, 1);
  assert.deepEqual([...metrics.subjects[0].topics], ["Osmosis"]);
  assert.equal(metrics.subjects[0].seconds, 90);
});
