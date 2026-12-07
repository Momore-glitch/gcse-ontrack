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

test("future planned session takes priority over a recent overdue session", () => {
  const next = api.pickNextPlannedSession([
    { id: "late", date: "2026-12-01", status: "planned", startMinutes: 1020, subject: "Maths", topic: "Sequences" },
    { id: "upcoming", date: "2026-12-08", status: "planned", startMinutes: 445, durationMinutes: 20, subject: "Chemistry", topic: "Atomic structure" }
  ], date(7, 19, 2));
  assert.equal(next.session.id, "upcoming");
  assert.equal(api.sessionTitle(next.session), "Chemistry — Atomic structure");
  assert.equal(api.sessionDetail(next), "Tue 8 Dec · 07:25 · 20 minutes");
});

test("weekly session whose time has passed today rolls to the next week", () => {
  const next = api.pickNextPlannedSession([
    { id: "today-passed", day: "Mon", status: "planned", startMinutes: 900, durationMinutes: 25 }
  ], date(7, 19, 2));
  assert.equal(next.session.id, "today-passed");
  assert.equal(next.date.getDate(), 14);
  assert.equal(next.date.getDay(), 1);
});

test("same-day future weekly session remains today's next action", () => {
  const next = api.pickNextPlannedSession([
    { id: "later-today", day: "Mon", status: "planned", startMinutes: 1200 }
  ], date(7, 19, 2));
  assert.equal(next.date.getDate(), 7);
  assert.equal(next.startMinutes, 1200);
});

test("past dated sessions, missed sessions and breaks cannot become the next planned action", () => {
  const next = api.pickNextPlannedSession([
    { id: "past", date: "2026-12-01", status: "planned", startMinutes: 600 },
    { id: "missed", date: "2026-12-06", status: "missed", startMinutes: 600 },
    { id: "break", date: "2026-12-08", status: "planned", kind: "break", startMinutes: 600 }
  ], date(7, 19, 2));
  assert.equal(next, null);
});

test("the soonest planned session is selected across dated and weekly sessions", () => {
  const next = api.pickNextPlannedSession([
    { id: "later", date: "2026-12-09", status: "planned", startMinutes: 600 },
    { id: "weekly", day: "Tue", status: "planned", startMinutes: 500 },
    { id: "earlier", date: "2026-12-08", status: "planned", startMinutes: 400 }
  ], date(7, 19, 2));
  assert.equal(next.session.id, "earlier");
});
