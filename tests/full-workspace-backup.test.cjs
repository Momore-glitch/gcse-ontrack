const test = require("node:test");
const assert = require("node:assert/strict");
const backup = require("../js/local-data-backup.js");

class MemoryStorage {
  constructor(seed = {}, failOnKey = "") {
    this.values = new Map(Object.entries(seed).map(([key, value]) => [key, String(value)]));
    this.failOnKey = failOnKey;
  }
  getItem(key) { return this.values.has(String(key)) ? this.values.get(String(key)) : null; }
  setItem(key, value) {
    if (String(key) === this.failOnKey) throw new Error("Quota exceeded");
    this.values.set(String(key), String(value));
  }
  removeItem(key) { this.values.delete(String(key)); }
}

test("workspace export includes all established data stores and excludes the internal rolling snapshot", () => {
  const storage = new MemoryStorage({
    gcseOnTrack_vFinal: "{\"legacy\":true}",
    gcoStudyPlanner_v1: "{\"sessions\":[]}",
    gcoPlannerDraft_v1: "{\"topic\":\"Algebra\"}",
    gcoLearningEvidence_v1: "{\"records\":[]}",
    resources: "[]",
    progressData: "[{}]",
    gcoFreeMistakes_v1: "[]",
    gcoRevisionMission_v1: "{\"history\":[]}",
    gcoPremiumEvidence_v1: "[]",
    premiumStudySessions: "[]",
    premiumErrorBank: "[]",
    ontrack_timetable_final: "{\"items\":[]}",
    revisionPlan: "{}",
    gcoAutoBackup_v1: "internal snapshot"
  });
  const result = backup.createBackup(storage, new Date("2026-12-06T12:00:00.000Z"));
  assert.equal(result.format, "gcse-ontrack-workspace-backup");
  assert.equal(result.version, 1);
  assert.equal(result.createdAt, "2026-12-06T12:00:00.000Z");
  assert.equal(Object.keys(result.data).length, backup.DATA_KEYS.length);
  assert.equal(Object.hasOwn(result.data, "gcoAutoBackup_v1"), false);
});

test("workspace import restores only missing stores and preserves existing browser values", () => {
  const payload = {
    format: backup.FORMAT,
    version: backup.VERSION,
    createdAt: "2026-12-06T12:00:00.000Z",
    data: {
      gcoStudyPlanner_v1: "{\"sessions\":[1]}",
      resources: "[{\"title\":\"from backup\"}]",
      progressData: "[{}]",
      notAnOnTrackKey: "should never import"
    }
  };
  const storage = new MemoryStorage({ gcoStudyPlanner_v1: "{\"sessions\":[2]}" });
  const result = backup.restoreMissing(storage, payload);
  assert.equal(result.ok, true);
  assert.equal(result.restored, 2);
  assert.equal(result.alreadyPresent, 1);
  assert.equal(result.ignoredKeys, 1);
  assert.equal(storage.getItem("gcoStudyPlanner_v1"), "{\"sessions\":[2]}");
  assert.equal(storage.getItem("resources"), "[{\"title\":\"from backup\"}]");
  assert.equal(storage.getItem("notAnOnTrackKey"), null);
});

test("workspace import rejects unknown backup formats and malformed data structures", () => {
  assert.equal(backup.restoreMissing(new MemoryStorage(), {}).ok, false);
  assert.equal(backup.restoreMissing(new MemoryStorage(), { format: backup.FORMAT, version: 1, data: [] }).ok, false);
  const validButInvalidStore = { format: backup.FORMAT, version: 1, data: { resources: [] } };
  const result = backup.restoreMissing(new MemoryStorage(), validButInvalidStore);
  assert.equal(result.ok, true);
  assert.equal(result.restored, 0);
  assert.equal(result.invalidValues, 1);
});

test("workspace import rolls back keys added earlier if browser storage fails", () => {
  const payload = {
    format: backup.FORMAT,
    version: backup.VERSION,
    data: { resources: "[]", progressData: "[{}]", gcoStudyPlanner_v1: "{}" }
  };
  const storage = new MemoryStorage({}, "gcoStudyPlanner_v1");
  const result = backup.restoreMissing(storage, payload);
  assert.equal(result.ok, false);
  assert.equal(storage.getItem("resources"), null);
  assert.equal(storage.getItem("progressData"), null);
  assert.match(result.message, /No imported records were kept/);
});

test("Progress exposes the full workspace backup and loads its controller after shared storage", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "..", "progress.html"), "utf8");
  assert.match(html, /id="exportWorkspaceBackup"/);
  assert.match(html, /id="importWorkspaceBackup"/);
  assert.ok(html.indexOf('<script src="storage.js"></script>') < html.indexOf('<script src="js/local-data-backup.js"></script>'));
});

test("full workspace backup allow-list stays aligned with the shared storage protection list", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(path.join(__dirname, "..", "storage.js"), "utf8");
  const match = source.match(/const APP_DATA_KEYS = \[([\s\S]*?)\];/);
  assert.ok(match, "shared storage key list should exist");
  const storedKeys = [...match[1].matchAll(/"([A-Za-z0-9:_-]+)"/g)].map(item => item[1]);
  assert.deepEqual(backup.DATA_KEYS, storedKeys);
});

test("the restored root Resource Centre script matches its legacy JavaScript mirror", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const root = path.join(__dirname, "..");
  assert.equal(fs.readFileSync(path.join(root, "resources.js"), "utf8"), fs.readFileSync(path.join(root, "js/resources.js"), "utf8"));
});
