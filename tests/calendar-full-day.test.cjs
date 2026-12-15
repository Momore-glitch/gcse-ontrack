const test = require("node:test");
const assert = require("node:assert/strict");
const calendar = require("../js/ontrack-calendar.js");
const direct = require("../js/calendar-direct-manipulation.js");

test("the calendar exposes the complete 00:00–24:00 day", () => {
  assert.equal(calendar.startHour, 0);
  assert.equal(calendar.endHour, 24);
  assert.equal(direct.startHour, 0);
});

test("a 03:00 session is included in the correct calendar date", () => {
  const date = new Date(2026, 11, 15);
  const sessions = [
    { id: "early", date: "2026-12-15", day: "Tue", startMinutes: 180, durationMinutes: 30, status: "planned" },
    { id: "late", date: "2026-12-16", day: "Wed", startMinutes: 180, durationMinutes: 30, status: "planned" }
  ];
  assert.deepEqual(calendar.sessionsForDate(sessions, date).map(item => item.id), ["early"]);
});

test("direct calendar editing permits early times and preserves a weekly template", () => {
  const result = direct.prepareEdit({
    sessions: [{ id: "weekly", day: "Tue", date: "", startMinutes: 480, durationMinutes: 25, status: "planned", customField: "preserve" }],
    sessionId: "weekly", targetDate: "2026-12-15", startMinutes: 180, durationMinutes: 20,
    todayISO: "2026-12-14", nowMinutes: 600
  });
  assert.equal(result.ok, true);
  assert.equal(result.session.startMinutes, 180);
  assert.equal(result.session.date, "");
  assert.equal(result.session.day, "Tue");
  assert.equal(result.session.customField, "preserve");
});

test("direct manipulation guidance uses positive minute allocations for 5–240 minute blocks", () => {
  for (let duration = 5; duration <= 240; duration += 5) {
    const steps = direct.buildSessionSteps(duration);
    const allocated = steps.map(step => Number(step.match(/^(\d+) min/)?.[1] || 0));
    assert.ok(allocated.every(value => value > 0), `all steps should be positive for ${duration} minutes`);
    assert.equal(allocated.reduce((sum, value) => sum + value, 0), duration);
  }
});


test("rescheduling a missed dated session preserves its original record and adds a new planned item", () => {
  const original = { id: "missed-original", date: "2026-12-15", day: "Tue", startMinutes: 480, durationMinutes: 25, status: "missed", subject: "Maths", topic: "Algebra", statusChangedAt: "2026-12-15T10:00:00Z" };
  const result = direct.prepareEdit({
    sessions: [original], sessionId: "missed-original", targetDate: "2026-12-16", startMinutes: 540,
    durationMinutes: 30, todayISO: "2026-12-14", nowMinutes: 600,
    idFactory: prefix => `${prefix}-new`
  });
  assert.equal(result.ok, true);
  assert.equal(result.preservedHistory, true);
  assert.equal(result.sessions.length, 2);
  assert.equal(result.sessions[0].id, "missed-original");
  assert.equal(result.sessions[0].status, "missed");
  assert.equal(result.sessions[0].date, "2026-12-15");
  assert.equal(result.session.id, "rescheduled-new");
  assert.equal(result.session.rescheduledFromId, "missed-original");
  assert.deepEqual(result.session.rescheduledFromIds, ["missed-original"]);
  assert.equal(result.session.status, "planned");
  assert.equal(result.session.date, "2026-12-16");
});

test("a missed record cannot be rescheduled into its own historical time slot", () => {
  const original = { id: "missed", date: "2026-12-15", day: "Tue", startMinutes: 480, durationMinutes: 25, status: "missed" };
  const result = direct.prepareEdit({ sessions: [original], sessionId: "missed", targetDate: "2026-12-15", startMinutes: 490, durationMinutes: 20, todayISO: "2026-12-14", nowMinutes: 600 });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "overlaps-missed-history");
});

test("editing a weekly template advances its next occurrence to the chosen calendar date", () => {
  const result = direct.prepareEdit({
    sessions: [{ id: "weekly", day: "Tue", date: "", nextOccurrenceDate: "2026-12-15", startMinutes: 480, durationMinutes: 25, status: "planned" }],
    sessionId: "weekly", targetDate: "2026-12-22", startMinutes: 600, durationMinutes: 35,
    todayISO: "2026-12-14", nowMinutes: 600
  });
  assert.equal(result.ok, true);
  assert.equal(result.session.date, "");
  assert.equal(result.session.day, "Tue");
  assert.equal(result.session.nextOccurrenceDate, "2026-12-22");
});

