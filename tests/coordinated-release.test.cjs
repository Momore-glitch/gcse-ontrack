const test = require("node:test");
const assert = require("node:assert/strict");
const api = require("../js/ontrack-coordinated-release.js");
const coursePlanner = require("../js/auto-course-planner.js");

const fixed = new Date(2026, 11, 14, 16, 0, 0);
const session = (id, values = {}) => ({
  id, day: "Mon", date: "", startMinutes: 1020, durationMinutes: 25,
  kind: "study", subject: "Maths", topic: "Algebra", status: "planned", source: "manual", ...values
});

test("legacy saved planner models without a subjects array remain readable without data loss", () => {
  const raw = JSON.stringify({ version: 2, sessions: [session("legacy")], customTopLevel: "preserve" });
  const result = api.readModel({ getItem: key => key === "gcoStudyPlanner_v1" ? raw : null });
  assert.equal(result.sessions[0].id, "legacy");
  assert.deepEqual(result.subjects, []);
  assert.equal(result.customTopLevel, "preserve");
  assert.equal(api.readModel({ getItem: () => JSON.stringify({ sessions: [], subjects: "not-an-array" }) }), null);
});

test("weekly learning ignores a stale exam date while exam preparation requires a future date", () => {
  assert.equal(api.examDateForPurpose("weekly", "2026-01-01", "2026-12-14"), "");
  assert.equal(api.examDateForPurpose("weekly", "not-a-date", "2026-12-14"), "");
  assert.equal(api.examDateForPurpose("exam", "2027-01-20", "2026-12-14"), "2027-01-20");
  assert.throws(() => api.examDateForPurpose("exam", "", "2026-12-14"), /valid exam date/);
  assert.throws(() => api.examDateForPurpose("exam", "2026-12-14", "2026-12-14"), /after today/);
});

test("subject tab implementation supports arrow and Home/End keyboard navigation", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(path.join(__dirname, "..", "js/ontrack-coordinated-release.js"), "utf8");
  assert.match(source, /event\.key === "ArrowRight"/);
  assert.match(source, /event\.key === "ArrowLeft"/);
  assert.match(source, /event\.key === "Home"/);
  assert.match(source, /event\.key === "End"/);
  assert.match(source, /next\.focus\(\); next\.click\(\)/);
});

test("subject tabs generate independently with their own dates and study purpose", () => {
  const plan = api.prepareSubjectPlans({
    now: fixed,
    existingSessions: [],
    subjectPlans: [
      { subject: { name: "Biology", examBoard: "AQA", topics: ["Cell structure", "Osmosis"] }, purpose: "weekly", slots: [{ date: "2026-12-15", start: "17:00", duration: 25 }] },
      { subject: { name: "Chemistry", examBoard: "AQA", examDate: "2027-01-20", topics: ["Atomic structure", "Ionic bonding"] }, purpose: "exam", slots: [{ date: "2026-12-16", start: "18:00", duration: 30 }] }
    ],
    idFactory: (subject, index) => `${subject}-${index}`
  });
  assert.deepEqual(plan.sessions.map(item => item.subject), ["Biology", "Chemistry"]);
  assert.deepEqual(plan.sessions.map(item => item.date), ["2026-12-15", "2026-12-16"]);
  assert.equal(plan.sessions[0].sessionType, "retrieval");
  assert.equal(plan.sessions[1].sessionType, "exam-practice");
  assert.equal(plan.sessions[1].examDate, "2027-01-20");
  assert.deepEqual(plan.subjects.map(item => item.name), ["Biology", "Chemistry"]);
});



test("AQA History historic-environment site menu includes the officially announced 2029 sites", () => {
  assert.deepEqual(api.historySites["2029"], {
    BA: "Castle Acre Priory",
    BB: "London around the time of Edward I",
    BC: "Burghley's Almshouses",
    BD: "Drury Lane Theatre"
  });
  assert.equal(api.historyEnvironmentTopics("2029", "Castle Acre Priory").length, 8);
  assert.equal(api.historyEnvironmentTopics("2029", "An unannounced site").length, 0);
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(path.join(__dirname, "..", "js/ontrack-coordinated-release.js"), "utf8");
  assert.match(source, /\[\["2027","2027 exams"\],\["2028","2028 exams"\],\["2029","2029 exams"\]\]/);
});

test("subject-tab planning checks conflicts across different subjects before creating a combined preview", () => {
  let caught;
  try {
    api.prepareSubjectPlans({
      now: fixed,
      existingSessions: [],
      subjectPlans: [
        { subject: { name: "Biology", topics: ["Cell structure"] }, purpose: "weekly", slots: [{ date: "2026-12-15", start: "17:00", duration: 25 }] },
        { subject: { name: "Chemistry", topics: ["Ionic bonding"] }, purpose: "weekly", slots: [{ date: "2026-12-15", start: "17:00", duration: 25 }] }
      ],
      idFactory: (subject, index) => `${subject}-${index}`
    });
  } catch (error) { caught = error; }
  assert.ok(caught);
  assert.equal(caught.subject, "Chemistry");
  assert.match(caught.message, /Time conflict/);
});

test("subject-tab planning keeps each course exam deadline isolated to that course", () => {
  const plan = api.prepareSubjectPlans({
    now: fixed,
    existingSessions: [],
    subjectPlans: [
      { subject: { name: "Biology", topics: ["Cell structure"] }, purpose: "weekly", slots: [{ date: "2026-12-15", start: "17:00", duration: 25 }] },
      { subject: { name: "Chemistry", examDate: "2026-12-20", topics: ["Ionic bonding"] }, purpose: "exam", slots: [{ date: "2026-12-19", start: "18:00", duration: 25 }] }
    ],
    idFactory: (subject, index) => `${subject}-${index}`
  });
  assert.equal(plan.sessions[0].subject, "Biology");
  assert.equal(plan.sessions[0].examDate, "");
  assert.equal(plan.sessions[1].subject, "Chemistry");
  assert.equal(plan.sessions[1].examDate, "2026-12-20");
});

