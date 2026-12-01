/* GCSE ONTRACK — date-specific session composer.
 * Adds exact-date sessions to the shared gcoStudyPlanner_v1 model and checks
 * conflicts against both dated sessions and legacy weekly timetable blocks.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) {
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", () => api.install(root), { once: true });
    else api.install(root);
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const MODEL_KEY = "gcoStudyPlanner_v1";
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DURATIONS = [15, 20, 25, 30, 40, 45, 50, 60, 75, 90];

  function isISODate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
    const [year, month, day] = String(value).split("-").map(Number);
    const d = new Date(year, month - 1, day);
    return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
  }
  function localISODate(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }
  function dateToDay(value) {
    if (!isISODate(value)) return "";
    return DAYS[new Date(`${value}T12:00:00`).getDay()];
  }
  function timeToMinutes(value) {
    const match = String(value || "").match(/^(\d{2}):(\d{2})$/);
    if (!match) return null;
    const hours = Number(match[1]), minutes = Number(match[2]);
    return hours > 23 || minutes > 59 ? null : hours * 60 + minutes;
  }
  function sessionConflicts(sessions, date, day, start, duration, exceptId = "") {
    const end = start + duration;
    return (Array.isArray(sessions) ? sessions : []).find(item => {
      if (!item || item.id === exceptId) return false;
      const sameOccurrence = item.date ? item.date === date : item.day === day;
      if (!sameOccurrence) return false;
      const otherStart = Number(item.startMinutes) || 0;
      const otherEnd = otherStart + (Number(item.durationMinutes) || 25);
      return start < otherEnd && end > otherStart;
    }) || null;
  }
  function parseTopics(value) {
    return String(value || "").split(/[;\n]+/).map(item => item.trim()).filter(Boolean);
  }
  function createSession(input, now = new Date()) {
    const subject = String(input.subject || "").trim().slice(0, 60);
    const topic = String(input.topic || "").trim().replace(/[\r\n]+/g, " ").slice(0, 120);
    const date = String(input.date || "");
    const startMinutes = timeToMinutes(input.start);
    const duration = Number(input.duration);
    const day = dateToDay(date);
    if (!subject) throw new Error("Choose a subject first.");
    if (topic.length < 2) throw new Error("Enter a specific topic or study task (at least 2 characters).");
    if (/[<>\u0000-\u001f]/.test(topic)) throw new Error("Remove unsupported characters from the topic.");
    if (!day) throw new Error("Choose a valid session date.");
    if (date < localISODate(now)) throw new Error("A new session must be scheduled for today or a future date.");
    if (startMinutes === null) throw new Error("Choose a valid start time.");
    if (!DURATIONS.includes(duration)) throw new Error("Choose a session duration from the available options.");
    if (startMinutes + duration > 1440) throw new Error("This session runs past midnight. Choose an earlier start time or shorter duration.");
    if (date === localISODate(now)) {
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      if (startMinutes < currentMinutes) throw new Error("That start time has already passed today. Choose a later time or another date.");
    }
    return {
      id: `date_${(typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`).replace(/-/g, "")}`,
      date, day, startMinutes, durationMinutes: duration,
      kind: "study", subject, examBoard: String(input.examBoard || "").trim().slice(0, 40),
      topic, title: `${subject} — ${topic}`, status: "planned", source: "manual",
      steps: [
        `${Math.min(5, duration)} min — Recall what you already know about ${topic}`,
        `${Math.max(5, duration - 10)} min — Work through one focused explanation, example or set of notes`,
        `${Math.min(5, Math.max(3, duration - 5))} min — Complete a question or practical task`,
        "Mark your work, correct errors and record what needs another look"
      ],
      createdAt: now.toISOString(), completedAt: ""
    };
  }

  function mergeSubjects(existing, selected) {
    const byName = new Map((Array.isArray(existing) ? existing : [])
      .filter(item => item && item.name)
      .map(item => [String(item.name).toLowerCase(), { ...item }]));
    (Array.isArray(selected) ? selected : []).forEach(item => {
      if (!item || !item.name) return;
      const key = String(item.name).toLowerCase();
      const previous = byName.get(key) || {};
      byName.set(key, {
        ...previous,
        id: previous.id || `subject_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
        name: item.name,
        topics: Array.isArray(item.topics) ? item.topics : [],
        targetGrade: item.targetGrade || "",
        weeklyMinutes: Number.isFinite(item.weeklyMinutes) && item.weeklyMinutes >= 15 ? item.weeklyMinutes : null,
        examBoard: item.examBoard || ""
      });
    });
    return [...byName.values()];
  }

  function install(root) {
    const doc = root.document;
    const form = doc.getElementById("studyPlanForm");
    const settings = doc.getElementById("subjectSettings");
    if (!form || !settings || doc.getElementById("gcoDateSessionComposer")) return;

    const panel = doc.createElement("section");
    panel.id = "gcoDateSessionComposer";
    panel.className = "gco-date-session-composer";
    panel.innerHTML = `
      <div class="gco-date-composer-heading">
        <span class="gco-kicker">PLAN A REAL SESSION</span>
        <h2>Schedule a study session</h2>
        <p>Choose the subject, topic and exact time. ONTRACK checks for timetable clashes before saving.</p>
      </div>
      <div class="gco-date-composer-grid">
        <label>Subject<select id="gcoComposerSubject" data-gco-draft-field="composer-subject" required><option value="">Select a subject above first</option></select></label>
        <label class="gco-topic-entry">Topic or study task<input id="gcoComposerTopic" data-gco-draft-field="composer-topic" list="gcoComposerTopicOptions" maxlength="120" placeholder="Choose a subject, then enter a topic" required><datalist id="gcoComposerTopicOptions"></datalist></label>
        <label>Date<input id="gcoComposerDate" data-gco-draft-field="composer-date" type="date" required></label>
        <label>Start time<input id="gcoComposerStart" data-gco-draft-field="composer-start" type="time" value="17:00" required></label>
        <label>Duration<select id="gcoComposerDuration" data-gco-draft-field="composer-duration">${DURATIONS.map(value => `<option value="${value}"${value === 25 ? " selected" : ""}>${value} minutes</option>`).join("")}</select></label>
      </div>
      <div class="gco-date-composer-footer"><button id="gcoAddSession" class="btn" type="button">＋ Add session to timetable</button><p id="gcoComposerMessage" role="status" aria-live="polite"></p></div>
      <p class="gco-date-composer-note">Your existing timetable sessions are kept. A session is added only after its date, time and duration pass the conflict check.</p>
    `;

    // Keep the selected-subject/course controls as the source of truth, but move
    // the old weekly-window generator into an optional disclosure. This avoids
    // presenting two competing primary planning workflows during migration.
    const weeklyHeading = [...form.querySelectorAll(".planner-section-heading")]
      .find(node => (node.textContent || "").includes("When can you realistically study?"));
    const availability = form.querySelector(".availability-list");
    const options = form.querySelector(".planner-options-row");
    const submitRow = form.querySelector(".planner-submit-row");
    const divider = weeklyHeading && weeklyHeading.previousElementSibling && weeklyHeading.previousElementSibling.classList.contains("planner-divider")
      ? weeklyHeading.previousElementSibling : null;
    const legacy = doc.createElement("details");
    legacy.className = "gco-legacy-weekly-planner";
    legacy.innerHTML = `<summary>Use the older weekly availability planner</summary><p class="gco-legacy-weekly-note">This is retained for existing weekly planning patterns. New individual sessions should be added with the date-based planner above.</p>`;
    [divider, weeklyHeading, availability, options, submitRow].forEach(node => { if (node) legacy.appendChild(node); });
    settings.insertAdjacentElement("afterend", panel);
    panel.insertAdjacentElement("afterend", legacy);

    const subjectSelect = doc.getElementById("gcoComposerSubject");
    const topicInput = doc.getElementById("gcoComposerTopic");
    const topicList = doc.getElementById("gcoComposerTopicOptions");
    const dateInput = doc.getElementById("gcoComposerDate");
    const startInput = doc.getElementById("gcoComposerStart");
    const durationSelect = doc.getElementById("gcoComposerDuration");
    const message = doc.getElementById("gcoComposerMessage");
    let lastTopicSubject = "";

    function messageText(text, error = false) {
      message.textContent = text;
      message.classList.toggle("is-error", Boolean(error));
    }
    function readModel() {
      try {
        const value = JSON.parse(root.localStorage.getItem(MODEL_KEY) || "{}");
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
      } catch (_) { return {}; }
    }
    function selectedCards() {
      const selected = [...doc.querySelectorAll('#subjectChoices input[type="checkbox"]:checked')];
      return selected.map(input => {
        const name = input.value;
        const field = [...doc.querySelectorAll("[data-subject-topics]")].find(item => item.dataset.subjectTopics === name);
        const card = field && field.closest(".subject-setting-card");
        const board = card && [...card.querySelectorAll("[data-subject-board]")].find(item => item.dataset.subjectBoard === name);
        const grade = card && [...card.querySelectorAll("[data-subject-grade]")].find(item => item.dataset.subjectGrade === name);
        const weeklyMinutes = card && [...card.querySelectorAll("[data-subject-minutes]")].find(item => item.dataset.subjectMinutes === name);
        return {
          name,
          topics: parseTopics(field && field.value),
          topicsField: field,
          automatic: Boolean(field && field.readOnly),
          examBoard: board ? board.value : "",
          targetGrade: grade ? grade.value : "",
          weeklyMinutes: weeklyMinutes && weeklyMinutes.value ? Number(weeklyMinutes.value) : null
        };
      });
    }
    function refreshSubjectOptions(preferred = subjectSelect.value) {
      const values = selectedCards();
      subjectSelect.replaceChildren();
      const blank = doc.createElement("option"); blank.value = ""; blank.textContent = values.length ? "Choose subject" : "Select a subject above first";
      subjectSelect.appendChild(blank);
      values.forEach(item => {
        const option = doc.createElement("option"); option.value = item.name; option.textContent = item.name; subjectSelect.appendChild(option);
      });
      subjectSelect.value = values.some(item => item.name === preferred) ? preferred : (values[0] ? values[0].name : "");
      refreshTopicOptions();
    }
    function refreshTopicOptions() {
      const selected = selectedCards().find(item => item.name === subjectSelect.value);
      topicList.replaceChildren();
      if (selected) selected.topics.forEach(topic => {
        const option = doc.createElement("option"); option.value = topic; topicList.appendChild(option);
      });
      const subjectChanged = Boolean(selected && selected.name !== lastTopicSubject);
      if (selected && selected.automatic && selected.topics.length && (subjectChanged || !topicInput.value)) {
        topicInput.value = selected.topics[0];
      } else if (selected && subjectChanged && !selected.automatic &&
        !selected.topics.includes(topicInput.value)) {
        topicInput.value = selected.topics[0] || "";
      }
      lastTopicSubject = selected ? selected.name : "";
      topicInput.setAttribute("aria-label", selected ? `Topic or study task for ${selected.name}` : "Topic or study task");
      validateTopicInput(false);
    }
    function validateTopicInput(showEmpty = false) {
      const selected = selectedCards().find(item => item.name === subjectSelect.value);
      const topic = topicInput.value.trim();
      let error = "";
      if (!topic) {
        if (showEmpty) error = "Enter a specific topic or study task.";
      } else if (topic.length < 2) {
        error = "Enter at least 2 characters so the session has a clear focus.";
      } else if (/[<>\u0000-\u001f]/.test(topic)) {
        error = "Remove unsupported characters from the topic.";
      } else if (selected && selected.automatic && !selected.topics.includes(topic)) {
        error = "Choose one of the supplied curriculum checkpoints for this automatic course.";
      }
      topicInput.setAttribute("aria-invalid", error ? "true" : "false");
      if (error) messageText(error, true);
      else if (message.classList.contains("is-error")) messageText("");
      return !error;
    }
    function previewScheduleValidation() {
      const selected = selectedCards().find(item => item.name === subjectSelect.value);
      if (!selected || !topicInput.value.trim() || !dateInput.value || !startInput.value || !durationSelect.value) return;
      if (!validateTopicInput(false)) return;
      let candidate;
      try {
        candidate = createSession({
          subject: selected.name, topic: topicInput.value, date: dateInput.value,
          start: startInput.value, duration: durationSelect.value, examBoard: selected.examBoard
        }, new Date());
      } catch (error) { messageText(error.message, true); return; }
      const conflict = sessionConflicts(readModel().sessions || [], candidate.date, candidate.day, candidate.startMinutes, candidate.durationMinutes);
      if (conflict) {
        const title = conflict.title || `${conflict.subject || "Existing block"} — ${conflict.topic || "Scheduled time"}`;
        const time = `${String(Math.floor(conflict.startMinutes / 60)).padStart(2, "0")}:${String(conflict.startMinutes % 60).padStart(2, "0")}`;
        messageText(`Time conflict: ${title} already occupies this date from ${time} for ${conflict.durationMinutes} minutes. Choose another time or date.`, true);
      } else if (!message.classList.contains("is-error")) {
        messageText("No timetable conflict detected.");
      }
    }
    function asLocalDate(date = new Date()) {
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      return local.toISOString().slice(0, 10);
    }
    function syncLegacySubjectData(model, items) {
      model.subjects = mergeSubjects(model.subjects, items);
    }
    function addSession() {
      messageText("");
      const selected = selectedCards();
      const subject = selected.find(item => item.name === subjectSelect.value);
      if (!selected.length || !subject) return messageText("Select a subject in the course list first, then choose it here.", true);
      const topic = topicInput.value.trim();
      if (!validateTopicInput(true)) return;
      if (subject.automatic && !subject.topics.includes(topic)) {
        return messageText("Choose one of the supplied curriculum checkpoints for this automatic course.", true);
      }
      const model = readModel();
      if (!model || !Array.isArray(model.sessions)) model.sessions = Array.isArray(model.sessions) ? model.sessions : [];
      const now = new Date();
      let session;
      try {
        session = createSession({
          subject: subject.name, topic, date: dateInput.value, start: startInput.value,
          duration: durationSelect.value, examBoard: subject.examBoard
        }, now);
      } catch (error) { return messageText(error.message, true); }
      const conflict = sessionConflicts(model.sessions, session.date, session.day, session.startMinutes, session.durationMinutes);
      if (conflict) {
        const conflictTitle = conflict.title || `${conflict.subject || "Existing block"} — ${conflict.topic || "Scheduled time"}`;
        const conflictTime = `${String(Math.floor(conflict.startMinutes / 60)).padStart(2, "0")}:${String(conflict.startMinutes % 60).padStart(2, "0")}`;
        return messageText(`Time conflict: ${conflictTitle} already occupies this date from ${conflictTime} for ${conflict.durationMinutes} minutes. Choose another time or date. Nothing was added.`, true);
      }
      syncLegacySubjectData(model, selected);
      model.sessions.push(session);
      model.version = Math.max(2, Number(model.version) || 2);
      model.updatedAt = now.toISOString();
      try {
        root.localStorage.setItem(MODEL_KEY, JSON.stringify(model));
      } catch (error) {
        return messageText("The session could not be saved. Your existing timetable has not been changed. Check browser storage space.", true);
      }
      root.GCOPlannerDraft?.updateComposer?.({ subject: subject.name, topic, date: dateInput.value, start: startInput.value, duration: durationSelect.value });
      messageText(`Added: ${subject.name} — ${topic} · ${new Date(`${session.date}T12:00:00`).toLocaleDateString("en-GB")} · ${startInput.value} · ${session.durationMinutes} minutes. Refreshing the connected planner…`);
      root.setTimeout(() => root.location.reload(), 500);
    }

    const draft = root.GCOPlannerDraft && root.GCOPlannerDraft.read ? root.GCOPlannerDraft.read() : null;
    dateInput.value = draft && draft.composer && draft.composer.date ? draft.composer.date : asLocalDate();
    dateInput.min = asLocalDate();
    startInput.value = draft && draft.composer && draft.composer.start ? draft.composer.start : "17:00";
    durationSelect.value = draft && draft.composer && draft.composer.duration ? draft.composer.duration : "25";
    topicInput.value = draft && draft.composer ? draft.composer.topic || "" : "";
    lastTopicSubject = draft && draft.composer ? draft.composer.subject || "" : "";
    refreshSubjectOptions(draft && draft.composer ? draft.composer.subject : "");
    subjectSelect.addEventListener("change", () => {
      refreshTopicOptions();
      root.GCOPlannerDraft?.updateComposer?.({ subject: subjectSelect.value, topic: topicInput.value });
      previewScheduleValidation();
    });
    [topicInput, dateInput, startInput, durationSelect].forEach(field => {
      field.addEventListener("input", () => {
        root.GCOPlannerDraft?.updateComposer?.({
          subject: subjectSelect.value, topic: topicInput.value, date: dateInput.value,
          start: startInput.value, duration: durationSelect.value
        });
        if (field === topicInput) validateTopicInput(false);
        previewScheduleValidation();
      });
      field.addEventListener("change", () => {
        root.GCOPlannerDraft?.updateComposer?.({
          subject: subjectSelect.value, topic: topicInput.value, date: dateInput.value,
          start: startInput.value, duration: durationSelect.value
        });
        if (field === topicInput) validateTopicInput(true);
        previewScheduleValidation();
      });
    });
    // The composer sits inside the legacy planner form. Prevent Enter in its
    // topic field from accidentally submitting the old weekly-plan form.
    topicInput.addEventListener("keydown", event => {
      if (event.key === "Enter") event.preventDefault();
    });
    doc.getElementById("gcoAddSession").addEventListener("click", addSession);
    doc.getElementById("subjectChoices")?.addEventListener("change", () => root.setTimeout(() => refreshSubjectOptions(), 0));
    settings.addEventListener("change", () => root.setTimeout(() => refreshSubjectOptions(), 0));
    if (dateInput.value && dateInput.value < asLocalDate()) dateInput.value = asLocalDate();
  }

  return Object.freeze({ isISODate, dateToDay, timeToMinutes, sessionConflicts, parseTopics, createSession, mergeSubjects, install });
});
