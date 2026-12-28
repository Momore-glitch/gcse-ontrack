const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const polish = require("../js/ontrack-planner-polish.js");

function fakeTimers() {
  let nextId = 0;
  const jobs = new Map();
  return {
    jobs,
    setTimeout(fn, delay) { const id = ++nextId; jobs.set(id, { fn, delay }); return id; },
    clearTimeout(id) { jobs.delete(id); },
    runAll() { const current = [...jobs.values()]; jobs.clear(); current.forEach(job => job.fn()); }
  };
}

test("planner draft debounce collapses rapid typing into one save", () => {
  const timers = fakeTimers();
  let calls = 0;
  const debounced = polish.createDebouncedAction(() => { calls += 1; }, 280, timers);
  debounced.schedule();
  debounced.schedule();
  debounced.schedule();
  assert.equal(timers.jobs.size, 1);
  assert.equal(calls, 0);
  timers.runAll();
  assert.equal(calls, 1);
});

test("planner draft debounce flushes immediately and cancels the pending write", () => {
  const timers = fakeTimers();
  let calls = 0;
  const debounced = polish.createDebouncedAction(() => { calls += 1; }, 280, timers);
  debounced.schedule();
  assert.equal(debounced.flush(), true);
  assert.equal(calls, 1);
  assert.equal(timers.jobs.size, 0);
  assert.equal(debounced.flush(), false);
});

test("planner topic search is case-insensitive and punctuation tolerant", () => {
  assert.equal(polish.topicSearchMatches("Homeostasis and response — blood glucose", "blood glucose"), true);
  assert.equal(polish.topicSearchMatches("Cell structure and transport", "CELL-TRANSPORT"), true);
  assert.equal(polish.topicSearchMatches("Photosynthesis", "respiration"), false);
  assert.equal(polish.topicSearchMatches("Photosynthesis", ""), true);
});

test("planner polish preserves the existing model key and flushes drafts before navigation or generation", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "js/ontrack-planner-polish.js"), "utf8");
  assert.match(source, /gcoStudyPlanner_v1/);
  assert.match(source, /visibilitychange/);
  assert.match(source, /pagehide/);
  assert.match(source, /form\.addEventListener\("submit"/);
  assert.match(source, /settingsHost\.addEventListener\("input",[\s\S]*?true\)/);
  assert.match(source, /stopPropagation\(\)/);
});

test("planner controls have explicit labels, selected states and narrow-screen rules", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css/ontrack-planner-polish.css"), "utf8");
  assert.match(css, /\.gco-subject-tab\[aria-selected="true"\]/);
  assert.match(css, /\.gco-subject-mode-option\.is-selected/);
  assert.match(css, /\.gco-subject-choice input\[type="checkbox"\]/);
  assert.match(css, /\.gco-topic-check input\[type="checkbox"\]/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /\.gco-calendar-panel-wrap\.has-session-drawer/);
});