test("Home keeps missed work in front until 30 minutes before the next session", () => {
  const missed = session("missed", { date: "2026-12-10", day: "Thu", status: "missed", startMinutes: 900 });
  const upcoming31 = session("next31", { date: "2026-12-14", startMinutes: 991 });
  const upcoming30 = session("next30", { date: "2026-12-14", startMinutes: 990 });
  assert.equal(api.chooseHomeAction([missed, upcoming31], fixed).session.id, "missed");
  assert.equal(api.chooseHomeAction([missed, upcoming30], fixed).session.id, "next30");
});

test("Home selects the next occurrence of a recurring weekly template", () => {
  const weekly = session("weekly", { day: "Tue", startMinutes: 600 });
  const result = api.chooseHomeAction([weekly], fixed);
  assert.equal(result.session.id, "weekly");
  assert.equal(result.date.getDay(), 2);
  assert.equal(result.date.getDate(), 15);
});

test("an unhandled recurring weekly occurrence becomes overdue after its saved date and time", () => {
  const now = new Date(2026, 11, 15, 10, 0, 0);
  const weekly = session("weekly-overdue", { day: "Mon", startMinutes: 900, nextOccurrenceDate: "2026-12-14" });
  const lists = api.getHomeCandidates([weekly], now);
  assert.equal(lists.outstanding.length, 1);
  assert.equal(lists.outstanding[0].status, "overdue");
  assert.equal(lists.outstanding[0].date.getDate(), 14);
});

test("a completed weekly occurrence advances its template to the next week", () => {
  const now = new Date(2026, 11, 14, 16, 0, 0);
  const model = { version: 2, subjects: [], sessions: [session("weekly", { day: "Mon", startMinutes: 900, nextOccurrenceDate: "2026-12-14" })] };
  const result = api.splitWeeklySession(model, "weekly", "completed", now, prefix => `${prefix}-next`);
  assert.equal(result.ok, true);
  assert.equal(result.occurrence.date, "2026-12-14");
  assert.equal(result.template.nextOccurrenceDate, "2026-12-21");
  const next = api.chooseHomeAction(model.sessions, now);
  assert.equal(next.session.id, result.template.id);
  assert.equal(next.date.getDate(), 21);
  assert.equal(next.mode, "upcoming");
});

test("a missed weekly occurrence advances its template instead of remaining overdue forever", () => {
  const now = new Date(2026, 11, 15, 10, 0, 0);
  const model = { version: 2, subjects: [], sessions: [session("weekly", { day: "Mon", startMinutes: 900, nextOccurrenceDate: "2026-12-14" })] };
  const result = api.splitWeeklySession(model, "weekly", "missed", now, prefix => `${prefix}-next`);
  assert.equal(result.ok, true);
  assert.equal(result.occurrence.date, "2026-12-14");
  assert.equal(result.template.nextOccurrenceDate, "2026-12-21");
  const candidates = api.getHomeCandidates(model.sessions, now);
  assert.equal(candidates.outstanding.length, 1);
  assert.equal(candidates.outstanding[0].session.id, "weekly");
  assert.equal(candidates.upcoming.length, 1);
  assert.equal(candidates.upcoming[0].session.id, result.template.id);
  assert.equal(candidates.upcoming[0].date.getDate(), 21);
  assert.equal(api.chooseHomeAction(model.sessions, now).mode, "attention");
});

test("legacy date-less planned weekly templates receive a safe next occurrence without fabricating past misses", () => {
  const now = new Date(2026, 11, 15, 10, 0, 0);
  const weekly = session("legacy-weekly", { day: "Mon", startMinutes: 900, createdAt: "2026-09-01T12:00:00.000Z" });
  const model = { version: 2, subjects: [], sessions: [weekly] };
  const migrated = api.migrateLegacyWeeklyHistory(model, now, () => "unused");
  assert.equal(migrated.changed, true);
  assert.equal(migrated.migrated, 0);
  assert.equal(weekly.id, "legacy-weekly");
  assert.equal(weekly.nextOccurrenceDate, "2026-12-21");
  assert.equal(api.chooseHomeAction(model.sessions, now).mode, "upcoming");
});

test("date-based conflicts are exact-date while weekly templates recur by weekday", () => {
  const slot = { date: "2026-12-15", day: "Tue", startMinutes: 600, durationMinutes: 25 };
  const yesterday = session("yesterday", { date: "2026-12-08", day: "Tue", startMinutes: 600 });
  const weekly = session("weekly", { date: "", day: "Tue", startMinutes: 600 });
  const sameDate = session("same", { date: "2026-12-15", day: "Tue", startMinutes: 600 });
  assert.equal(api.findConflict([yesterday], slot), null);
  assert.equal(api.findConflict([weekly], slot).id, "weekly");
  assert.equal(api.findConflict([sameDate], slot).id, "same");
});

test("selected slots reject overlap on the same date and accept adjacent slots", () => {
  assert.throws(() => api.validateSlots([
    { date: "2026-12-15", start: "16:00", duration: 30 },
    { date: "2026-12-15", start: "16:25", duration: 25 }
  ], fixed), /overlap/);
  const adjacent = api.validateSlots([
    { date: "2026-12-15", start: "16:00", duration: 25 },
    { date: "2026-12-15", start: "16:25", duration: 25 }
  ], fixed);
  assert.equal(adjacent.length, 2);
});

