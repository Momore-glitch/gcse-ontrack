const test = require("node:test");
const assert = require("node:assert/strict");
const calendar = require("../js/calendar-direct-manipulation.js");

const today = "2026-12-04";

test("a dated session can move and resize while retaining its learning details", () => {
  const sessions = [{
    id: "a", date: "2026-12-05", day: "Sat", startMinutes: 600,
    durationMinutes: 25, subject: "Maths", topic: "Linear equations",
    status: "planned", source: "manual"
  }];
  const result = calendar.prepareEdit({
    sessions, sessionId: "a", targetDate: "2026-12-06",
    startMinutes: 660, durationMinutes: 40, todayISO: today, nowMinutes: 900
  });
  assert.equal(result.ok, true);
  assert.equal(result.session.date, "2026-12-06");
  assert.equal(result.session.day, "Sun");
  assert.equal(result.session.startMinutes, 660);
  assert.equal(result.session.durationMinutes, 40);
  assert.equal(result.session.subject, "Maths");
  assert.equal(result.session.topic, "Linear equations");
  assert.equal(sessions[0].date, "2026-12-05", "source data must not be mutated");
});

test("moving a weekly session changes its recurring weekday, not its one-off date", () => {
  const sessions = [{
    id: "weekly", day: "Fri", date: "", startMinutes: 600,
    durationMinutes: 25, status: "planned"
  }];
  const result = calendar.prepareEdit({
    sessions, sessionId: "weekly", targetDate: "2026-12-07",
    startMinutes: 615, durationMinutes: 25, todayISO: today, nowMinutes: 900
  });
  assert.equal(result.ok, true);
  assert.equal(result.session.day, "Mon");
  assert.equal(result.session.date, "");
});

test("a conflicting move or resize is rejected", () => {
  const sessions = [
    { id: "a", date: "2026-12-05", day: "Sat", startMinutes: 600, durationMinutes: 25, status: "planned" },
    { id: "b", date: "2026-12-06", day: "Sun", startMinutes: 610, durationMinutes: 30, status: "planned" }
  ];
  const result = calendar.prepareEdit({
    sessions, sessionId: "a", targetDate: "2026-12-06",
    startMinutes: 620, durationMinutes: 25, todayISO: today, nowMinutes: 900
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "conflict");
  assert.equal(sessions[0].date, "2026-12-05");
});

test("completed sessions are locked", () => {
  const sessions = [{ id: "done", date: "2026-12-05", day: "Sat", startMinutes: 600, durationMinutes: 25, status: "completed" }];
  const result = calendar.prepareEdit({
    sessions, sessionId: "done", targetDate: "2026-12-06",
    startMinutes: 660, durationMinutes: 40, todayISO: today, nowMinutes: 900
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "completed-session");
});

test("dated sessions cannot be moved into the past or scheduled beyond midnight", () => {
  const sessions = [{ id: "a", date: "2026-12-05", day: "Sat", startMinutes: 600, durationMinutes: 25, status: "missed" }];
  const past = calendar.prepareEdit({
    sessions, sessionId: "a", targetDate: "2026-12-03",
    startMinutes: 660, durationMinutes: 25, todayISO: today, nowMinutes: 900
  });
  const invalid = calendar.prepareEdit({
    sessions, sessionId: "a", targetDate: "2026-12-06",
    startMinutes: 1435, durationMinutes: 15, todayISO: today, nowMinutes: 900
  });
  assert.equal(past.reason, "past-date");
  assert.equal(invalid.reason, "invalid-time-or-duration");
});

test("resizing recalculates the same session guidance used by the planner", () => {
  assert.equal(calendar.buildSessionSteps(15).length, 3);
  assert.equal(calendar.buildSessionSteps(25).length, 4);
  assert.equal(calendar.buildSessionSteps(60).length, 4);
  assert.match(calendar.buildSessionSteps(25)[2], /exam-style question/i);
});


test("a weekly block cannot be moved into an overlapping recurring weekday slot", () => {
  const sessions = [
    { id: "a", day: "Fri", date: "", startMinutes: 600, durationMinutes: 25, status: "planned" },
    { id: "b", day: "Mon", date: "", startMinutes: 610, durationMinutes: 30, status: "planned" }
  ];
  const result = calendar.prepareEdit({
    sessions, sessionId: "a", targetDate: "2026-12-07",
    startMinutes: 620, durationMinutes: 25, todayISO: today, nowMinutes: 900
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "conflict");
});

test("a dated session cannot be moved to a time that has already passed today", () => {
  const sessions = [{ id: "a", date: today, day: "Fri", startMinutes: 600, durationMinutes: 25, status: "planned" }];
  const result = calendar.prepareEdit({
    sessions, sessionId: "a", targetDate: today,
    startMinutes: 650, durationMinutes: 25, todayISO: today, nowMinutes: 700
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "past-time");
});