test("weekly calendar edits reject a past date or a time that has already passed today", () => {
  const sessions = [{ id: "weekly", day: "Mon", date: "", startMinutes: 900, durationMinutes: 25, status: "planned" }];
  const pastDate = direct.prepareEdit({ sessions, sessionId: "weekly", targetDate: "2026-12-13", startMinutes: 960, durationMinutes: 25, todayISO: "2026-12-14", nowMinutes: 600 });
  assert.equal(pastDate.ok, false);
  assert.equal(pastDate.reason, "past-date");
  const pastTime = direct.prepareEdit({ sessions, sessionId: "weekly", targetDate: "2026-12-14", startMinutes: 540, durationMinutes: 25, todayISO: "2026-12-14", nowMinutes: 600 });
  assert.equal(pastTime.ok, false);
  assert.equal(pastTime.reason, "past-time");
});

test("completed sessions cannot be moved or resized through direct manipulation", () => {
  const result = direct.prepareEdit({
    sessions: [{ id: "done", date: "2026-12-15", day: "Tue", startMinutes: 480, durationMinutes: 25, status: "completed" }],
    sessionId: "done", targetDate: "2026-12-16", startMinutes: 540, durationMinutes: 30,
    todayISO: "2026-12-14", nowMinutes: 600
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "completed-session");
});

test("moving a weekly template rejects conflicts with future dated sessions on that recurring weekday", () => {
  const sessions = [
    { id: "weekly", day: "Fri", date: "", startMinutes: 600, durationMinutes: 25, status: "planned" },
    { id: "future-one-off", day: "Mon", date: "2026-12-14", startMinutes: 610, durationMinutes: 30, status: "planned" }
  ];
  const result = direct.prepareEdit({
    sessions, sessionId: "weekly", targetDate: "2026-12-07",
    startMinutes: 620, durationMinutes: 25, todayISO: "2026-12-04", nowMinutes: 900
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "conflict");
  assert.equal(sessions[0].day, "Fri");
});


test("a recurring template is hidden from dates before its next scheduled occurrence", () => {
  const weekly = { id: "weekly", day: "Tue", date: "", nextOccurrenceDate: "2026-12-22", startMinutes: 600, durationMinutes: 25, status: "planned" };
  assert.deepEqual(calendar.sessionsForDate([weekly], new Date(2026, 11, 15)), []);
  assert.deepEqual(calendar.sessionsForDate([weekly], new Date(2026, 11, 22)).map(item => item.id), ["weekly"]);
});

test("a recurring template does not block a one-off slot before its next occurrence", () => {
  const weekly = { id: "weekly", day: "Tue", date: "", nextOccurrenceDate: "2026-12-22", startMinutes: 600, durationMinutes: 25, status: "planned" };
  assert.equal(calendar.findConflict([weekly], new Date(2026, 11, 15), 600, 25), null);
  assert.equal(calendar.findConflict([weekly], new Date(2026, 11, 22), 600, 25).id, "weekly");
  assert.equal(direct.findConflict([weekly], "2026-12-15", "Tue", 600, 25, ""), null);
  assert.equal(direct.findConflict([weekly], "2026-12-22", "Tue", 600, 25, "").id, "weekly");
});

test("moving a weekly template ignores dated conflicts before its new first occurrence", () => {
  const sessions = [
    { id: "weekly", day: "Fri", date: "", nextOccurrenceDate: "2026-12-22", startMinutes: 600, durationMinutes: 25, status: "planned" },
    { id: "earlier-one-off", day: "Mon", date: "2026-12-14", startMinutes: 610, durationMinutes: 30, status: "planned" }
  ];
  const result = direct.prepareEdit({
    sessions, sessionId: "weekly", targetDate: "2026-12-21", startMinutes: 620, durationMinutes: 25,
    todayISO: "2026-12-14", nowMinutes: 600
  });
  assert.equal(result.ok, true);
  assert.equal(result.session.nextOccurrenceDate, "2026-12-21");
  const conflict = direct.prepareEdit({
    sessions: [sessions[0], { id: "later-one-off", day: "Mon", date: "2026-12-28", startMinutes: 610, durationMinutes: 30, status: "planned" }],
    sessionId: "weekly", targetDate: "2026-12-21", startMinutes: 620, durationMinutes: 25,
    todayISO: "2026-12-14", nowMinutes: 600
  });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.reason, "conflict");
});