test("generated preview sessions use exact date, time and duration and do not mutate existing records", () => {
  const existing = [session("historic", { date: "2026-12-07", status: "completed", completedAt: "2026-12-07T17:00:00Z" })];
  const before = structuredClone(existing);
  const result = api.preparePlanSessions({
    now: fixed,
    subjects: [{ name: "Maths", examBoard: "Pearson Edexcel", topics: ["Algebra", "Fractions"] }],
    slots: [{ date: "2026-12-15", start: "17:00", duration: 25 }],
    existingSessions: existing,
    idFactory: index => `new-${index}`
  });
  assert.equal(result.sessions.length, 1);
  assert.equal(result.sessions[0].date, "2026-12-15");
  assert.equal(result.sessions[0].startMinutes, 1020);
  assert.equal(result.sessions[0].durationMinutes, 25);
  assert.equal(result.sessions[0].id, "new-0");
  assert.deepEqual(existing, before);
});

test("exam-preparation generation requires each subject date and keeps sessions before the exam", () => {
  assert.throws(() => api.preparePlanSessions({
    now: fixed, mode: "exam", subjects: [{ name: "Maths", topics: ["Algebra"] }],
    slots: [{ date: "2026-12-15", start: "17:00", duration: 25 }], existingSessions: []
  }), /exam date/);
  const result = api.preparePlanSessions({
    now: fixed, mode: "exam", subjects: [{ name: "Maths", examDate: "2026-12-20", topics: ["Algebra"] }],
    slots: [{ date: "2026-12-15", start: "17:00", duration: 25 }], existingSessions: [], idFactory: () => "exam-session"
  });
  assert.equal(result.sessions[0].examDate, "2026-12-20");
  assert.equal(result.sessions[0].sessionType, "exam-practice");
});

test("exam preparation rejects any slot on or after its subject exam date", () => {
  assert.throws(() => api.preparePlanSessions({
    now: fixed, mode: "exam", subjects: [{ name: "History", examDate: "2026-12-15", topics: ["Elizabethan England"] }],
    slots: [{ date: "2026-12-15", start: "09:00", duration: 25 }], existingSessions: []
  }), /on or after the saved exam date/);
});

test("flexible exam planning checks the deadline of the assigned course rather than every selected course", () => {
  const result = api.preparePlanSessions({
    now: fixed, mode: "exam", subjects: [
      { name: "Biology", examDate: "2026-12-16", topics: ["Cells"] },
      { name: "Physics", examDate: "2026-12-22", topics: ["Energy"] }
    ],
    slots: [{ date: "2026-12-18", start: "17:00", duration: 25 }],
    existingSessions: [], idFactory: () => "physics-slot"
  });
  assert.equal(result.sessions[0].subject, "Physics");
});

test("weekly completion splits a dated occurrence from a fresh recurring template", () => {
  const model = { version: 2, subjects: [], sessions: [session("weekly-template", { day: "Mon", startMinutes: 900, source: "generated" })] };
  const originalId = model.sessions[0].id;
  const result = api.splitWeeklySession(model, originalId, "completed", fixed, prefix => `${prefix}-next`);
  assert.equal(result.ok, true);
  assert.equal(result.occurrence.id, originalId);
  assert.equal(result.occurrence.date, "2026-12-14");
  assert.equal(result.occurrence.status, "completed");
  assert.equal(result.template.id, "recurring-next");
  assert.equal(result.template.date, "");
  assert.equal(result.template.status, "planned");
  assert.equal(model.sessions.length, 2);
});

test("weekly missed action cannot mark an upcoming occurrence before it starts", () => {
  const future = new Date(2026, 11, 14, 14, 0, 0);
  const model = { version: 2, subjects: [], sessions: [session("weekly", { day: "Mon", startMinutes: 900 })] };
  const result = api.splitWeeklySession(model, "weekly", "missed", future, prefix => `${prefix}-next`);
  assert.equal(result.ok, false);
  assert.match(result.reason, /has not started yet/);
  assert.equal(model.sessions.length, 1);
});

test("generated-session cleanup preserves malformed explicit dates", () => {
  assert.equal(api.isFuturePlannedOccurrence(session("bad-date", { source: "generated", date: "not-a-date" }), fixed), false);
  const removed = api.removableGeneratedSessions([
    session("undated-template", { source: "generated", date: "" }),
    session("bad-date", { source: "generated", date: "not-a-date" })
  ], fixed).map(item => item.id);
  assert.deepEqual(removed, ["undated-template"]);
});

test("generated-session cleanup only removes future planned generated records", () => {
  const records = [
    session("future-planned", { source: "generated", status: "planned" }),
    session("completed", { source: "generated", status: "completed" }),
    session("missed", { source: "generated", status: "missed" }),
    session("past-planned", { source: "generated", date: "2026-12-01", status: "planned" }),
    session("manual", { source: "manual", status: "planned" })
  ];
  assert.deepEqual(api.removableGeneratedSessions(records, "2026-12-14").map(item => item.id), ["future-planned"]);
});

test("Planner refresh only replaces future generated sessions for the selected subjects", () => {
  const records = [
    session("chemistry-old", { subject: "Chemistry", topic: "Ionic bonding", source: "generated", date: "2026-12-15" }),
    session("maths-old", { subject: "Maths", source: "generated", date: "2026-12-15" }),
    session("biology-old", { subject: "Biology", source: "generated", date: "2026-12-16" }),
    session("chemistry-linked", { subject: "Chemistry", source: "generated", date: "2026-12-17" }),
    session("chemistry-manual", { subject: "Chemistry", source: "manual", date: "2026-12-18" }),
    session("chemistry-done", { subject: "Chemistry", source: "generated", status: "completed", date: "2026-12-19" })
  ];
  const protectedIds = new Set(["chemistry-linked"]);
  assert.deepEqual(
    api.removableGeneratedSessions(records, fixed, protectedIds, [" chemistry ", "CHEMISTRY"]).map(item => item.id),
    ["chemistry-old"]
  );
  assert.equal(api.countProtectedGeneratedSessions(records, fixed, protectedIds, ["Chemistry"]), 1);
  assert.deepEqual(api.removableGeneratedSessions(records, fixed, protectedIds, []), []);
  // Existing callers without a subject scope retain the original all-subject behaviour.
  assert.deepEqual(
    api.removableGeneratedSessions(records, fixed, protectedIds).map(item => item.id),
    ["chemistry-old", "maths-old", "biology-old"]
  );
});

