const test = require("node:test");
const assert = require("node:assert/strict");
const calendar = require("../js/calendar-direct-manipulation.js");

const today = "2026-12-14";

test("legacy calendar dated move and resize retain session details", () => {
  const sessions = [{ id:"a",date:"2026-12-15",day:"Tue",startMinutes:600,durationMinutes:25,subject:"Maths",topic:"Linear equations",status:"planned",source:"manual" }];
  const result = calendar.prepareEdit({ sessions, sessionId:"a", targetDate:"2026-12-16", startMinutes:660, durationMinutes:40, todayISO:today, nowMinutes:900 });
  assert.equal(result.ok,true); assert.equal(result.session.date,"2026-12-16"); assert.equal(result.session.day,"Wed"); assert.equal(result.session.startMinutes,660); assert.equal(result.session.durationMinutes,40); assert.equal(result.session.subject,"Maths"); assert.equal(result.session.topic,"Linear equations"); assert.equal(sessions[0].date,"2026-12-15");
});

test("legacy calendar weekly move changes weekday and keeps a recurring template", () => {
  const sessions = [{ id:"weekly",day:"Fri",date:"",startMinutes:600,durationMinutes:25,status:"planned" }];
  const result = calendar.prepareEdit({ sessions,sessionId:"weekly",targetDate:"2026-12-21",startMinutes:615,durationMinutes:25,todayISO:today,nowMinutes:900 });
  assert.equal(result.ok,true); assert.equal(result.session.day,"Mon"); assert.equal(result.session.date,"");
});

test("legacy calendar rejects conflicting moves", () => {
  const sessions=[{id:"a",date:"2026-12-15",day:"Tue",startMinutes:600,durationMinutes:25,status:"planned"},{id:"b",date:"2026-12-16",day:"Wed",startMinutes:610,durationMinutes:30,status:"planned"}];
  const result=calendar.prepareEdit({sessions,sessionId:"a",targetDate:"2026-12-16",startMinutes:620,durationMinutes:25,todayISO:today,nowMinutes:900});
  assert.equal(result.ok,false); assert.equal(result.reason,"conflict"); assert.equal(sessions[0].date,"2026-12-15");
});

test("legacy calendar locks completed sessions", () => {
  const sessions=[{id:"done",date:"2026-12-15",day:"Tue",startMinutes:600,durationMinutes:25,status:"completed"}];
  const result=calendar.prepareEdit({sessions,sessionId:"done",targetDate:"2026-12-16",startMinutes:660,durationMinutes:40,todayISO:today,nowMinutes:900});
  assert.equal(result.ok,false); assert.equal(result.reason,"completed-session");
});

test("legacy calendar rejects past and after-midnight moves", () => {
  const sessions=[{id:"a",date:"2026-12-15",day:"Tue",startMinutes:600,durationMinutes:25,status:"missed"}];
  const past=calendar.prepareEdit({sessions,sessionId:"a",targetDate:"2026-12-13",startMinutes:660,durationMinutes:25,todayISO:today,nowMinutes:900});
  const invalid=calendar.prepareEdit({sessions,sessionId:"a",targetDate:"2026-12-16",startMinutes:1435,durationMinutes:15,todayISO:today,nowMinutes:900});
  assert.equal(past.reason,"past-date"); assert.equal(invalid.reason,"invalid-time-or-duration");
});

test("legacy calendar guidance recalculates for session durations", () => {
  assert.equal(calendar.buildSessionSteps(15).length,3); assert.equal(calendar.buildSessionSteps(25).length,4); assert.equal(calendar.buildSessionSteps(60).length,4); assert.match(calendar.buildSessionSteps(25)[2],/exam-style question/i);
});

test("legacy weekly move rejects a conflicting recurring weekday", () => {
  const sessions=[{id:"a",day:"Fri",date:"",startMinutes:600,durationMinutes:25,status:"planned"},{id:"b",day:"Mon",date:"",startMinutes:610,durationMinutes:30,status:"planned"}];
  const result=calendar.prepareEdit({sessions,sessionId:"a",targetDate:"2026-12-21",startMinutes:620,durationMinutes:25,todayISO:today,nowMinutes:900});
  assert.equal(result.ok,false); assert.equal(result.reason,"conflict");
});

test("legacy dated move rejects a time already elapsed today", () => {
  const sessions=[{id:"a",date:today,day:"Mon",startMinutes:600,durationMinutes:25,status:"planned"}];
  const result=calendar.prepareEdit({sessions,sessionId:"a",targetDate:today,startMinutes:650,durationMinutes:25,todayISO:today,nowMinutes:700});
  assert.equal(result.ok,false); assert.equal(result.reason,"past-time");
});
