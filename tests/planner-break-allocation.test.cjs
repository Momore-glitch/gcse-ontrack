const test = require("node:test");
const assert = require("node:assert/strict");

// Isolate the scheduler from page startup while exposing its test-only API.
let idCounter = 0;
global.window = {
  __GCO_PHASE3_TEST_MODE__: true,
  crypto: { randomUUID: () => `planner-test-${++idCounter}` }
};
global.document = {
  readyState: "loading",
  addEventListener() {},
  getElementById() { return null; },
  querySelectorAll() { return []; }
};

require("../js/study-planner-phase3.js");
const scheduler = global.window.GCOPhase3Test;
assert.ok(scheduler && typeof scheduler.buildSessions === "function",
  "Phase 3 scheduler test surface must be available");

function availability(windows) {
  return {
    Mon: { windows: windows.concat([{ minutes: 0, start: "19:00" }]).slice(0, 2) },
    Tue: { windows: [{ minutes: 0, start: "16:00" }, { minutes: 0, start: "19:00" }] },
    Wed: { windows: [{ minutes: 0, start: "16:00" }, { minutes: 0, start: "19:00" }] },
    Thu: { windows: [{ minutes: 0, start: "16:00" }, { minutes: 0, start: "19:00" }] },
    Fri: { windows: [{ minutes: 0, start: "16:00" }, { minutes: 0, start: "19:00" }] },
    Sat: { windows: [{ minutes: 0, start: "10:00" }, { minutes: 0, start: "14:00" }] },
    Sun: { windows: [{ minutes: 0, start: "10:00" }, { minutes: 0, start: "14:00" }] }
  };
}

const subjects = [
  { id: "maths", name: "Maths", topics: ["Algebraic expressions"], weeklyMinutes: 15, examBoard: "Pearson Edexcel" },
  { id: "biology", name: "Biology", topics: ["Cell biology"], weeklyMinutes: 15, examBoard: "AQA" }
];

function studyBySubject(result) {
  const totals = {};
  for (const session of result.sessions) {
    if (session.kind === "break") continue;
    totals[session.subject] = (totals[session.subject] || 0) + session.durationMinutes;
  }
  return totals;
}

test("breaks do not consume minutes promised to subject targets", () => {
  const result = scheduler.buildSessions(
    subjects, availability([{ minutes: 30, start: "16:00" }]),
    30, 25, 5, []
  );

  assert.equal(result.studyMinutes, 30);
  assert.equal(result.breakTime, 0);
  assert.deepEqual(studyBySubject(result), { Maths: 15, Biology: 15 });
});

test("a break may use genuine spare availability without reducing study targets", () => {
  const result = scheduler.buildSessions(
    subjects, availability([{ minutes: 40, start: "16:00" }]),
    40, 25, 5, []
  );

  assert.equal(result.studyMinutes, 30);
  assert.equal(result.breakTime, 5);
  assert.deepEqual(studyBySubject(result), { Maths: 15, Biology: 15 });
});

test("separate availability windows do not gain artificial break time between them", () => {
  const result = scheduler.buildSessions(
    subjects,
    availability([
      { minutes: 15, start: "16:00" },
      { minutes: 15, start: "19:00" }
    ]),
    30, 25, 5, []
  );

  assert.equal(result.studyMinutes, 30);
  assert.equal(result.breakTime, 0);
  assert.deepEqual(studyBySubject(result), { Maths: 15, Biology: 15 });
});

test("manual sessions are preserved while previous generated sessions are replaced", () => {
  const manual = {
    id: "manual-keep", day: "Mon", startMinutes: 840,
    durationMinutes: 30, kind: "study", subject: "History",
    topic: "Germany", status: "planned", source: "manual"
  };
  const oldGenerated = {
    id: "generated-replace", day: "Mon", startMinutes: 900,
    durationMinutes: 15, kind: "study", subject: "Old",
    topic: "Old topic", status: "planned", source: "generated"
  };

  const result = scheduler.buildSessions(
    subjects, availability([{ minutes: 30, start: "16:00" }]),
    30, 25, 5, [manual, oldGenerated]
  );

  assert.ok(result.sessions.some(session => session.id === "manual-keep"));
  assert.ok(!result.sessions.some(session => session.id === "generated-replace"));
  assert.equal(result.studyMinutes, 30);
});

test("an overlapping manual timetable block rejects generation", () => {
  const overlapping = {
    id: "manual-conflict", day: "Mon", startMinutes: 970,
    durationMinutes: 10, kind: "study", subject: "History",
    topic: "Germany", status: "planned", source: "manual"
  };
  const original = structuredClone(overlapping);

  assert.throws(
    () => scheduler.buildSessions(
      subjects, availability([{ minutes: 30, start: "16:00" }]),
      30, 25, 5, [overlapping]
    ),
    /overlaps an existing/
  );
  assert.deepEqual(overlapping, original);
});