test("repeated scored practice informs review priority without rewriting the student's outcome", () => {
  const records = [
    { subject: "Maths", topic: "Algebra", outcome: "practice", score: 3, maxScore: 10, nextReview: "2026-12-16", createdAt: "2026-12-13T12:00:00Z" },
    { subject: "Maths", topic: "Algebra", outcome: "confident", score: 4, maxScore: 10, nextReview: "2026-12-10", createdAt: "2026-12-12T12:00:00Z" }
  ];
  const stats = api.scoreEvidence(records, "Maths", "Algebra", "2026-12-14");
  assert.equal(stats.average, 35);
  assert.equal(stats.scoredCount, 2);
  assert.equal(stats.outcome, "practice");
  assert.equal(stats.priority, "High review priority");
});

test("short session guidance always allocates positive minutes and totals the chosen duration", () => {
  for (const duration of [5, 10, 15, 20, 25, 30]) {
    const steps = api.sessionSteps(duration, "Algebra");
    const minutes = steps.map(value => Number(value.match(/^(\d+)/)?.[1] || 0));
    assert.ok(minutes.every(value => value > 0), `all parts should be positive for ${duration} minutes`);
    assert.equal(minutes.reduce((sum, value) => sum + value, 0), duration);
  }
});

test("study guidance changes to match fundamentals, guided application and exam-practice evidence", () => {
  const foundations = api.sessionSteps(30, "Ionic bonding", "fundamentals").join(" ");
  const guided = api.sessionSteps(30, "Ionic bonding", "guided-application").join(" ");
  const exam = api.sessionSteps(30, "Ionic bonding", "exam-practice").join(" ");
  assert.match(foundations, /prerequisite knowledge|prerequisite definition/i);
  assert.match(foundations, /scaffolded questions/i);
  assert.match(guided, /worked example/i);
  assert.match(guided, /independent exam-style questions/i);
  assert.match(exam, /command word and marks/i);
  assert.match(exam, /timed exam-style question/i);
  assert.notEqual(foundations, guided);
  assert.notEqual(guided, exam);
});

test("AQA science whole-course checkpoints are compacted before entering the 120-character session model", () => {
  const routes = [
    ["Biology", { tiers: { Biology: "Higher" } }],
    ["Chemistry", { tiers: { Chemistry: "Higher" } }],
    ["Physics", { tiers: { Physics: "Higher" } }],
    ["Combined Science", { combinedScienceVariant: "8464", tiers: { "Combined Science": "Higher" } }]
  ];
  for (const [name, prefs] of routes) {
    const course = coursePlanner.courses[name];
    const raw = coursePlanner.buildTopicList(name, prefs).concat(api.requiredPracticalsFor(name, "AQA", prefs));
    const compacted = api.compactCourseTopicEntries(raw);
    assert.ok(compacted.length > 0, `${name} should retain mapped course checkpoints`);
    assert.ok(compacted.every(item => item.label.length >= 2 && item.label.length <= 120), `${name} labels must fit session limits`);
    assert.equal(compacted.length, new Set(compacted.map(item => item.label.toLowerCase())).size, `${name} labels must be unique`);
    const result = api.prepareSubjectPlans({
      now: fixed,
      existingSessions: [],
      subjectPlans: [{
        subject: { name, examBoard: "AQA", topics: compacted.map(item => item.label) },
        purpose: "weekly",
        slots: [{ date: "2026-12-15", start: "18:00", duration: 25 }]
      }],
      idFactory: (subject, index) => `${subject}-${index}`
    });
    assert.equal(result.sessions.length, 1, `${name} whole-course mode should generate without a length error`);
    assert.ok(compacted.some(item => item.detail.length > item.label.length), `${name} should retain full checkpoint detail separately`);
  }
});

test("the exam date error names the specific course deadline", () => {
  assert.throws(() => api.preparePlanSessions({
    now: fixed, mode: "exam", subjects: [{ name: "History", examDate: "2026-12-15", topics: ["Elizabethan England"] }],
    slots: [{ date: "2026-12-15", start: "09:00", duration: 25 }], existingSessions: []
  }), /on or after the saved exam date/);
});

test("weekly rotation follows the saved subject order and leaves Sunday as rest", () => {
  const subjects = [
    { name: "Maths", topics: ["Algebra"] },
    { name: "Biology", topics: ["Cells"] },
    { name: "Chemistry", topics: ["Atoms"] },
    { name: "Physics", topics: ["Energy"] },
    { name: "English Language", topics: ["Paper 1"] },
    { name: "English Literature", topics: ["Macbeth"] },
    { name: "History", topics: ["Elizabethan England"] },
    { name: "Business", topics: ["Cash flow"] },
    { name: "IT / Digital IT", topics: ["User interface"] }
  ];
  const cursors = {};
  const days = ["Mon", "Tue", "Tue", "Tue", "Tue", "Wed", "Wed", "Thu", "Fri", "Sat"];
  const allocated = days.map(day => api.weeklySubjectForSlot(day, subjects, cursors).name);
  assert.deepEqual(allocated, ["Maths", "Biology", "Chemistry", "Physics", "Biology", "English Language", "English Literature", "History", "Business", "IT / Digital IT"]);
  assert.throws(() => api.weeklySubjectForSlot("Sun", subjects, cursors), /Sunday is your rest day/);
});

test("weekly rotation rejects a study slot whose day has no matching selected subject", () => {
  assert.throws(() => api.weeklySubjectForSlot("Thu", [{ name: "Maths", topics: ["Algebra"] }], {}), /Thursday is reserved for History/);
});

