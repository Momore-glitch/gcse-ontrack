const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "home-action-policy.js"), "utf8");
const window = { __GCO_HOME_ACTION_TEST_MODE__: true };
vm.runInNewContext(source, { window, Date });
const api = window.GCOHomeActionPolicyTest;
const date = (day, hour = 10, minute = 0) => new Date(2026, 11, day, hour, minute);

test("missed work takes priority over future planned sessions", () => {
  const next = api.pickNextAction([
    { id: "missed", date: "2026-12-06", status: "missed", startMinutes: 600, subject: "Maths", topic: "Fractions" },
    { id: "future", date: "2026-12-08", status: "planned", startMinutes: 445, durationMinutes: 20 }
  ], date(7, 19, 2));
  assert.equal(next.session.id, "missed");
  assert.equal(next.status, "missed");
  assert.match(api.sessionDetail(next), /^Missed ·/);
});

test("overdue dated sessions take priority over future planned sessions", () => {
  const next = api.pickNextAction([
    { id: "overdue", date: "2026-12-01", status: "planned", startMinutes: 1020, subject: "Maths", topic: "Sequences" },
    { id: "upcoming", date: "2026-12-08", status: "planned", startMinutes: 445, durationMinutes: 20 }
  ], date(7, 19, 2));
  assert.equal(next.session.id, "overdue");
  assert.equal(next.status, "overdue");
  assert.equal(api.sessionTitle(next.session), "Maths — Sequences");
  assert.match(api.sessionDetail(next), /^Overdue ·/);
});

test("old overdue sessions remain visible rather than expiring after a fixed age", () => {
  const next = api.pickNextAction([
    { id: "old", date: "2026-10-01", status: "planned", startMinutes: 600 },
    { id: "future", date: "2026-12-08", status: "planned", startMinutes: 500 }
  ], date(7, 19, 2));
  assert.equal(next.session.id, "old");
  assert.equal(next.status, "overdue");
});

test("weekly session whose time has passed today rolls to the next week", () => {
  const next = api.pickNextAction([
    { id: "today-passed", day: "Mon", status: "planned", startMinutes: 900, durationMinutes: 25 }
  ], date(7, 19, 2));
  assert.equal(next.session.id, "today-passed");
  assert.equal(next.date.getDate(), 14);
  assert.equal(next.date.getDay(), 1);
  assert.equal(next.status, "planned");
});

test("same-day future weekly session remains today's next action", () => {
  const next = api.pickNextAction([
    { id: "later-today", day: "Mon", status: "planned", startMinutes: 1200 }
  ], date(7, 19, 2));
  assert.equal(next.date.getDate(), 7);
  assert.equal(next.startMinutes, 1200);
});

test("completed sessions, breaks and future-dated missed flags are not outstanding", () => {
  const next = api.pickNextAction([
    { id: "completed", date: "2026-12-06", status: "completed", startMinutes: 600 },
    { id: "break", date: "2026-12-08", kind: "break", status: "planned", startMinutes: 600 },
    { id: "future-missed", date: "2026-12-09", status: "missed", startMinutes: 600 }
  ], date(7, 19, 2));
  assert.equal(next, null);
});

test("date-less missed sessions use their status-change date", () => {
  const next = api.pickNextAction([
    { id: "missed", day: "Thu", status: "missed", statusChangedAt: "2026-12-03T18:00:00Z", startMinutes: 600 },
    { id: "future", day: "Tue", status: "planned", startMinutes: 600 }
  ], date(4, 10, 0));
  assert.equal(next.session.id, "missed");
  assert.equal(next.status, "missed");
});

test("the planned-only helper still returns the nearest upcoming plan", () => {
  const next = api.pickNextPlannedSession([
    { id: "later", date: "2026-12-09", status: "planned", startMinutes: 600 },
    { id: "weekly", day: "Tue", status: "planned", startMinutes: 500 },
    { id: "earlier", date: "2026-12-08", status: "planned", startMinutes: 400 }
  ], date(7, 19, 2));
  assert.equal(next.session.id, "earlier");
});
