/* GCSE ONTRACK — automatic planner draft persistence.
 * Saves unfinished form choices independently of the generated timetable model.
 * A committed marker is used instead of removeItem so storage.js recovery does
 * not resurrect an older draft from its last-known-good backup.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) {
    if (root.document.readyState === "loading") {
      root.document.addEventListener("DOMContentLoaded", () => api.install(root), { once: true });
    } else {
      api.install(root);
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const KEY = "gcoPlannerDraft_v1";
  const MODEL_KEY = "gcoStudyPlanner_v1";
  const VERSION = 1;

  function safeJSON(raw, fallback) {
    try { return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; }
  }
  function cleanText(value, max = 700) {
    return String(value == null ? "" : value).slice(0, max);
  }
  function normaliseDraft(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) || value.version !== VERSION || value.state === "committed") return null;
    const subjects = Array.isArray(value.subjects) ? value.subjects
      .filter(item => item && typeof item.name === "string" && item.name.trim())
      .slice(0, 40)
      .map(item => ({ name: cleanText(item.name, 60), checked: Boolean(item.checked) })) : [];
    const subjectDetails = {};
    if (value.subjectDetails && typeof value.subjectDetails === "object" && !Array.isArray(value.subjectDetails)) {
      Object.entries(value.subjectDetails).slice(0, 40).forEach(([name, item]) => {
        if (!item || typeof item !== "object") return;
        subjectDetails[cleanText(name, 60)] = {
          topics: cleanText(item.topics, 700),
          examBoard: cleanText(item.examBoard, 40),
          targetGrade: /^[1-9]$/.test(String(item.targetGrade || "")) ? String(item.targetGrade) : "",
          weeklyMinutes: cleanText(item.weeklyMinutes, 8)
        };
      });
    }
    const availability = {};
    if (value.availability && typeof value.availability === "object") {
      ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(day => {
        const windows = Array.isArray(value.availability[day]) ? value.availability[day] : [];
        availability[day] = windows.slice(0, 2).map(window => ({
          minutes: cleanText(window && window.minutes, 4),
          start: /^\d{2}:\d{2}$/.test(String(window && window.start || "")) ? String(window.start) : ""
        }));
      });
    }
    return {
      version: VERSION,
      state: "draft",
      updatedAt: cleanText(value.updatedAt, 40),
      mode: value.mode === "exam" ? "exam" : "weekly",
      examDate: /^\d{4}-\d{2}-\d{2}$/.test(String(value.examDate || "")) ? String(value.examDate) : "",
      customSubject: cleanText(value.customSubject, 60),
      subjects,
      subjectDetails,
      availability,
      sessionLength: cleanText(value.sessionLength, 4),
      breakLength: cleanText(value.breakLength, 3),
      composer: value.composer && typeof value.composer === "object" ? {
        subject: cleanText(value.composer.subject, 60),
        topic: cleanText(value.composer.topic, 120),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(value.composer.date || "")) ? String(value.composer.date) : "",
        start: /^\d{2}:\d{2}$/.test(String(value.composer.start || "")) ? String(value.composer.start) : "",
        duration: cleanText(value.composer.duration, 4)
      } : {}
    };
  }

  function mergeSubjectDetails(previous, current) {
    const merged = { ...(previous || {}) };
    Object.entries(current || {}).forEach(([name, value]) => {
      merged[name] = { ...(merged[name] || {}), ...value };
    });
    return merged;
  }

  function install(root) {
    const doc = root.document;
    const form = doc && doc.getElementById("studyPlanForm");
    if (!form || doc.documentElement.dataset.gcoDraftPersistenceInstalled === "true") return;
    doc.documentElement.dataset.gcoDraftPersistenceInstalled = "true";

    let previous = null;
    let saveTimer = null;
    let restoring = false;
    let savedPlanAtLoad = "";

    function readDraft() {
      const value = safeJSON(root.localStorage.getItem(KEY), null);
      return normaliseDraft(value);
    }
    function readModel() {
      const value = safeJSON(root.localStorage.getItem(MODEL_KEY), {});
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    }
    function showStatus(message, error = false) {
      let status = doc.getElementById("gcoPlannerDraftStatus");
      if (!status) {
        status = doc.createElement("p");
        status.id = "gcoPlannerDraftStatus";
        status.className = "gco-planner-draft-status";
        status.setAttribute("role", "status");
        status.setAttribute("aria-live", "polite");
        const host = doc.getElementById("subjectSettings");
        if (host) host.insertAdjacentElement("afterend", status);
      }
      if (status) {
        status.textContent = message;
        status.classList.toggle("is-error", Boolean(error));
      }
    }
    function currentSubjectCheckboxes() {
      return [...doc.querySelectorAll('#subjectChoices input[type="checkbox"]')];
    }
    function collectSubjectDetails(prior) {
      const current = {};
      const modelSubjects = readModel().subjects;
      [...doc.querySelectorAll("[data-subject-topics]")].forEach(field => {
        const name = field.dataset.subjectTopics;
        const card = field.closest(".subject-setting-card");
        if (!name || !card) return;
        const board = [...card.querySelectorAll("[data-subject-board]")].find(item => item.dataset.subjectBoard === name);
        const grade = [...card.querySelectorAll("[data-subject-grade]")].find(item => item.dataset.subjectGrade === name);
        const minutes = [...card.querySelectorAll("[data-subject-minutes]")].find(item => item.dataset.subjectMinutes === name);
        const earlier = prior && prior[name] ? prior[name] : {};
        const savedSubject = Array.isArray(modelSubjects) ? modelSubjects.find(item => item && item.name === name) : null;
        const savedTopics = savedSubject && Array.isArray(savedSubject.topics) ? savedSubject.topics.join("; ") : "";
        current[name] = {
          // Automatic mode makes this field read-only and fills it with a course
          // batch. Do not mistake that generated list for the student's manual draft.
          topics: field.readOnly ? cleanText(earlier.topics || savedTopics, 700) : cleanText(field.value, 700),
          examBoard: cleanText(board && board.value, 40),
          targetGrade: cleanText(grade && grade.value, 1),
          weeklyMinutes: cleanText(minutes && minutes.value, 8)
        };
      });
      return mergeSubjectDetails(prior, current);
    }
    function collect() {
      const prior = previous || readDraft() || { subjectDetails: {} };
      const checkboxes = currentSubjectCheckboxes();
      const subjects = checkboxes.map(input => ({ name: cleanText(input.value, 60), checked: Boolean(input.checked) }));
      const availability = {};
      ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(day => {
        availability[day] = [1, 2].map(index => {
          const minutes = doc.querySelector(`[data-day-window-minutes="${day}-${index}"]`);
          const start = doc.querySelector(`[data-day-window-start="${day}-${index}"]`);
          return { minutes: cleanText(minutes && minutes.value, 4), start: cleanText(start && start.value, 5) };
        });
      });
      const mode = doc.querySelector('input[name="planMode"]:checked');
      const composer = {};
      ["subject", "topic", "date", "start", "duration"].forEach(key => {
        const field = doc.querySelector(`[data-gco-draft-field="composer-${key}"]`);
        if (field) composer[key] = cleanText(field.value, key === "topic" ? 120 : 80);
      });
      return normaliseDraft({
        version: VERSION, state: "draft", updatedAt: new Date().toISOString(),
        mode: mode && mode.value,
        examDate: doc.getElementById("examDate") && doc.getElementById("examDate").value,
        customSubject: doc.getElementById("customSubject") && doc.getElementById("customSubject").value,
        subjects,
        subjectDetails: collectSubjectDetails(prior.subjectDetails),
        availability,
        sessionLength: doc.getElementById("sessionLength") && doc.getElementById("sessionLength").value,
        breakLength: doc.getElementById("breakLength") && doc.getElementById("breakLength").value,
        composer
      });
    }
    function saveNow() {
      if (restoring) return;
      try {
        const draft = collect();
        root.localStorage.setItem(KEY, JSON.stringify(draft));
        previous = draft;
        showStatus("Draft saved automatically on this device.");
        return true;
      } catch (error) {
        showStatus("Your draft could not be saved. Check available browser storage before leaving this page.", true);
        console.error("GCSE ONTRACK planner draft could not be saved.", error);
        return false;
      }
    }
    function scheduleSave() {
      if (restoring) return;
      if (saveTimer) root.clearTimeout(saveTimer);
      saveTimer = root.setTimeout(() => { saveTimer = null; saveNow(); }, 140);
    }
    function dispatchChange(element) {
      if (!element) return;
      element.dispatchEvent(new root.Event("change", { bubbles: true }));
    }
    function ensureSubjectOption(name) {
      if (currentSubjectCheckboxes().some(input => input.value.toLowerCase() === name.toLowerCase())) return;
      const label = doc.createElement("label"); label.className = "subject-choice";
      const checkbox = doc.createElement("input"); checkbox.type = "checkbox"; checkbox.value = name;
      const span = doc.createElement("span"); span.textContent = name;
      label.append(checkbox, span);
      doc.getElementById("subjectChoices").appendChild(label);
    }
    function restoreSubjectFields(draft) {
      Object.entries(draft.subjectDetails || {}).forEach(([name, values]) => {
        const field = [...doc.querySelectorAll("[data-subject-topics]")].find(item => item.dataset.subjectTopics === name);
        const card = field && field.closest(".subject-setting-card");
        if (!field || !card) return;
        // Automatic curriculum topics belong to the course engine. Manual text is
        // retained separately and is restored only when the field is editable.
        if (!field.readOnly) field.value = values.topics || "";
        const board = [...card.querySelectorAll("[data-subject-board]")].find(item => item.dataset.subjectBoard === name);
        const grade = [...card.querySelectorAll("[data-subject-grade]")].find(item => item.dataset.subjectGrade === name);
        const minutes = [...card.querySelectorAll("[data-subject-minutes]")].find(item => item.dataset.subjectMinutes === name);
        if (board) board.value = values.examBoard || "";
        if (grade) grade.value = values.targetGrade || "";
        if (minutes) minutes.value = values.weeklyMinutes || "";
        dispatchChange(board); dispatchChange(grade); dispatchChange(minutes);
      });
    }
    function restoreDraft() {
      const draft = readDraft();
      if (!draft) {
        previous = null;
        showStatus("Changes to your planner will be saved automatically.");
        return;
      }
      restoring = true;
      try {
        previous = draft;
        draft.subjects.forEach(item => ensureSubjectOption(item.name));
        currentSubjectCheckboxes().forEach(input => {
          const saved = draft.subjects.find(item => item.name === input.value);
          if (saved) input.checked = saved.checked;
        });
        const mode = doc.querySelector(`input[name="planMode"][value="${draft.mode}"]`);
        if (mode) mode.checked = true;
        const examDate = doc.getElementById("examDate"); if (examDate) examDate.value = draft.examDate || "";
        const customSubject = doc.getElementById("customSubject"); if (customSubject) customSubject.value = draft.customSubject || "";
        const sessionLength = doc.getElementById("sessionLength"); if (sessionLength && draft.sessionLength) sessionLength.value = draft.sessionLength;
        const breakLength = doc.getElementById("breakLength"); if (breakLength && draft.breakLength) breakLength.value = draft.breakLength;
        Object.entries(draft.availability || {}).forEach(([day, windows]) => windows.forEach((slot, index) => {
          const minutes = doc.querySelector(`[data-day-window-minutes="${day}-${index + 1}"]`);
          const start = doc.querySelector(`[data-day-window-start="${day}-${index + 1}"]`);
          if (minutes && slot.minutes !== "") minutes.value = slot.minutes;
          if (start && slot.start) start.value = slot.start;
        }));
        const choices = doc.getElementById("subjectChoices");
        dispatchChange(choices);
        const planMode = doc.querySelector('input[name="planMode"]:checked');
        if (planMode) dispatchChange(planMode);
        const dateWrap = doc.getElementById("examDateWrap");
        if (dateWrap) dateWrap.hidden = !(mode && mode.value === "exam");
        restoreSubjectFields(draft);
        showStatus("Your unfinished planner choices have been restored.");
      } finally {
        restoring = false;
      }
      // The auto-course engine refreshes on the same subject/board events. Save
      // only after those events settle, while retaining the original manual draft.
      root.setTimeout(() => {
        restoreSubjectFields(draft);
        previous = draft;
      }, 0);
    }

    function markCommittedAfterSuccessfulGeneration() {
      const before = savedPlanAtLoad;
      root.setTimeout(() => {
        const current = readModel();
        const created = String(current.planCreatedAt || "");
        if (created && created !== before) {
          try {
            root.localStorage.setItem(KEY, JSON.stringify({ version: VERSION, state: "committed", committedAt: new Date().toISOString() }));
            previous = null;
            showStatus("Your generated plan is saved. New edits will be kept as a separate draft.");
          } catch (error) {
            console.warn("GCSE ONTRACK could not mark the planner draft as committed.", error);
          }
        }
      }, 180);
    }

    savedPlanAtLoad = String(readModel().planCreatedAt || "");
    // These listeners run in capture phase, before the old renderer removes
    // subject cards after a checkbox change. That preserves unchecked subjects' drafts.
    form.addEventListener("input", scheduleSave, true);
    form.addEventListener("change", event => {
      // Save synchronously on select/checkbox changes. In particular, the
      // subject renderer removes cards during bubbling, so waiting for a
      // debounce here could lose the just-edited card values.
      saveNow();
      if (event.target && event.target.id === "subjectChoices") {
        root.setTimeout(() => {
          if (previous) restoreSubjectFields(previous);
        }, 0);
      }
    }, true);
    // Phase 3 stops propagation at document capture. Window capture is the
    // last reliable point before that handler, so draft submission bookkeeping
    // must be registered here rather than on the form itself.
    root.addEventListener("submit", event => {
      if (event.target !== form) return;
      saveNow();
      markCommittedAfterSuccessfulGeneration();
    }, true);
    root.addEventListener("pagehide", saveNow);
    root.addEventListener("beforeunload", saveNow);
    const subjectChoicesHost = doc.getElementById("subjectChoices");
    if (subjectChoicesHost && typeof root.MutationObserver === "function") {
      const observer = new root.MutationObserver(() => {
        if (!restoring) scheduleSave();
      });
      observer.observe(subjectChoicesHost, { childList: true });
    }
    restoreDraft();

    root.GCOPlannerDraft = Object.freeze({
      key: KEY,
      read: readDraft,
      save: saveNow,
      updateComposer(values) {
        const current = collect() || readDraft() || {};
        current.composer = { ...(current.composer || {}), ...(values || {}) };
        current.updatedAt = new Date().toISOString();
        root.localStorage.setItem(KEY, JSON.stringify(current));
        previous = normaliseDraft(current);
      }
    });
  }

  return Object.freeze({ key: KEY, normaliseDraft, mergeSubjectDetails, install });
});