test("date-based sessions generated with weekly rotation stay on the correct weekday course", () => {
  const result = api.preparePlanSessions({
    now: fixed, weeklyRotation: true,
    subjects: [
      { name: "Maths", topics: ["Algebra"] },
      { name: "Biology", topics: ["Cells"] },
      { name: "Chemistry", topics: ["Atoms"] },
      { name: "Physics", topics: ["Energy"] }
    ],
    slots: [
      { date: "2026-12-15", start: "16:00", duration: 25 },
      { date: "2026-12-15", start: "17:00", duration: 25 },
      { date: "2026-12-15", start: "18:00", duration: 25 }
    ],
    existingSessions: [], idFactory: index => `rotation-${index}`
  });
  assert.deepEqual(result.sessions.map(item => item.subject), ["Biology", "Chemistry", "Physics"]);
});

test("exam preparation rejects a slot when the assigned rotated subject exam is already past", () => {
  assert.throws(() => api.preparePlanSessions({
    now: fixed, mode: "exam", weeklyRotation: true,
    subjects: [
      { name: "Biology", examDate: "2026-12-15", topics: ["Cells"] }
    ],
    slots: [{ date: "2026-12-15", start: "16:00", duration: 25 }], existingSessions: []
  }), /Biology: 2026-12-15 is on or after the saved exam date/);
});

test("legacy weekly completions and misses migrate to dated history plus active templates", () => {
  const model = { version: 2, subjects: [], sessions: [
    session("done-template", { day: "Mon", status: "completed", completedAt: "2026-12-14T18:00:00.000Z", extraMetadata: "keep" }),
    session("missed-template", { day: "Mon", status: "missed", statusChangedAt: "2026-12-15T10:00:00.000Z", startMinutes: 900 })
  ] };
  const now = new Date(2026, 11, 15, 12, 0);
  const migrated = api.migrateLegacyWeeklyHistory(model, now, prefix => `${prefix}-new-${Math.random()}`);
  assert.equal(migrated.migrated, 2);
  const completed = model.sessions.find(item => item.id === "done-template");
  assert.equal(completed.date, "2026-12-14");
  assert.equal(completed.status, "completed");
  assert.equal(completed.extraMetadata, "keep");
  const missed = model.sessions.find(item => item.id === "missed-template");
  assert.equal(missed.date, "2026-12-14");
  assert.equal(missed.status, "missed");
  const templates = model.sessions.filter(item => item.recurrenceTemplate);
  assert.equal(templates.length, 2);
  assert.ok(templates.every(item => item.date === "" && item.day === "Mon" && item.status === "planned"));
  const secondPass = api.migrateLegacyWeeklyHistory(model, now, () => "unexpected");
  assert.equal(secondPass.changed, false);
  assert.equal(model.sessions.length, 4);
});

test("editing a planned session preserves its stable ID and extended record metadata", () => {
  const original = session("edit-me", { date: "2026-12-15", startMinutes: 900, durationMinutes: 25, qualificationCode: "8463", tier: "Higher", status: "planned", completedAt: "", statusChangedAt: "" });
  const result = api.prepareSessionEdit({ sessions: [original], sessionId: "edit-me", date: "2026-12-16", startMinutes: 960, durationMinutes: 30, subject: "Physics", topic: "Energy", now: fixed });
  assert.equal(result.ok, true);
  assert.equal(result.session.id, "edit-me");
  assert.equal(result.session.date, "2026-12-16");
  assert.equal(result.session.qualificationCode, "8463");
  assert.equal(result.session.tier, "Higher");
  assert.equal(result.session.status, "planned");
  assert.equal(result.session.statusChangedAt, "");
  assert.equal(result.preservedHistory, false);
});

test("rescheduling missed work creates a new planned record and retains the missed history", () => {
  const original = session("missed-history", { date: "2026-12-15", startMinutes: 900, durationMinutes: 25, qualificationCode: "8463", tier: "Higher", status: "missed", completedAt: "", statusChangedAt: "2026-12-15T18:00:00Z", note: "Original missed occurrence" });
  const result = api.prepareSessionEdit({
    sessions: [original], sessionId: "missed-history", date: "2026-12-16", startMinutes: 960,
    durationMinutes: 30, subject: "Physics", topic: "Energy", now: fixed,
    idFactory: prefix => `${prefix}-new-id`
  });
  assert.equal(result.ok, true);
  assert.equal(result.preservedHistory, true);
  assert.equal(result.historySession, original);
  assert.equal(result.sessions.length, 2);
  assert.equal(result.sessions[0].id, "missed-history");
  assert.equal(result.sessions[0].status, "missed");
  assert.equal(result.sessions[0].date, "2026-12-15");
  assert.equal(result.sessions[0].note, "Original missed occurrence");
  assert.equal(result.session.id, "rescheduled-new-id");
  assert.equal(result.session.rescheduledFromId, "missed-history");
  assert.deepEqual(result.session.rescheduledFromIds, ["missed-history"]);
  assert.equal(result.session.status, "planned");
  assert.equal(result.session.date, "2026-12-16");
  assert.equal(result.session.tier, "Higher");
});

test("safe session editing refuses reuse of the original time for a missed record", () => {
  const missed = session("missed", { date: "2026-12-15", status: "missed", startMinutes: 960, durationMinutes: 25 });
  const blocked = api.prepareSessionEdit({ sessions: [missed], sessionId: "missed", date: "2026-12-15", startMinutes: 970, durationMinutes: 25, now: fixed });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, "overlaps-missed-history");
  const later = api.prepareSessionEdit({ sessions: [missed], sessionId: "missed", date: "2026-12-15", startMinutes: 1000, durationMinutes: 25, now: fixed, idFactory: prefix => `${prefix}-later` });
  assert.equal(later.ok, true);
  assert.equal(later.sessions[0].status, "missed");
  assert.equal(later.sessions[1].status, "planned");
});

