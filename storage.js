/* GCSE ONTRACK — shared, backwards-compatible browser storage.
 * Legacy data is copied forward without overwriting current records.
 * A rolling recovery snapshot restores missing or malformed records; explicit
 * removeItem calls remain intentional deletions and are reflected in the snapshot.
 */
(() => {
  "use strict";
  const LEGACY_KEY = "gcseOnTrack_vFinal";
  const BACKUP_KEY = "gcoAutoBackup_v1";
  const APP_DATA_KEYS = [
    "gcseOnTrack_vFinal", "revisionPlan", "ontrack_timetable_final",
    "gcoStudyPlanner_v1", "gcoPlannerDraft_v1", "gcoLearningEvidence_v1", "resources", "progressData", "gcoFreeMistakes_v1",
    "gcoRevisionMission_v1", "gcoPremiumEvidence_v1", "premiumStudySessions", "premiumErrorBank"
  ];
  const MAX_BACKUP_CHARS = 1800000;
  const SNAPSHOT_DEBOUNCE_MS = 200;
  let backupBusy = false;
  let snapshotTimer = null;
  const nativeSetItem = Storage.prototype.setItem;
  const nativeGetItem = Storage.prototype.getItem;
  const nativeRemoveItem = Storage.prototype.removeItem;
  const nativeClear = Storage.prototype.clear;

  function isPlainObject(value) {
    return Boolean(value && typeof value === "object" && !Array.isArray(value));
  }

  function isValidAppData(key, raw) {
    let value;
    try { value = JSON.parse(String(raw)); } catch (_) { return false; }
    switch (String(key)) {
      case "gcseOnTrack_vFinal":
        return isPlainObject(value);
      case "revisionPlan":
      case "ontrack_timetable_final":
        return isPlainObject(value) || Array.isArray(value);
      case "gcoStudyPlanner_v1":
        return isPlainObject(value) && Array.isArray(value.sessions) &&
          (value.subjects === undefined || Array.isArray(value.subjects));
      case "gcoPlannerDraft_v1":
        return isPlainObject(value);
      case "gcoLearningEvidence_v1":
        return isPlainObject(value) && Array.isArray(value.records);
      case "gcoRevisionMission_v1":
        return isPlainObject(value) && (value.history === undefined || Array.isArray(value.history));
      case "resources":
      case "progressData":
      case "gcoFreeMistakes_v1":
      case "gcoPremiumEvidence_v1":
      case "premiumStudySessions":
      case "premiumErrorBank":
        return Array.isArray(value);
      default:
        return false;
    }
  }

  function restoreMissingAppData() {
    try {
      const raw = nativeGetItem.call(localStorage, BACKUP_KEY);
      if (!raw) return;
      const backup = JSON.parse(raw);
      if (!backup || backup.version !== 1 || !backup.data || typeof backup.data !== "object") return;
      backupBusy = true;
      Object.entries(backup.data).forEach(([key, value]) => {
        if (!APP_DATA_KEYS.includes(key) || typeof value !== "string" || !isValidAppData(key, value)) return;
        const current = nativeGetItem.call(localStorage, key);
        if (current === null || !isValidAppData(key, current)) {
          nativeSetItem.call(localStorage, key, value);
          if (current === null) console.info(`GCSE ONTRACK restored missing data: ${key}`);
          else console.warn(`GCSE ONTRACK restored the last valid backup for invalid data shape: ${key}`);
        }
      });
    } catch (error) {
      console.warn("GCSE ONTRACK: automatic recovery copy could not be restored.", error);
    } finally {
      backupBusy = false;
    }
  }

  function clearPendingSnapshot() {
    if (snapshotTimer === null) return;
    if (typeof window.clearTimeout === "function") window.clearTimeout(snapshotTimer);
    snapshotTimer = null;
  }

  function flushPendingSnapshot() {
    if (snapshotTimer === null) return;
    clearPendingSnapshot();
    snapshotAppData();
  }

  function scheduleSnapshot() {
    if (snapshotTimer !== null) return;
    if (typeof window.setTimeout !== "function") {
      snapshotAppData();
      return;
    }
    snapshotTimer = window.setTimeout(() => {
      snapshotTimer = null;
      snapshotAppData();
    }, SNAPSHOT_DEBOUNCE_MS);
  }

  function snapshotAppData() {
    if (backupBusy) return;
    const data = {};
    try {
      APP_DATA_KEYS.forEach(key => {
        const value = nativeGetItem.call(localStorage, key);
        if (value !== null) {
          // Never replace a good recovery snapshot with malformed or wrong-shape current data.
          if (!isValidAppData(key, value)) {
            console.warn(`GCSE ONTRACK: backup update skipped because ${key} contains invalid stored data.`);
            throw new Error(`Invalid stored data: ${key}`);
          }
          data[key] = value;
        }
      });
      const snapshot = JSON.stringify({ version: 1, savedAt: new Date().toISOString(), data });
      if (snapshot.length > MAX_BACKUP_CHARS) {
        console.warn("GCSE ONTRACK: automatic backup skipped because the data set is too large.");
        return;
      }
      backupBusy = true;
      nativeSetItem.call(localStorage, BACKUP_KEY, snapshot);
    } catch (error) {
      console.warn("GCSE ONTRACK: automatic backup could not be updated; the previous recovery copy was left untouched.", error);
    } finally {
      backupBusy = false;
    }
  }

  function stampSessionStatusChanges(value) {
    try {
      const nextModel = JSON.parse(String(value));
      if (!nextModel || typeof nextModel !== "object" || Array.isArray(nextModel) || !Array.isArray(nextModel.sessions)) return value;
      const priorRaw = nativeGetItem.call(localStorage, "gcoStudyPlanner_v1");
      if (!priorRaw) return value;
      const priorModel = JSON.parse(priorRaw);
      const priorSessions = priorModel && Array.isArray(priorModel.sessions) ? priorModel.sessions : [];
      const priorById = new Map(priorSessions.filter(item => item && item.id).map(item => [String(item.id), item]));
      const changedAt = new Date().toISOString();
      let changed = false;
      const sessions = nextModel.sessions.map(session => {
        if (!session || typeof session !== "object" || !session.id) return session;
        const prior = priorById.get(String(session.id));
        if (!prior) return session;
        if (String(prior.status || "") !== String(session.status || "")) {
          changed = true;
          return { ...session, statusChangedAt: changedAt };
        }
        if (!session.statusChangedAt && prior.statusChangedAt) {
          changed = true;
          return { ...session, statusChangedAt: prior.statusChangedAt };
        }
        return session;
      });
      return changed ? JSON.stringify({ ...nextModel, sessions }) : value;
    } catch (error) {
      console.warn("GCSE ONTRACK: session status timestamp could not be recorded.", error);
      return value;
    }
  }

  function mergeLearningEvidenceHistory(value) {
    try {
      const incoming = JSON.parse(String(value));
      if (!incoming || typeof incoming !== "object" || Array.isArray(incoming) || !Array.isArray(incoming.records)) return value;
      const previousRaw = nativeGetItem.call(localStorage, "gcoLearningEvidence_v1");
      if (!previousRaw) return value;
      const previous = JSON.parse(previousRaw);
      if (!previous || typeof previous !== "object" || !Array.isArray(previous.records)) return value;
      // The current UI normaliser displays the newest 500 records. Keep the
      // complete raw history when that UI writes a shortened working view.
      const recordIdentity = record => JSON.stringify([
        String(record.subject || "").trim().toLowerCase(),
        String(record.topic || "").trim().toLowerCase(),
        String(record.outcome || ""), String(record.method || ""),
        record.score == null ? null : Number(record.score),
        record.maxScore == null ? null : Number(record.maxScore),
        String(record.note || ""), String(record.nextReview || ""),
        String(record.createdAt || ""), String(record.reviewedAt || "")
      ]);
      const byIdentity = new Map();
      previous.records.forEach(record => {
        if (record && typeof record === "object") byIdentity.set(recordIdentity(record), record);
      });
      incoming.records.forEach(record => {
        if (record && typeof record === "object") byIdentity.set(recordIdentity(record), record);
      });
      const records = [...byIdentity.values()].sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
      if (records.length <= incoming.records.length && records.length <= previous.records.length) return value;
      return JSON.stringify({ ...previous, ...incoming, records });
    } catch (error) {
      console.warn("GCSE ONTRACK: could not merge older topic-learning records; the existing value was left unchanged.", error);
      return value;
    }
  }

  function installDataProtection() {
    try {
      if (Storage.prototype.__gcoDataProtectionInstalled) return;
      Storage.prototype.setItem = function (key, value) {
        const isAppStorage = this === localStorage;
        const safeKey = String(key);
        if (isAppStorage && APP_DATA_KEYS.includes(safeKey)) {
          const previous = nativeGetItem.call(this, safeKey);
          if (previous !== null && !isValidAppData(safeKey, previous)) {
            // Startup recovery normally handles this. If no valid backup exists,
            // block the attempted overwrite instead of saving an empty fallback.
            const backupRaw = nativeGetItem.call(this, BACKUP_KEY);
            let restored = false;
            try {
              const backup = backupRaw ? JSON.parse(backupRaw) : null;
              const backupValue = backup && backup.version === 1 ? backup.data?.[safeKey] : null;
              if (typeof backupValue === "string" && isValidAppData(safeKey, backupValue)) {
                nativeSetItem.call(this, safeKey, backupValue);
                restored = true;
              }
            } catch (_) {}
            const message = restored
              ? `GCSE ONTRACK restored the last valid backup for ${safeKey}. Refresh the page before making more changes.`
              : `GCSE ONTRACK protected ${safeKey}: the stored value is invalid and no valid recovery copy was available. The attempted overwrite was blocked.`;
            throw new Error(message);
          }
          if (!isValidAppData(safeKey, value)) {
            throw new Error(`GCSE ONTRACK blocked an invalid ${safeKey} write. The existing saved data was left unchanged.`);
          }
        }
        let storedValue = value;
        if (isAppStorage && safeKey === "gcoStudyPlanner_v1") storedValue = stampSessionStatusChanges(value);
        if (isAppStorage && safeKey === "gcoLearningEvidence_v1") storedValue = mergeLearningEvidenceHistory(storedValue);
        const result = nativeSetItem.call(this, key, storedValue);
        if (isAppStorage && APP_DATA_KEYS.includes(safeKey) && !backupBusy) scheduleSnapshot();
        return result;
      };
      Storage.prototype.removeItem = function (key) {
        const isAppStorage = this === localStorage;
        const safeKey = String(key);
        const result = nativeRemoveItem.call(this, key);
        if (isAppStorage && APP_DATA_KEYS.includes(safeKey) && !backupBusy) {
          clearPendingSnapshot();
          snapshotAppData();
        }
        return result;
      };
      Storage.prototype.clear = function () {
        if (this !== localStorage) return nativeClear.call(this);
        flushPendingSnapshot();
        const backup = nativeGetItem.call(localStorage, BACKUP_KEY);
        nativeClear.call(this);
        if (backup !== null) nativeSetItem.call(this, BACKUP_KEY, backup);
        restoreMissingAppData();
        snapshotAppData();
      };
      if (typeof window.addEventListener === "function") {
        window.addEventListener("pagehide", flushPendingSnapshot);
      }
      if (typeof document.addEventListener === "function") {
        document.addEventListener("visibilitychange", () => {
          if (document.hidden || document.visibilityState === "hidden") flushPendingSnapshot();
        });
      }
      Object.defineProperty(Storage.prototype, "__gcoDataProtectionInstalled", { value: true, configurable: false });
    } catch (error) {
      console.warn("GCSE ONTRACK: automatic data protection could not be installed.", error);
    }
  }

  restoreMissingAppData();
  installDataProtection();

  function readLegacyData() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LEGACY_KEY) || "{}");
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      console.warn("GCSE ONTRACK: legacy storage could not be read.", error);
      return {};
    }
  }
  function readData() { return readLegacyData(); }
  function writeData(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new TypeError("Storage data must be an object.");
    localStorage.setItem(LEGACY_KEY, JSON.stringify(data));
  }
  function migrateLegacyCollections() {
    const legacy = readLegacyData();
    Object.entries(legacy).forEach(([key, value]) => {
      if (!/^[A-Za-z0-9:_-]{1,80}$/.test(key)) return;
      if (localStorage.getItem(key) !== null) return;
      try { localStorage.setItem(key, JSON.stringify(value)); }
      catch (error) { console.warn(`GCSE ONTRACK: could not migrate "${key}" yet.`, error); }
    });
  }
  function readStoredValue(key) {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      try { return { found: true, value: JSON.parse(raw) }; }
      catch { return { found: true, value: null }; }
    }
    const legacy = readLegacyData();
    return Object.prototype.hasOwnProperty.call(legacy, key) ? { found: true, value: legacy[key] } : { found: false, value: null };
  }
  function getCollection(key) {
    const stored = readStoredValue(key);
    return Array.isArray(stored.value) ? stored.value : [];
  }
  function setCollection(key, value) {
    if (typeof key !== "string" || !/^[A-Za-z0-9:_-]{1,80}$/.test(key)) throw new TypeError("Invalid storage collection key.");
    if (!Array.isArray(value)) throw new TypeError("Collection data must be an array.");
    localStorage.setItem(key, JSON.stringify(value));
  }
  function uid(prefix = "item") {
    const randomPart = window.crypto?.randomUUID ? window.crypto.randomUUID().replace(/-/g, "") : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const safePrefix = String(prefix).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24) || "item";
    return `${safePrefix}_${randomPart}`;
  }
  function esc(value) {
    const node = document.createElement("div"); node.textContent = String(value ?? ""); return node.innerHTML;
  }
  function dateText(value) {
    if (!value) return "Never";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Never" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  migrateLegacyCollections();
  snapshotAppData();
  Object.assign(window, { readData, writeData, getCollection, setCollection, uid, esc, dateText });
  document.addEventListener("DOMContentLoaded", () => {
    const page = location.pathname.split("/").pop() || "index.html";
    document.querySelectorAll("nav a").forEach(link => { if (link.getAttribute("href") === page) link.classList.add("active"); });
  });
})();
