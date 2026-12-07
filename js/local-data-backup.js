/* GCSE ONTRACK — complete, local-first workspace backup.
 * Exports every established student-data store without including the internal
 * rolling snapshot. Imports restore missing keys only; existing browser data wins.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) {
    const start = () => api.install(root, root.document);
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const FORMAT = "gcse-ontrack-workspace-backup";
  const VERSION = 1;
  const MAX_FILE_BYTES = 8 * 1024 * 1024;
  // Keep this list aligned with APP_DATA_KEYS in root storage.js.
  const DATA_KEYS = Object.freeze([
    "gcseOnTrack_vFinal", "revisionPlan", "ontrack_timetable_final",
    "gcoStudyPlanner_v1", "gcoPlannerDraft_v1", "gcoLearningEvidence_v1",
    "resources", "progressData", "gcoFreeMistakes_v1", "gcoRevisionMission_v1",
    "gcoPremiumEvidence_v1", "premiumStudySessions", "premiumErrorBank"
  ]);

  function createBackup(storage, now = new Date()) {
    if (!storage || typeof storage.getItem !== "function") throw new TypeError("A browser storage object is required.");
    const data = {};
    DATA_KEYS.forEach(key => {
      const value = storage.getItem(key);
      if (value !== null) data[key] = String(value);
    });
    return {
      format: FORMAT,
      version: VERSION,
      createdAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
      data
    };
  }

  function validateBackup(candidate) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return { valid: false, message: "This file is not a valid GCSE ONTRACK backup." };
    }
    if (candidate.format !== FORMAT || candidate.version !== VERSION) {
      return { valid: false, message: "This file is not a recognised GCSE ONTRACK workspace backup." };
    }
    if (!candidate.data || typeof candidate.data !== "object" || Array.isArray(candidate.data)) {
      return { valid: false, message: "The backup is missing its saved workspace data." };
    }
    const entries = Object.entries(candidate.data).filter(([key, value]) => DATA_KEYS.includes(key) && typeof value === "string");
    const invalidValues = Object.entries(candidate.data).filter(([key, value]) => DATA_KEYS.includes(key) && typeof value !== "string").length;
    return { valid: true, entries, invalidValues, unknownKeys: Object.keys(candidate.data).filter(key => !DATA_KEYS.includes(key)) };
  }

  function restoreMissing(storage, candidate) {
    if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
      throw new TypeError("A writable browser storage object is required.");
    }
    const checked = validateBackup(candidate);
    if (!checked.valid) return { ok: false, restored: 0, alreadyPresent: 0, invalidValues: 0, message: checked.message };

    const additions = checked.entries.filter(([key]) => storage.getItem(key) === null);
    const alreadyPresent = checked.entries.length - additions.length;
    const written = [];
    try {
      additions.forEach(([key, value]) => {
        storage.setItem(key, value);
        written.push(key);
      });
    } catch (error) {
      // Roll back only keys this import added. Existing values are never touched.
      let rollbackFailed = false;
      written.forEach(key => {
        try { storage.removeItem(key); } catch (_) { rollbackFailed = true; }
      });
      return {
        ok: false, restored: 0, alreadyPresent, invalidValues: checked.invalidValues,
        message: rollbackFailed
          ? "Your browser ran out of storage space and could not fully roll back the import. Check the data sections listed in your browser storage before trying again."
          : "Your browser ran out of storage space. No imported records were kept. Export or remove other site data, then try again."
      };
    }
    return {
      ok: true,
      restored: written.length,
      alreadyPresent,
      invalidValues: checked.invalidValues,
      ignoredKeys: checked.unknownKeys.length,
      message: `Restored ${written.length} missing data section${written.length === 1 ? "" : "s"}. Kept ${alreadyPresent} existing section${alreadyPresent === 1 ? "" : "s"} unchanged.`
    };
  }

  function downloadBackup(storage, doc, now = new Date()) {
    const backup = createBackup(storage, now);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = doc.createElement("a");
    link.href = url;
    link.download = `gcse-ontrack-workspace-backup-${backup.createdAt.slice(0, 10)}.json`;
    doc.body.appendChild(link);
    link.click();
    link.remove();
    rootRevoke(url);
    return { sections: Object.keys(backup.data).length, bytes: blob.size };
  }

  function rootRevoke(url) {
    // Keep the download link alive long enough for mobile browsers to begin it.
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function importFile(storage, file) {
    if (!file) return { ok: false, cancelled: true, message: "No backup file selected." };
    if (file.size > MAX_FILE_BYTES) return { ok: false, message: "This backup is larger than 8 MB and cannot be imported safely." };
    try {
      const parsed = JSON.parse(await file.text());
      return restoreMissing(storage, parsed);
    } catch (error) {
      if (error instanceof SyntaxError) return { ok: false, message: "This file is not valid JSON. Select a GCSE ONTRACK workspace backup." };
      return { ok: false, message: error && error.message ? error.message : "The backup could not be imported." };
    }
  }

  function install(win, doc) {
    const exportButton = doc.getElementById("exportWorkspaceBackup");
    const importButton = doc.getElementById("importWorkspaceBackup");
    const fileInput = doc.getElementById("workspaceBackupFile");
    const status = doc.getElementById("workspaceBackupStatus");
    if (!exportButton || !importButton || !fileInput || !status) return;

    exportButton.addEventListener("click", () => {
      try {
        const result = downloadBackup(win.localStorage, doc);
        status.textContent = `Full backup prepared: ${result.sections} data sections. Keep the downloaded JSON somewhere safe.`;
      } catch (error) {
        status.textContent = error && error.message ? error.message : "The workspace backup could not be created.";
      }
    });

    importButton.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const result = await importFile(win.localStorage, fileInput.files && fileInput.files[0]);
      status.textContent = result.message || "Backup import finished.";
      fileInput.value = "";
      if (result.ok && result.restored > 0) {
        status.textContent += " Refresh the page to reload the restored sections.";
      }
    });
  }

  return { FORMAT, VERSION, DATA_KEYS, MAX_FILE_BYTES, createBackup, validateBackup, restoreMissing, importFile, install };
});