test("safe session editing refuses completed records and overlapping slots", () => {
  const completed = session("finished", { date: "2026-12-15", status: "completed" });
  const refused = api.prepareSessionEdit({ sessions: [completed], sessionId: "finished", date: "2026-12-16", startMinutes: 960, durationMinutes: 30, now: fixed });
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, "completed-session");
  const existing = session("other", { date: "2026-12-16", startMinutes: 960, durationMinutes: 30 });
  const overlap = api.prepareSessionEdit({ sessions: [session("move", { date: "2026-12-15" }), existing], sessionId: "move", date: "2026-12-16", startMinutes: 970, durationMinutes: 25, now: fixed });
  assert.equal(overlap.ok, false);
  assert.equal(overlap.reason, "conflict");
});

test("manual one-off session creation validates exact date and time and preserves all existing records", () => {
  const existing = [session("keep", { date: "2026-12-15", startMinutes: 1020, durationMinutes: 25 })];
  const result = api.prepareManualSession({
    now: fixed, subject: "History", topic: "Elizabethan England", slot: { date: "2026-12-16", start: "16:00", duration: 30 },
    existingSessions: existing, idFactory: prefix => `${prefix}-new`
  });
  assert.equal(result.ok, true);
  assert.equal(result.session.id, "manual-new");
  assert.equal(result.session.date, "2026-12-16");
  assert.equal(result.session.startMinutes, 960);
  assert.equal(result.session.durationMinutes, 30);
  assert.equal(existing.length, 1);
  const conflict = api.prepareManualSession({
    now: fixed, subject: "Maths", topic: "Fractions", slot: { date: "2026-12-15", start: "17:00", duration: 25 }, existingSessions: existing
  });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.reason, "conflict");
});


test("specific-topic parsing rejects overlong, duplicate and markup entries without silently shortening", () => {
  assert.deepEqual(api.parseSpecificTopicEntries("Algebraic fractions; Solving equations", "Maths"), ["Algebraic fractions", "Solving equations"]);
  assert.throws(() => api.parseSpecificTopicEntries("x".repeat(121), "Maths"), /not shortened automatically/);
  assert.throws(() => api.parseSpecificTopicEntries("Algebra; algebra", "Maths"), /duplicate/);
  assert.throws(() => api.parseSpecificTopicEntries("Algebra; <script>", "Maths"), /markup or control characters/);
  assert.throws(() => api.parseSpecificTopicEntries(" ; ", "Maths"), /at least one specific topic/);
});

test("AQA History historic-environment tasks use only officially published 2027, 2028 and 2029 sites", () => {
  assert.deepEqual(Object.keys(api.historySites).sort(), ["2027", "2028", "2029"]);
  const site = api.historySites["2028"].BC;
  assert.equal(site, "Kenilworth Castle");
  const topics = api.historyEnvironmentTopics("2028", site);
  assert.equal(topics.length, 8);
  assert.ok(topics.some(topic => /geographical setting/.test(topic)));
  assert.ok(topics.some(topic => /original purpose, function/.test(topic)));
  assert.ok(topics.some(topic => /structural features/.test(topic)));
  assert.ok(topics.some(topic => /people connected/.test(topic)));
  assert.ok(topics.some(topic => /culture, values, beliefs and fashions of Elizabethan England/.test(topic)));
  assert.ok(topics.some(topic => /events and developments in Elizabethan England/.test(topic)));
  assert.ok(topics.some(topic => /changed or stayed the same/.test(topic)));
  assert.ok(topics.some(topic => /supported judgement/.test(topic)));
  for (const [year, option, periodPattern] of [
    ["2027", "BA", /Norman England/],
    ["2028", "BB", /Medieval England/],
    ["2028", "BD", /Restoration England/]
  ]) {
    const periodTasks = api.historyEnvironmentTopics(year, api.historySites[year][option]);
    [1, 2, 4, 5, 6].forEach(index => assert.match(periodTasks[index], periodPattern));
  }
  const site2029 = api.historySites["2029"].BC;
  assert.equal(site2029, "Burghley's Almshouses");
  const topics2029 = api.historyEnvironmentTopics("2029", site2029);
  assert.equal(topics2029.length, 8);
  assert.ok(topics2029.every(topic => topic.includes("2029") && topic.includes(site2029)));
  assert.deepEqual(api.historyEnvironmentTopics("2029", "Kenilworth Castle"), []);
});

test("AQA Combined Science applies the distinct 21-practical order for Trilogy and Synergy", () => {
  const trilogy = api.requiredPracticalsFor("Combined Science", "AQA", { combinedScienceVariant: "8464" });
  const synergy = api.requiredPracticalsFor("Combined Science", "AQA", { combinedScienceVariant: "8465" });
  assert.equal(trilogy.length, 21);
  assert.equal(synergy.length, 21);
  assert.match(trilogy[0], /^Required practical 1 — use a light microscope/);
  assert.match(trilogy[3], /^Required practical 4 — investigate how pH affects/);
  assert.match(trilogy[20], /^Required practical 21 — investigate how the nature of a surface affects infrared radiation/);
  assert.match(synergy[0], /^Required practical 1 — measure the density/);
  assert.match(synergy[20], /^Required practical 21 — investigate electrolysis/);
  const normalise = value => value.replace(/^Required practical \d+ — /, "");
  assert.deepEqual(trilogy.map(normalise).sort(), synergy.map(normalise).sort());
  assert.deepEqual(api.requiredPracticalsFor("Combined Science", "AQA", {}), []);
  assert.deepEqual(api.requiredPracticalsFor("Combined Science", "Pearson Edexcel", { combinedScienceVariant: "8464" }), []);
});

