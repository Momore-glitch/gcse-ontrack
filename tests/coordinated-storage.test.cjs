const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "storage.js"), "utf8");

function loadStorage(seed = {}) {
  class MemoryStorage {
    constructor(initial = {}) { this.values = new Map(Object.entries(initial).map(([k, v]) => [String(k), String(v)])); }
    getItem(key) { return this.values.has(String(key)) ? this.values.get(String(key)) : null; }
    setItem(key, value) { this.values.set(String(key), String(value)); }
    removeItem(key) { this.values.delete(String(key)); }
    clear() { this.values.clear(); }
  }
  const localStorage = new MemoryStorage(seed);
  const timers = new Map();
  const windowListeners = new Map();
  const documentListeners = new Map();
  let nextTimerId = 1;
  const addListener = (listeners, type, callback) => {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(callback);
  };
  const window = {
    crypto: { randomUUID: () => "test-uuid" },
    setTimeout(callback, delay) { const id = nextTimerId++; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    addEventListener(type, callback) { addListener(windowListeners, type, callback); }
  };
  const document = {
    hidden: false,
    visibilityState: "visible",
    addEventListener(type, callback) { addListener(documentListeners, type, callback); },
    querySelectorAll() { return []; },
    createElement() { return { set textContent(value) { this._text = value; }, get innerHTML() { return this._text || ""; } }; }
  };
  const context = { Storage: MemoryStorage, localStorage, window, document, location: { pathname: "/progress.html" }, console, Date, Math, JSON, Map, Object, Array, String, Number, Set, RegExp, Error };
  vm.runInNewContext(source, context, { filename: "storage.js" });
  localStorage.__pendingTimerCount = () => timers.size;
  localStorage.__flushTimers = () => {
    while (timers.size) {
      const pending = [...timers.values()];
      timers.clear();
      pending.forEach(timer => timer.callback());
    }
  };
  localStorage.__fireWindowEvent = type => (windowListeners.get(type) || []).forEach(callback => callback({ type }));
  localStorage.__fireVisibilityChange = hidden => {
    document.hidden = Boolean(hidden);
    document.visibilityState = hidden ? "hidden" : "visible";
    (documentListeners.get("visibilitychange") || []).forEach(callback => callback({ type: "visibilitychange" }));
  };
  return localStorage;
}

function learningRecords(count, prefix = "record") {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}-${index}`, subject: "Maths", topic: `Topic ${index % 9}`,
    outcome: "practice", score: 5, maxScore: 10,
    createdAt: new Date(Date.UTC(2025, 0, 1) + index * 60_000).toISOString()
  }));
}

test("learning evidence writes keep the complete record history when the page submits its latest-500 view", () => {
  const original = learningRecords(620);
  const storage = loadStorage({ gcoLearningEvidence_v1: JSON.stringify({ version: 1, records: original }) });
  const shortened = original.slice(-500);
  shortened.push({ id: "new-record", subject: "Maths", topic: "Algebra", outcome: "practice", score: 3, maxScore: 10, createdAt: "2026-12-14T12:00:00.000Z" });
  storage.setItem("gcoLearningEvidence_v1", JSON.stringify({ version: 1, records: shortened }));
  const saved = JSON.parse(storage.getItem("gcoLearningEvidence_v1"));
  assert.equal(saved.records.length, 621);
  assert.equal(saved.records[0].id, "record-0");
  assert.equal(saved.records.at(-1).id, "new-record");
  assert.equal(new Set(saved.records.map(item => item.id)).size, 621);
});

test("a valid automatic backup restores a malformed progress value before page scripts run", () => {
  const good = JSON.stringify([{ papers: 7, history: [{ activity: "Completed paper" }] }]);
  const backup = JSON.stringify({ version: 1, savedAt: "2026-12-14T12:00:00.000Z", data: { progressData: good } });
  const storage = loadStorage({ gcoAutoBackup_v1: backup, progressData: "{malformed" });
  assert.equal(storage.getItem("progressData"), good);
});

test("malformed existing records cannot be overwritten when no valid recovery copy exists", () => {
  const storage = loadStorage({ progressData: "{malformed" });
  assert.throws(() => storage.setItem("progressData", JSON.stringify([{ papers: 9 }])), /protected/);
  assert.equal(storage.getItem("progressData"), "{malformed");
});


test("valid JSON with an invalid application data shape is restored from the last good backup", () => {
  const goodProgress = JSON.stringify([{ papers: 4, history: ["kept"] }]);
  const goodPlanner = JSON.stringify({ version: 2, subjects: [], sessions: [{ id: "saved-session", status: "planned" }] });
  const backup = JSON.stringify({ version: 1, savedAt: "2026-12-14T12:00:00.000Z", data: { progressData: goodProgress, gcoStudyPlanner_v1: goodPlanner } });
  const storage = loadStorage({ gcoAutoBackup_v1: backup, progressData: "{}", gcoStudyPlanner_v1: JSON.stringify({ subjects: [], sessions: "not-an-array" }) });
  assert.equal(storage.getItem("progressData"), goodProgress);
  assert.equal(storage.getItem("gcoStudyPlanner_v1"), goodPlanner);
});

test("wrong-shape existing app data cannot overwrite valid recovery data or replace it with an empty snapshot", () => {
  const good = JSON.stringify([{ papers: 6, history: [] }]);
  const backup = JSON.stringify({ version: 1, savedAt: "2026-12-14T12:00:00.000Z", data: { progressData: good } });
  const storage = loadStorage({ gcoAutoBackup_v1: backup, progressData: "{}" });
  assert.equal(storage.getItem("progressData"), good);
  assert.deepEqual(JSON.parse(storage.getItem("gcoAutoBackup_v1")).data.progressData, good);
});

test("explicit removal remains intentional and is not undone by backup restoration", () => {
  const storage = loadStorage({
    gcoStudyPlanner_v1: JSON.stringify({ subjects: [], sessions: [] }),
    progressData: JSON.stringify([{ papers: 3 }])
  });
  storage.removeItem("progressData");
  assert.equal(storage.getItem("progressData"), null);
  const backup = JSON.parse(storage.getItem("gcoAutoBackup_v1"));
  assert.equal(Object.hasOwn(backup.data, "progressData"), false);
  const reloaded = loadStorage({ gcoAutoBackup_v1: JSON.stringify(backup) });
  assert.equal(reloaded.getItem("progressData"), null);
});


test("rapid protected writes are coalesced into one recovery snapshot", () => {
  const storage = loadStorage({ progressData: JSON.stringify([{ papers: 1 }]) });
  const initialBackup = storage.getItem("gcoAutoBackup_v1");
  storage.setItem("progressData", JSON.stringify([{ papers: 2 }]));
  storage.setItem("gcoStudyPlanner_v1", JSON.stringify({ subjects: [], sessions: [{ id: "session-1", status: "planned" }] }));

  assert.equal(storage.__pendingTimerCount(), 1);
  assert.equal(storage.getItem("gcoAutoBackup_v1"), initialBackup);
  storage.__flushTimers();

  const backup = JSON.parse(storage.getItem("gcoAutoBackup_v1"));
  assert.equal(backup.data.progressData, JSON.stringify([{ papers: 2 }]));
  assert.equal(JSON.parse(backup.data.gcoStudyPlanner_v1).sessions[0].id, "session-1");
  assert.equal(storage.__pendingTimerCount(), 0);
});

test("pagehide and background visibility synchronously flush pending recovery snapshots", () => {
  const storage = loadStorage({ progressData: JSON.stringify([{ papers: 1 }]) });
  storage.setItem("progressData", JSON.stringify([{ papers: 2 }]));
  storage.__fireWindowEvent("pagehide");
  assert.equal(storage.__pendingTimerCount(), 0);
  assert.equal(JSON.parse(storage.getItem("gcoAutoBackup_v1")).data.progressData, JSON.stringify([{ papers: 2 }]));

  storage.setItem("progressData", JSON.stringify([{ papers: 3 }]));
  storage.__fireVisibilityChange(true);
  assert.equal(storage.__pendingTimerCount(), 0);
  assert.equal(JSON.parse(storage.getItem("gcoAutoBackup_v1")).data.progressData, JSON.stringify([{ papers: 3 }]));
});

test("intentional deletion cancels a pending snapshot and is preserved immediately", () => {
  const storage = loadStorage({ progressData: JSON.stringify([{ papers: 1 }]) });
  storage.setItem("progressData", JSON.stringify([{ papers: 2 }]));
  assert.equal(storage.__pendingTimerCount(), 1);
  storage.removeItem("progressData");
  assert.equal(storage.__pendingTimerCount(), 0);
  const backup = JSON.parse(storage.getItem("gcoAutoBackup_v1"));
  assert.equal(Object.hasOwn(backup.data, "progressData"), false);
  storage.__flushTimers();
  assert.equal(Object.hasOwn(JSON.parse(storage.getItem("gcoAutoBackup_v1")).data, "progressData"), false);
});


test("clear flushes pending changes before restoring the protected recovery snapshot", () => {
  const storage = loadStorage({ progressData: JSON.stringify([{ papers: 1 }]) });
  storage.setItem("progressData", JSON.stringify([{ papers: 4 }]));
  assert.equal(storage.__pendingTimerCount(), 1);
  storage.clear();

  assert.equal(storage.__pendingTimerCount(), 0);
  assert.equal(storage.getItem("progressData"), JSON.stringify([{ papers: 4 }]));
  assert.equal(JSON.parse(storage.getItem("gcoAutoBackup_v1")).data.progressData, JSON.stringify([{ papers: 4 }]));
});