test("unscored learning records do not become zero-mark evidence", () => {
  const stats = api.scoreEvidence([{ subject: "Maths", topic: "Algebra", outcome: "confident", score: null, maxScore: null, createdAt: "2026-12-13T12:00:00Z" }], "Maths", "Algebra", "2026-12-14");
  assert.equal(stats.scoredCount, 0);
  assert.equal(stats.average, null);
  assert.equal(stats.priority, "Continue retrieval checks");
});

test("topic-level evidence prioritises weak and due topics within the selected weekday course", () => {
  const records = [
    { subject: "Biology", topic: "Cell biology", outcome: "confident", score: 9, maxScore: 10, nextReview: "2027-01-01", createdAt: "2026-12-13T12:00:00.000Z" },
    { subject: "Biology", topic: "Infection and response", outcome: "practice", score: 3, maxScore: 10, nextReview: "2026-12-14", createdAt: "2026-12-12T12:00:00.000Z" },
    { subject: "Biology", topic: "Bioenergetics", outcome: "fundamentals", nextReview: "2026-12-14", createdAt: "2026-12-11T12:00:00.000Z" }
  ];
  const topics = ["Cell biology", "Infection and response", "Bioenergetics", "Ecology"];
  assert.deepEqual(
    api.rankTopicsByEvidence(records, "Biology", topics, "2026-12-14"),
    ["Infection and response", "Bioenergetics", "Cell biology", "Ecology"]
  );
  const result = api.preparePlanSessions({
    now: fixed, weeklyRotation: true,
    subjects: [{ name: "Biology", examBoard: "AQA", topics }],
    slots: [{ date: "2026-12-15", start: "17:00", duration: 25 }],
    evidence: records, existingSessions: [], idFactory: () => "evidence-priority"
  });
  assert.equal(result.sessions[0].subject, "Biology");
  assert.equal(result.sessions[0].topic, "Infection and response");
});

test("shared shell injects the coordinated release only on the four core pages", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const shell = fs.readFileSync(path.join(__dirname, "..", "js/ontrack-shell.js"), "utf8");
  assert.match(shell, /const CORE_PAGES = new Set\(\["index\.html", "plan\.html", "timetable\.html", "progress\.html"\]\)/);
  assert.match(shell, /css\/ontrack-coordinated-release\.css/);
  assert.match(shell, /js\/ontrack-coordinated-release\.js/);
  assert.match(shell, /installCoordinatedRelease\(doc, current\)/);
});


test("one-off slots only conflict with a weekly template from its next occurrence onward", () => {
  const weekly = session("weekly-future", { day: "Tue", date: "", nextOccurrenceDate: "2026-12-22", startMinutes: 600, durationMinutes: 25 });
  const before = { date: "2026-12-15", day: "Tue", startMinutes: 600, durationMinutes: 25 };
  const fromNext = { date: "2026-12-22", day: "Tue", startMinutes: 600, durationMinutes: 25 };
  assert.equal(api.findConflict([weekly], before), null);
  assert.equal(api.findConflict([weekly], fromNext).id, "weekly-future");
});

test("an edited weekly template checks dated conflicts from its first future occurrence", () => {
  const sessions = [
    session("weekly", { day: "Fri", date: "", nextOccurrenceDate: "2026-12-22", startMinutes: 600, durationMinutes: 25 }),
    session("earlier", { date: "2026-12-14", day: "Mon", startMinutes: 610, durationMinutes: 30 }),
    session("later", { date: "2026-12-28", day: "Mon", startMinutes: 610, durationMinutes: 30 })
  ];
  assert.equal(api.findWeeklyConflict(sessions.slice(0, 2), "Mon", 620, 25, "weekly", "2026-12-14", "2026-12-21"), null);
  assert.equal(api.findWeeklyConflict(sessions, "Mon", 620, 25, "weekly", "2026-12-14", "2026-12-21").id, "later");
});

test("Home weekly totals count the actual next recurring occurrence, not future templates early", () => {
  const currentWeek = session("current-week-template", { day: "Tue", startMinutes: 600, nextOccurrenceDate: "2026-12-15" });
  const nextWeek = session("next-week-template", { day: "Tue", startMinutes: 600, nextOccurrenceDate: "2026-12-22" });
  const completed = session("completed-this-week", { date: "2026-12-15", day: "Tue", status: "completed", completedAt: "2026-12-15T11:00:00.000Z" });
  const old = session("completed-last-week", { date: "2026-12-07", day: "Mon", status: "completed", completedAt: "2026-12-07T11:00:00.000Z" });
  const legacy = session("legacy-no-next-date", { day: "Wed", startMinutes: 600 });
  const ids = api.sessionsForHomeWeek([currentWeek, nextWeek, completed, old, legacy], fixed).map(item => item.id).sort();
  assert.deepEqual(ids, ["completed-this-week", "current-week-template", "legacy-no-next-date"].sort());
});


test("requested-session auto-focus is idempotent when its editor mutates the observed timetable", () => {
  const card = { dataset: {} };
  assert.equal(api.markRequestedSessionHandled(card), true);
  assert.equal(api.markRequestedSessionHandled(card), false);
  assert.equal(card.dataset.gcoRequestedSessionHandled, "true");
  assert.equal(api.markRequestedSessionHandled(null), false);
});

test("Progress evidence enhancements do not rewrite unchanged text on every observer pass", () => {
  let writes = 0;
  let text = "Understood";
  const node = Object.defineProperty({}, "textContent", {
    get() { return text; },
    set(value) { writes += 1; text = String(value); }
  });
  assert.equal(api.setTextIfChanged(node, "Understood"), false);
  assert.equal(api.setTextIfChanged(node, "Needs more practice"), true);
  assert.equal(api.setTextIfChanged(node, "Needs more practice"), false);
  assert.equal(writes, 1);
});


test("first-run course preferences are wrapped into a valid model while legacy plans and timetable blocks are preserved", () => {
  const values = new Map([
    ["gcoStudyPlanner_v1", JSON.stringify({ autoCoursePlanner: { version: 3, enabled: false }, updatedAt: "2026-12-14T09:00:00.000Z" })],
    ["revisionPlan", JSON.stringify([{ subjects: ["Maths", "History"], examDate: "2027-06-01" }])],
    ["ontrack_timetable_final", JSON.stringify({ "Mon_16:00": ["Maths — Algebraic fractions"] })]
  ]);
  const storage = { getItem(key) { return values.has(key) ? values.get(key) : null; }, setItem(key, value) { values.set(key, String(value)); } };
  const model = api.bootstrapAutoCourseOnlyModel(storage, prefix => `${prefix}_test`, new Date("2026-12-14T10:00:00.000Z"));
  assert.ok(Array.isArray(model.sessions));
  assert.deepEqual(model.subjects.map(item => item.name), ["Maths", "History"]);
  assert.equal(model.mode, "exam");
  assert.equal(model.examDate, "2027-06-01");
  assert.equal(model.sessions.length, 1);
  assert.equal(model.sessions[0].subject, "Maths");
  assert.equal(model.sessions[0].topic, "Algebraic fractions");
  assert.equal(model.sessions[0].legacyDurationEstimated, true);
  assert.deepEqual(model.autoCoursePlanner, { version: 3, enabled: false });
  assert.equal(api.validModel(JSON.parse(values.get("gcoStudyPlanner_v1"))), true);
});

test("first-run model bootstrap refuses to overwrite other invalid or malformed stored planner data", () => {
  for (const raw of [
    "{invalid json",
    JSON.stringify({ userNote: "keep this" }),
    JSON.stringify({ autoCoursePlanner: [], unrelated: "keep" }),
    JSON.stringify({ sessions: "not-an-array", autoCoursePlanner: { enabled: false } })
  ]) {
    const values = new Map([["gcoStudyPlanner_v1", raw]]);
    const storage = { getItem(key) { return values.get(key) ?? null; }, setItem(key, value) { values.set(key, String(value)); } };
    assert.equal(api.bootstrapAutoCourseOnlyModel(storage), null);
    assert.equal(values.get("gcoStudyPlanner_v1"), raw);
  }
});

test("future generated sessions with Resource Centre links are protected during plan replacement", () => {
  const linked = session("linked-generated", { date: "2026-12-21", day: "Mon", source: "generated" });
  const replaceable = session("replaceable-generated", { date: "2026-12-21", day: "Mon", startMinutes: 1080, source: "generated" });
  const protectedIds = new Set(["linked-generated"]);
  assert.deepEqual(
    api.removableGeneratedSessions([linked, replaceable], fixed, protectedIds).map(item => item.id),
    ["replaceable-generated"]
  );
});

test("future planned-session clearing protects exact Resource Centre-linked session IDs", () => {
  const linked = session("linked-manual", { date: "2026-12-21", day: "Mon" });
  const ordinary = session("ordinary-manual", { date: "2026-12-21", day: "Mon", startMinutes: 1080 });
  assert.deepEqual(api.removablePlannedSessions([linked, ordinary], fixed, new Set(["linked-manual"])).map(item => item.id), ["ordinary-manual"]);
});

test("resource-linked sessions are not removed when the Resource Centre store is unreadable", () => {
  const future = session("future-generated", { date: "2026-12-21", day: "Mon", source: "generated" });
  assert.deepEqual(api.removableGeneratedSessions([future], fixed, null), []);
  assert.deepEqual(api.removablePlannedSessions([future], fixed, null), []);
});

test("an unreadable Resource Centre produces a safe zero count instead of crashing Planner save", () => {
  const future = session("future-generated", { date: "2026-12-21", day: "Mon", source: "generated" });
  assert.equal(api.countProtectedGeneratedSessions([future], fixed, null), 0);
  assert.equal(api.countProtectedGeneratedSessions([future], fixed, new Set(["future-generated"])), 1);
  assert.equal(api.countProtectedGeneratedSessions([future], fixed, new Set()), 0);
});

test("Resource Centre session-link IDs are read exactly and malformed libraries fail closed", () => {
  const storage = { getItem: key => key === "resources" ? JSON.stringify([
    { id: "r1", linkedSessionIds: ["session-a", "session-a", "session-b"] },
    { id: "r2", linkedSessionIds: ["session-c"] }
  ]) : null };
  assert.deepEqual([...api.resourceLinkedSessionIds(storage)].sort(), ["session-a", "session-b", "session-c"]);
  assert.equal(api.resourceLinkedSessionIds({ getItem: () => "not-json" }), null);
  assert.equal(api.resourceLinkedSessionIds({ getItem: () => JSON.stringify({ resources: [] }) }), null);
});

test("resource links on a missed session protect its rescheduled replacement from deletion", () => {
  const storage = { getItem: key => key === "resources" ? JSON.stringify([{ linkedSessionIds: ["missed-source"] }]) : null };
  const sessions = [
    session("missed-source", { status: "missed", date: "2026-12-14" }),
    session("rescheduled-child", { date: "2026-12-21", rescheduledFromId: "missed-source", rescheduledFromIds: ["missed-source"] })
  ];
  const protectedIds = api.resourceLinkedSessionIds(storage, sessions);
  assert.ok(protectedIds.has("missed-source"));
  assert.ok(protectedIds.has("rescheduled-child"));
  assert.deepEqual(api.removableGeneratedSessions([sessions[1]], fixed, protectedIds), []);
});

test("removing a Planner date/time slot immediately persists the updated draft", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(path.join(__dirname, "..", "js/ontrack-coordinated-release.js"), "utf8");
  assert.match(source, /row\.remove\(\);\s*persistDraft\(\);\s*setMessage\("Study slot removed\./);
});
