/* GCSE ONTRACK — coordinated user-feedback refinement layer.
 * Presentation and input enhancements only: existing planner, calendar,
 * timer, learning-evidence and resource records remain the source of truth.
 */
(() => {
  "use strict";
  if (window.__GCOFeedbackRefinementInstalled) return;
  window.__GCOFeedbackRefinementInstalled = true;

  const Core = window.GCOFeedbackRefinementCore;
  if (!Core) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const MODEL_KEY = "gcoStudyPlanner_v1";
  const RESOURCE_KEY = "resources";
  const EVIDENCE_KEY = "gcoLearningEvidence_v1";
  const PROGRESS_KEY = "progressData";
  let editingResourceId = "";
  const text = (node, value) => {
    if (!node) return;
    const next = String(value ?? "");
    // Avoid creating needless childList mutations when MutationObservers are
    // watching the same subtree. This keeps repeated enhancement passes stable.
    if (node.textContent !== next) node.textContent = next;
  };

  function readJson(key, fallback = null) {
    try { const value = localStorage.getItem(key); return value == null ? fallback : JSON.parse(value); }
    catch (_) { return fallback; }
  }
  function readModel() {
    const model = readJson(MODEL_KEY, null);
    return model && typeof model === "object" && !Array.isArray(model) && Array.isArray(model.sessions) ? model : null;
  }
  function writeModel(model) {
    const api = window.GCOCoordinatedRelease;
    if (api?.writeModel) return api.writeModel(model, localStorage);
    try { localStorage.setItem(MODEL_KEY, JSON.stringify(model)); return true; } catch (_) { return false; }
  }
  function readResources() {
    const values = readJson(RESOURCE_KEY, []);
    return Array.isArray(values) ? values : [];
  }
  function observe(selector, callback, timeout = 12000) {
    const found = $(selector);
    if (found) { callback(found); return; }
    const observer = new MutationObserver(() => {
      const node = $(selector);
      if (!node) return;
      observer.disconnect(); callback(node);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.setTimeout(() => observer.disconnect(), timeout);
  }

  /* ---------------------------------------------------------------
     Shared identity and homepage command centre
  ---------------------------------------------------------------- */
  function refineBrand() {
    const brand = $(".gco-main-nav .gco-brand-link");
    if (brand && !brand.querySelector(".gco-brand-lockup")) {
      brand.replaceChildren();
      const mark = document.createElement("img");
      mark.className = "gco-brand-mark";
      mark.src = "assets/gcse-ontrack-mark.png";
      mark.alt = "";
      mark.width = 52; mark.height = 52;
      const lockup = document.createElement("span"); lockup.className = "gco-brand-lockup";
      const name = document.createElement("strong"); name.textContent = "GCSE ONTRACK";
      const tagline = document.createElement("small"); tagline.textContent = "A clearer way to organise your GCSE study";
      lockup.append(name, tagline); brand.append(mark, lockup);
      brand.setAttribute("aria-label", "GCSE ONTRACK — A clearer way to organise your GCSE study");
    }
  }


  function renderWeekChart() {
    const section = $(".gco-progress-overview");
    const model = readModel();
    if (!section || !model) return;
    let chart = $("#gcoHomeWeekChart", section);
    if (!chart) {
      chart = document.createElement("div"); chart.id = "gcoHomeWeekChart"; chart.className = "gco-home-week-chart";
      $("#gcoWeekProgressText", section)?.insertAdjacentElement("afterend", chart);
    }
    const today = new Date();
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const days = [];
    for (let index = 0; index < 7; index += 1) {
      const date = new Date(monday); date.setDate(monday.getDate() + index);
      const iso = Core.localISO(date);
      const totals = { planned: 0, completed: 0, attention: 0 };
      model.sessions.forEach(session => {
        if (!session || session.kind === "break") return;
        if (session.status === "completed") {
          const stamp = session.completedAt ? new Date(session.completedAt) : Core.validDate(session.date);
          if (stamp && !Number.isNaN(stamp.getTime()) && Core.localISO(stamp) === iso) totals.completed += 1;
          return;
        }
        if (session.status === "missed") {
          const stamp = session.statusChangedAt ? new Date(session.statusChangedAt) : Core.validDate(session.date);
          if (stamp && !Number.isNaN(stamp.getTime()) && Core.localISO(stamp) === iso) totals.attention += 1;
          return;
        }
        if (session.status === "planned") {
          const occurrence = Core.nextOccurrence(session, today);
          if (!occurrence || Core.localISO(occurrence.date) !== iso) return;
          totals[occurrence.status === "overdue" ? "attention" : "planned"] += 1;
        }
      });
      days.push({ label: date.toLocaleDateString("en-GB", { weekday: "short" }), ...totals });
    }
    const max = Math.max(1, ...days.map(day => day.planned + day.completed + day.attention));
    chart.replaceChildren();
    const title = document.createElement("strong"); title.className = "gco-chart-heading"; title.textContent = "Sessions across the week";
    const bars = document.createElement("div"); bars.className = "gco-home-week-bars";
    days.forEach(day => {
      const column = document.createElement("div"); column.className = "gco-home-week-column";
      const total = day.planned + day.completed + day.attention;
      const count = document.createElement("span"); count.className = "gco-home-week-count"; count.textContent = String(total);
      const bar = document.createElement("div"); bar.className = "gco-home-week-bar";
      const achieved = document.createElement("span"); achieved.className = "is-completed"; achieved.style.height = `${day.completed / max * 100}%`;
      const outstanding = document.createElement("span"); outstanding.className = "is-planned"; outstanding.style.height = `${day.planned / max * 100}%`;
      const attention = document.createElement("span"); attention.className = "is-missed"; attention.style.height = `${day.attention / max * 100}%`;
      bar.append(achieved, outstanding, attention);
      const label = document.createElement("span"); label.className = "gco-home-week-day"; label.textContent = day.label;
      column.append(count, bar, label); bars.appendChild(column);
    });
    const key = document.createElement("div"); key.className = "gco-home-week-legend";
    [["is-completed", "Completed"], ["is-planned", "Planned"], ["is-missed", "Missed / overdue"]].forEach(([kind, label]) => {
      const item = document.createElement("span"); item.className = "gco-home-week-legend-item";
      const swatch = document.createElement("i"); swatch.className = kind;
      const name = document.createElement("span"); name.textContent = label; item.append(swatch, name); key.appendChild(item);
    });
    chart.append(title, bars, key);
  }

  function applyHomeNextAction() {
    const model = readModel();
    const title = $("#gcoNextTitle"), detail = $("#gcoNextDetail"), status = $("#gcoHomeStatus"), actionLink = $("#gcoNextAction");
    if (!title || !detail || !status || !actionLink) return;
    if (!model) {
      text(status, "PLAN YOUR NEXT STEP");
      text(title, "Your saved plan needs attention");
      text(detail, "ONTRACK could not read your saved timetable safely. Your existing records have not been changed.");
      actionLink.href = "progress.html"; text(actionLink, "Review your progress records →");
      delete actionLink.dataset.sessionId;
      return;
    }
    const next = Core.pickHomepageAction(model.sessions, new Date(), 30);
    if (!next || next.mode === "empty" || !next.session) {
      text(status, "PLAN YOUR NEXT STEP");
      text(title, "No upcoming sessions planned");
      text(detail, "Choose your subjects and add the dates and times that suit you.");
      actionLink.href = "plan.html"; text(actionLink, "Plan my next session →");
      delete actionLink.dataset.sessionId;
      return;
    }
    const session = next.session;
    const date = next.date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    const time = `${String(Math.floor(next.startMinutes / 60)).padStart(2, "0")}:${String(next.startMinutes % 60).padStart(2, "0")}`;
    const duration = Math.max(5, Number(session.durationMinutes) || 25);
    text(status, next.mode === "attention" ? (next.status === "missed" ? "MISSED SESSION TO REVIEW" : "OVERDUE SESSION TO REVIEW") : "PLAN YOUR NEXT STEP");
    text(title, `${session.subject || "Study"}${session.subject ? " — " : ""}${session.topic || session.title || "Study session"}`);
    const timing = next.mode === "attention" ? `${date} · ${time} · ${duration} min · Review or reschedule this session.` : `${next.minutesUntil <= 0 ? "Starting now" : `In ${next.minutesUntil} min`} · ${date} · ${time} · ${duration} min`;
    text(detail, timing);
    actionLink.href = `timetable.html?session=${encodeURIComponent(session.id)}`;
    text(actionLink, next.mode === "attention" ? "Review this session →" : "Open this session →");
    actionLink.dataset.sessionId = String(session.id);
  }


  function refreshHomeSummary() {
    const now = new Date();
    const model = readModel();
    const sessionsNeedingAttention = (model?.sessions || [])
      .map(session => Core.nextOccurrence(session, now))
      .filter(item => item && item.status !== "planned").length;
    const attentionMetric = $("#gcoWeekAttentionCount");
    if (attentionMetric) {
      text(attentionMetric, sessionsNeedingAttention);
      const label = attentionMetric.parentElement?.querySelector("span");
      if (label) text(label, "Sessions needing attention");
    }

    const stored = readJson(PROGRESS_KEY, []);
    const record = Array.isArray(stored) ? stored[0] : stored;
    const entries = Array.isArray(record?.studyActivity?.entries) ? record.studyActivity.entries : [];
    const daily = window.GCOStudyActivityCore?.sumDaily
      ? window.GCOStudyActivityCore.sumDaily(entries)
      : entries.reduce((totals, entry) => {
        Object.entries(entry.dailySeconds || {}).forEach(([date, seconds]) => { totals[date] = (totals[date] || 0) + Math.max(0, Number(seconds) || 0); });
        return totals;
      }, {});
    const activityCore = window.GCOStudyActivityCore;
    const weekSeconds = activityCore?.weekSeconds ? activityCore.weekSeconds(daily, now) : 0;
    const focusMetric = $("#gcoMetricMinutes");
    if (focusMetric) {
      text(focusMetric, formatMinutes(weekSeconds));
      const label = focusMetric.parentElement?.querySelector("span");
      if (label) text(label, "Tracked focus time this week");
    }
  }

  function installHome() {
    if (!$("#gcoHomeDashboard")) return;
    $("#gcoHomeContext")?.remove();
    $(".gco-home-trust")?.remove();
    const heroIntro = $(".gco-home-welcome > p");
    if (heroIntro) text(heroIntro, "Plan your study sessions, manage your timetable and track meaningful progress in one place.");
    const weekHead = $(".gco-progress-overview .gco-section-head p");
    if (weekHead) text(weekHead, "A clear view of sessions planned, achieved and still needing attention.");
    const shortcuts = $$(".gco-shortcut");
    const timetableCard = shortcuts.find(card => /Manage timetable/.test(card.textContent || ""));
    if (timetableCard) timetableCard.querySelector("span:last-child")?.replaceChildren(document.createTextNode("Move sessions, adjust durations and open linked resources."));
    const progressCard = shortcuts.find(card => /Review progress/.test(card.textContent || ""));
    if (progressCard) progressCard.querySelector("span:last-child")?.replaceChildren(document.createTextNode("Review tracked study time, achieved sessions and topic evidence."));
    const title = $("#gcoHomeStatus"); if (title) text(title, "PLAN YOUR NEXT STEP");
    // The primary action follows the explicit 30-minute handover: missed or
    // overdue work stays primary until the next session is within 30 minutes.
    applyHomeNextAction(); renderWeekChart(); refreshHomeSummary();
    window.setInterval(() => { applyHomeNextAction(); renderWeekChart(); refreshHomeSummary(); }, 30000);
    window.addEventListener("storage", event => { if (!event.key || [MODEL_KEY, RESOURCE_KEY, PROGRESS_KEY].includes(event.key)) { applyHomeNextAction(); renderWeekChart(); refreshHomeSummary(); } });
    window.addEventListener("gco:plan-updated", () => { applyHomeNextAction(); renderWeekChart(); refreshHomeSummary(); });
    window.addEventListener("pageshow", () => { applyHomeNextAction(); renderWeekChart(); refreshHomeSummary(); });
  }

  /* ---------------------------------------------------------------
     Planner: one setup workspace, qualified topic menus and safe labels
  ---------------------------------------------------------------- */
  const courseDetails = new Map();
  const courseSelects = new WeakMap();
  function dispatchFieldUpdates(field) {
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function prefsForCard(card) {
    const subject = card.dataset.subject;
    const model = readJson(MODEL_KEY, {}) || {};
    const stored = window.GCOCoursePlanner?.normalisePrefs(model.autoCoursePlanner || {});
    const read = name => $( `[data-field="${name}"]`, card)?.value || "";
    const tiers = { ...(stored?.tiers || {}) };
    if (read("tier")) tiers[subject] = read("tier");
    const historyOptions = { ...(stored?.historyOptions || {}) };
    ["period", "widerWorld", "thematic", "britishDepth"].forEach(key => { if (read(`history-${key}`)) historyOptions[key] = read(`history-${key}`); });
    const literatureTexts = { ...(stored?.literatureTexts || {}) };
    if (read("lit-shakespeare")) literatureTexts.shakespeare = read("lit-shakespeare");
    if (read("lit-novel")) literatureTexts.novel = read("lit-novel");
    if (read("lit-modern")) literatureTexts.modern = read("lit-modern");
    if (read("lit-poetry")) literatureTexts.poetry = read("lit-poetry");
    return {
      ...(stored || {}), tiers, historyOptions, literatureTexts,
      combinedScienceVariant: read("combinedScienceVariant") || stored?.combinedScienceVariant || "",
      itQualification: read("itQualification") || stored?.itQualification || ""
    };
  }
  function uniqueTopicEntries(entries) {
    const counts = new Map();
    return (Array.isArray(entries) ? entries : []).map(item => {
      const base = item.label;
      const key = base.toLocaleLowerCase();
      const count = (counts.get(key) || 0) + 1;
      counts.set(key, count);
      if (count === 1) return item;
      const suffix = ` · ${count}`;
      const label = `${base.slice(0, Math.max(1, 120 - suffix.length))}${suffix}`;
      return { label, detail: item.detail };
    });
  }

  function mappedTopicsForCard(card) {
    const subject = card.dataset.subject;
    const board = $( '[data-field="board"]', card)?.value || "";
    const planner = window.GCOCoursePlanner;
    const release = window.GCOCoordinatedRelease;
    const course = planner?.courses?.[subject];
    if (!course) return { ok: false, message: `${subject} does not yet have a verified topic menu for this qualification.` };
    if (board !== course.board) return { ok: false, message: `Choose ${course.board} for the verified ${course.qualification} course map.` };
    const prefs = prefsForCard(card);
    const validation = planner.validateCourseSelection([subject], { [subject]: board }, prefs);
    if (validation) return { ok: false, message: validation };
    let topics = planner.buildTopicList(subject, prefs);
    if (release?.requiredPracticalsFor) topics = topics.concat(release.requiredPracticalsFor(subject, board, prefs));
    const year = $( '[data-field="historicYear"]', card)?.value || "";
    const site = $( '[data-field="historicSite"]', card)?.value || "";
    if (subject === "History" && year && site && release?.historyEnvironmentTopics) topics = topics.concat(release.historyEnvironmentTopics(year, site));
    const compact = uniqueTopicEntries(topics.map(raw => Core.compactCourseTopic(raw)).filter(item => item.label));
    return compact.length ? { ok: true, topics: compact } : { ok: false, message: `The verified ${subject} topic menu is not complete yet. ONTRACK will not invent topics.` };
  }

  function buildTopicPicker(card) {
    if (card.querySelector(".gco-topic-picker")) return;
    const area = $('[data-field="topics"]', card);
    const label = area?.closest(".gco-topic-field");
    if (!area || !label) return;
    label.hidden = true;

    const picker = document.createElement("div"); picker.className = "gco-topic-picker";
    const heading = document.createElement("div"); heading.className = "gco-topic-picker-head";
    const caption = document.createElement("strong"); caption.textContent = "Choose the topics for this subject";
    const count = document.createElement("span"); count.className = "gco-topic-picker-count"; count.textContent = "0 selected";
    heading.append(caption, count);

    const searchLabel = document.createElement("label"); searchLabel.className = "gco-topic-search-label";
    const searchCaption = document.createElement("span"); searchCaption.textContent = "Find a topic";
    const search = document.createElement("input"); search.type = "search"; search.placeholder = "Search this course's topic list"; search.setAttribute("aria-label", `Search ${card.dataset.subject} topics`);
    searchLabel.append(searchCaption, search); searchLabel.hidden = true;

    const menu = document.createElement("details"); menu.className = "gco-topic-dropdown";
    menu.addEventListener("toggle", () => { searchLabel.hidden = !menu.open; });
    const summary = document.createElement("summary"); summary.textContent = "Open topic list";
    const list = document.createElement("div"); list.className = "gco-topic-check-list";
    menu.append(summary, list);
    const help = document.createElement("p"); help.className = "gco-topic-picker-help"; help.textContent = "Tick each topic you want included. You can select multiple topics without typing them.";
    const status = document.createElement("p"); status.className = "gco-topic-picker-status"; status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    picker.append(heading, searchLabel, menu, help, status); label.insertAdjacentElement("afterend", picker);

    const state = { entries: [], selected: new Set() };
    courseSelects.set(card, state);

    function updateCount() {
      const amount = state.selected.size;
      count.textContent = `${amount} selected`;
      summary.textContent = amount ? `Choose topics · ${amount} selected` : "Open topic list";
      if (picker.dataset.available === "true" && $("input[data-field='topicMode']:checked", card)?.value === "specific") {
        status.textContent = amount
          ? `${amount} topic${amount === 1 ? "" : "s"} selected from ${state.entries.length} verified options.`
          : "Choose at least one topic from this subject's verified course list.";
        status.classList.toggle("is-error", amount === 0);
      }
    }
    function writeSelection() {
      const selected = state.entries.filter(item => state.selected.has(item.label.toLowerCase())).map(item => item.label);
      area.value = selected.join("\n");
      area.dataset.topicTouched = "true";
      dispatchFieldUpdates(area);
      updateCount();
    }
    function refreshOptions() {
      const result = mappedTopicsForCard(card);
      list.replaceChildren();
      state.entries = result.ok ? result.topics : [];
      if (result.ok) result.topics.forEach(item => courseDetails.set(`${card.dataset.subject.toLowerCase()}|${item.label.toLowerCase()}`, item.detail));
      const previouslySaved = String(area.value || "").split(/[;\n]+/).map(value => value.trim().toLowerCase()).filter(Boolean);
      const saved = new Set(state.selected);
      if (result.ok) result.topics.forEach(item => {
        if (previouslySaved.includes(item.label.toLowerCase()) || previouslySaved.includes(item.detail.toLowerCase())) saved.add(item.label.toLowerCase());
      });
      if (!result.ok) {
        picker.dataset.available = "false";
        status.textContent = `${result.message} Enter only the exact topic wording from your teacher or official specification in the manual field below.`;
        status.classList.add("is-error");
        menu.hidden = true; searchLabel.hidden = true; search.disabled = true; state.selected = new Set(); updateCount(); return;
      }
      picker.dataset.available = "true";
      menu.hidden = false; search.disabled = false; searchLabel.hidden = !menu.open;
      status.textContent = `${result.topics.length} options from the verified course map.`; status.classList.remove("is-error");
      const filter = search.value.trim().toLowerCase();
      const visible = result.topics.filter(item => !filter || `${item.label} ${item.detail}`.toLowerCase().includes(filter));
      if (!visible.length) {
        const empty = document.createElement("p"); empty.className = "gco-topic-no-results"; empty.textContent = "No topics match that search."; list.appendChild(empty);
      }
      visible.forEach(item => {
        const choice = document.createElement("label"); choice.className = "gco-topic-check";
        const checkbox = document.createElement("input"); checkbox.type = "checkbox"; checkbox.checked = saved.has(item.label.toLowerCase());
        const name = document.createElement("span"); name.textContent = item.label; name.title = item.detail;
        choice.append(checkbox, name);
        checkbox.addEventListener("change", () => {
          const key = item.label.toLowerCase();
          if (checkbox.checked) state.selected.add(key); else state.selected.delete(key);
          writeSelection();
        });
        list.appendChild(choice);
      });
      state.selected = new Set([...saved].filter(value => result.topics.some(topic => topic.label.toLowerCase() === value)));
      const normalisedSelection = state.entries.filter(item => state.selected.has(item.label.toLowerCase())).map(item => item.label);
      const normalisedText = normalisedSelection.join("\n");
      if (area.value !== normalisedText) {
        area.value = normalisedText;
        area.dataset.topicTouched = "true";
        dispatchFieldUpdates(area);
      }
      updateCount();
    }
    search.addEventListener("input", refreshOptions);
    card.addEventListener("change", event => {
      if (event.target.matches('[data-field="topicMode"],[data-field="board"],[data-field="tier"],[data-field="combinedScienceVariant"],[data-field^="history-"],[data-field^="lit-"],[data-field="historicYear"],[data-field="historicSite"],[data-field="itQualification"]')) refreshOptions();
    });
    refreshOptions();
    const mode = $("input[data-field='topicMode']:checked", card)?.value || "whole";
    picker.hidden = mode !== "specific";
  }

  function installPlanner(panel) {
    if (panel.dataset.gcoFeedbackInstalled === "true") return;
    panel.dataset.gcoFeedbackInstalled = "true";
    const form = $("#gcoCoordinatedForm", panel);
    const steps = $$("#gcoCoordinatedForm > .gco-planner-step", panel);
    if (!form || !steps.length) return;

    const setupBox = document.createElement("section");
    setupBox.className = "gco-plan-builder-box";
    setupBox.setAttribute("aria-label", "Subject-by-subject study planner");
    const setupHeading = document.createElement("div"); setupHeading.className = "gco-plan-builder-heading";
    const setupTitle = document.createElement("h3"); setupTitle.textContent = "Build your study plan";
    const setupCopy = document.createElement("p"); setupCopy.textContent = "Choose your subjects. Each subject has its own course settings, topic choices, study purpose and schedule.";
    setupHeading.append(setupTitle, setupCopy); setupBox.appendChild(setupHeading);
    steps.forEach(step => setupBox.appendChild(step));
    form.insertBefore(setupBox, form.firstChild);

    const subjectsStep = steps[0];
    const subjectHeading = $("h3", subjectsStep);
    if (subjectHeading) text(subjectHeading, "1. Select your subjects");
    const subjectIntro = $("p", subjectsStep);
    if (subjectIntro) text(subjectIntro, "Select one or more subjects. Open each subject tab to configure it independently.");

    const replacement = $("#gcoReplaceFuture", panel);
    if (replacement) replacement.checked = true;
    const settingsHost = $("#gcoCourseSettings", panel);
    const enhanceCards = () => $$(".gco-course-card", settingsHost || panel).forEach(buildTopicPicker);
    enhanceCards();

    function updateSubjectControls() {
      $$(".gco-course-card", panel).forEach(card => {
        const topicMode = $("input[data-field='topicMode']:checked", card)?.value || "whole";
        const purpose = $("input[data-field='planMode']:checked", card)?.value || "weekly";
        const picker = $(".gco-topic-picker", card);
        const topicField = $(".gco-topic-field", card);
        const hasVerifiedMenu = picker?.dataset.available === "true";
        const display = Core.topicPickerDisplayState(topicMode, hasVerifiedMenu);
        if (picker) picker.hidden = !display.pickerVisible;
        if (topicField) {
          topicField.hidden = !display.manualInputVisible;
          const caption = $("span", topicField);
          if (caption && display.manualFallback) text(caption, "Specific topics (manual entry — no verified menu for this course)");
        }
        const examField = $("[data-exam-date-field]", card);
        if (examField) examField.hidden = purpose !== "exam";
        if (topicMode === "specific" && !hasVerifiedMenu) {
          const area = $( '[data-field="topics"]', card);
          if (area && area.dataset.topicTouched === "true") validateTopicField(area, false);
        }
      });
    }
    function enhanceAfterRender() {
      enhanceCards();
      updateSubjectControls();
    }
    if (settingsHost && window.MutationObserver) {
      const observer = new MutationObserver(records => {
        const subjectCardsAdded = records.some(record => [...record.addedNodes].some(node =>
          node.nodeType === Node.ELEMENT_NODE &&
          (node.matches?.(".gco-course-card") || node.querySelector?.(".gco-course-card"))
        ));
        if (subjectCardsAdded) enhanceAfterRender();
      });
      observer.observe(settingsHost, { childList: true, subtree: true });
    }
    settingsHost?.addEventListener("change", event => {
      if (event.target?.matches?.('[data-field="topicMode"],[data-field="planMode"]')) updateSubjectControls();
    });
    updateSubjectControls();

    // The session model limits each session topic label to 120 characters.
    // Convert long verified course checkpoints to safe labels only for the
    // preview-generation handoff, then restore the student's saved tab state.
    function prepareWholeCourse(event) {
      const cards = $$(".gco-course-card", panel).filter(card =>
        $$("#gcoSubjectChoices input:checked", panel).some(input => input.value === card.dataset.subject)
      );
      const changed = [];
      let failed = null;
      cards.forEach(card => {
        const modeInput = $("input[data-field='topicMode']:checked", card);
        const mode = modeInput?.value || "whole";
        if (mode !== "whole") return;
        const area = $('[data-field="topics"]', card);
        const result = mappedTopicsForCard(card);
        if (!result.ok) { failed = { card, message: result.message }; return; }
        const fullValue = area?.value || "";
        const labels = uniqueTopicEntries(result.topics).map(item => item.label);
        result.topics.forEach(item => {
          if (item?.label) courseDetails.set(`${card.dataset.subject.toLowerCase()}|${item.label.toLowerCase()}`, item.detail || item.label);
        });
        changed.push({ card, area, modeInput, fullValue, mode });
        if (area) { area.value = labels.join("\n"); area.dataset.topicTouched = "true"; }
        const specific = $("input[data-field='topicMode'][value='specific']", card);
        if (specific) specific.checked = true;
      });
      if (failed) {
        changed.forEach(item => {
          if (item.area) item.area.value = item.fullValue;
          if (item.modeInput) item.modeInput.checked = true;
        });
        event.preventDefault(); event.stopImmediatePropagation();
        const status = $("#gcoPlannerMessage", panel); text(status, failed.message); status?.classList.add("is-error");
        failed.card.classList.add("has-course-error");
        const tab = $(`[data-subject-tab='${String(failed.card.dataset.subject).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}']`, panel);
        tab?.click();
        failed.card.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (!changed.length) return;
      window.setTimeout(() => {
        changed.forEach(item => {
          if (item.area) item.area.value = item.fullValue;
          const original = $("input[data-field='topicMode'][value='whole']", item.card);
          if (original) {
            original.checked = true;
            original.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });
        updateSubjectControls();
      }, 0);
    }
    window.addEventListener("submit", event => { if (event.target === form) prepareWholeCourse(event); }, true);

    window.addEventListener("gco:plan-updated", () => {
      const model = readModel(); if (!model) return;
      let changed = false;
      model.sessions.forEach(session => {
        if (!session || session.kind === "break") return;
        const detail = courseDetails.get(`${String(session.subject || "").toLowerCase()}|${String(session.topic || "").toLowerCase()}`);
        if (detail && session.topicDetail !== detail) { session.topicDetail = detail; changed = true; }
      });
      if (changed) writeModel(model);
    });

    // Make any planner error actionable by highlighting the relevant subject
    // tab and, for scheduling errors, its own date/time row.
    const formMessage = $("#gcoPlannerMessage", panel);
    const observer = new MutationObserver(() => {
      const error = formMessage?.classList.contains("is-error");
      panel.classList.toggle("has-form-error", Boolean(error));
      $$(".gco-course-card", panel).forEach(card => card.classList.remove("has-course-error"));
      $$(".gco-slot-row", panel).forEach(row => { row.classList.remove("has-slot-error"); row.querySelectorAll("input,select").forEach(field => field.removeAttribute("aria-invalid")); });
      if (!error) return;
      const messageText = (formMessage.textContent || "").toLowerCase();
      const subjectPrefix = messageText.match(/^([^:]{2,60}):/);
      const selectedCards = $$(".gco-course-card", panel).filter(card =>
        $$("#gcoSubjectChoices input:checked", panel).some(input => input.value === card.dataset.subject)
      );
      const matchedCard = subjectPrefix
        ? selectedCards.find(card => card.dataset.subject.toLowerCase() === subjectPrefix[1].trim().toLowerCase())
        : null;
      const targetCards = matchedCard ? [matchedCard] : selectedCards;
      targetCards.forEach(card => {
        if (/study slot|selected slots overlap|overlap on|time conflict|conflict|overlap/.test(messageText)) {
          const rows = $$(".gco-slot-row", card);
          const dateMatch = messageText.match(/(?:overlap on|time conflict on) (\d{4}-\d{2}-\d{2})/);
          let affected = dateMatch ? rows.filter(row => row.querySelector('[data-slot-field="date"]')?.value === dateMatch[1]) : [];
          if (!affected.length && rows.length) affected = [rows[0]];
          affected.forEach(target => { target.classList.add("has-slot-error"); target.querySelectorAll("input,select").forEach(field => field.setAttribute("aria-invalid", "true")); });
        } else card.classList.add("has-course-error");
      });
      if (matchedCard) {
        const tabKey = String(matchedCard.dataset.subject).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        $(`[data-subject-tab='${tabKey}']`, panel)?.click();
      }
    });
    if (formMessage) observer.observe(formMessage, { childList: true, characterData: true, attributes: true, subtree: true });
  }

  /* ---------------------------------------------------------------
     Timetable: calendar-first view and contextual session drawer
  ---------------------------------------------------------------- */
  let activeCalendarSessionId = "";
  let activeTimerObserver = null;
  function sessionLineage(session) {
    return new Set([session?.id, session?.rescheduledFromId, ...(Array.isArray(session?.rescheduledFromIds) ? session.rescheduledFromIds : [])].map(String).filter(Boolean));
  }
  function resourcesForSession(session) {
    const ids = sessionLineage(session);
    return readResources().filter(resource => resource && !resource.deleted && !resource.archived && Array.isArray(resource.linkedSessionIds) && resource.linkedSessionIds.some(id => ids.has(String(id))));
  }

  function renderRecommendedResources(host, session) {
    const section = document.createElement("section"); section.className = "gco-drawer-recommended-resources";
    const heading = document.createElement("h4"); heading.textContent = "Recommended for this topic";
    section.appendChild(heading);
    let data = null;
    try { data = window.GCOTopicResourceCatalog?.getForSession?.(session) || null; } catch (_) { data = null; }
    const items = Array.isArray(data?.items) ? data.items.slice(0, 3) : [];
    if (!items.length) {
      const empty = document.createElement("p"); empty.textContent = "No verified recommendation is mapped for this exact subject and topic yet. Your saved links are still available below."; section.appendChild(empty);
      host.appendChild(section); return;
    }
    const list = document.createElement("div"); list.className = "gco-drawer-resource-list";
    items.forEach(item => {
      let url = "";
      try { const parsed = new URL(String(item.url || "")); if (["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password) url = parsed.href; } catch (_) { url = ""; }
      if (!url) return;
      const row = document.createElement("article"); row.className = "gco-drawer-recommended-item";
      const match = document.createElement("small"); match.className = "gco-drawer-resource-match"; match.textContent = `${item.match || "Topic resource"} · ${item.role || "Recommended resource"}`;
      const link = document.createElement("a"); link.className = "gco-drawer-resource"; link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer";
      const title = document.createElement("strong"); title.textContent = item.title || "Open recommended resource";
      link.appendChild(title);
      const description = document.createElement("p"); description.textContent = item.description || "Check that the resource matches your exact course and topic before using it.";
      row.append(match, link, description);
      if (typeof window.GCOTopicResourceCatalog?.saveToLibrary === "function" && typeof window.setCollection === "function" && typeof window.getCollection === "function") {
        const save = document.createElement("button"); save.type = "button"; save.className = "btn secondary small gco-drawer-save-resource"; save.textContent = "＋ Save to Resource Centre";
        save.addEventListener("click", () => window.GCOTopicResourceCatalog.saveToLibrary(item, session, save));
        row.appendChild(save);
      }
      list.appendChild(row);
    });
    if (list.childElementCount) section.appendChild(list);
    else { const empty = document.createElement("p"); empty.textContent = "No usable resource links were returned for this topic."; section.appendChild(empty); }
    const note = document.createElement("p"); note.className = "gco-drawer-resource-disclaimer"; note.textContent = "Check the exact qualification and topic. External provider content and access conditions can change."; section.appendChild(note);
    host.appendChild(section);
  }

  function renderDrawerResources(host, session) {
    const section = document.createElement("section"); section.className = "gco-drawer-resources";
    const heading = document.createElement("h4"); heading.textContent = "Linked resources";
    const resources = resourcesForSession(session);
    section.appendChild(heading);
    if (!resources.length) {
      const empty = document.createElement("p"); empty.textContent = "No resources linked to this session yet."; section.appendChild(empty);
    } else {
      const list = document.createElement("div"); list.className = "gco-drawer-resource-list";
      resources.forEach(resource => {
        const safeUrl = Core.normalizedResourceUrl(resource.url);
        if (!safeUrl) return;
        const row = document.createElement("a"); row.className = "gco-drawer-resource"; row.href = safeUrl; row.target = "_blank"; row.rel = "noopener noreferrer";
        const title = document.createElement("strong"); title.textContent = resource.title || "Saved resource";
        const detail = document.createElement("span"); detail.textContent = `${resource.subject || "General"}${resource.topic ? ` · ${resource.topic}` : ""} · ${resource.resourceType || "Resource"}`;
        row.append(title, detail); list.appendChild(row);
      }); section.appendChild(list);
    }
    const link = document.createElement("a"); link.href = "resources.html"; link.className = "gco-drawer-resource-centre"; link.textContent = "Manage resources →"; section.appendChild(link);
    host.appendChild(section);
  }

  function openSessionDrawer(sessionId) {
    const panel = $("#gcoCalendarPanel");
    activeTimerObserver?.disconnect(); activeTimerObserver = null;
    const model = readModel();
    const session = model?.sessions?.find(item => String(item.id) === String(sessionId));
    if (!panel || !session) return;
    activeCalendarSessionId = String(session.id);
    panel.closest(".gco-calendar-panel-wrap")?.classList.add("has-session-drawer");
    $$(".gco-calendar-event", panel).forEach(node => node.classList.toggle("is-selected", node.dataset.sessionId === activeCalendarSessionId));
    let drawer = $("#gcoSessionDrawer");
    if (!drawer) { drawer = document.createElement("aside"); drawer.id = "gcoSessionDrawer"; drawer.className = "gco-session-drawer"; drawer.setAttribute("aria-live", "polite"); panel.insertAdjacentElement("afterend", drawer); }
    drawer.replaceChildren();
    const header = document.createElement("div"); header.className = "gco-session-drawer-header";
    const copy = document.createElement("div");
    const kicker = document.createElement("span"); kicker.className = "gco-kicker"; kicker.textContent = session.status === "missed" ? "MISSED SESSION" : session.status === "completed" ? "COMPLETED SESSION" : "STUDY SESSION";
    const title = document.createElement("h3"); title.textContent = `${session.subject || "Study"} — ${session.topic || session.title || "Session"}`;
    const close = document.createElement("button"); close.type = "button"; close.className = "gco-drawer-close"; close.setAttribute("aria-label", "Close session details"); close.textContent = "×";
    close.addEventListener("click", () => { drawer.hidden = true; panel.closest(".gco-calendar-panel-wrap")?.classList.remove("has-session-drawer"); $$(".gco-calendar-event", panel).forEach(node => node.classList.remove("is-selected")); activeCalendarSessionId = ""; });
    copy.append(kicker, title); header.append(copy, close); drawer.appendChild(header);
    const detail = document.createElement("p"); detail.className = "gco-session-detail-summary";
    const dateText = session.date || session.nextOccurrenceDate || session.day || "";
    detail.textContent = `${dateText} · ${String(Math.floor((Number(session.startMinutes) || 0) / 60)).padStart(2, "0")}:${String((Number(session.startMinutes) || 0) % 60).padStart(2, "0")} · ${Number(session.durationMinutes) || 25} minutes · ${session.status || "planned"}`;
    drawer.appendChild(detail);
    const qualification = [session.qualification || session.courseName || "", session.examBoard || session.board || "", session.qualificationCode || session.specificationCode || ""].filter(Boolean).join(" · ");
    if (qualification) { const course = document.createElement("p"); course.className = "gco-session-topic-detail"; course.textContent = qualification; drawer.appendChild(course); }
    if (session.examDate) { const exam = document.createElement("p"); exam.className = "gco-session-topic-detail"; exam.textContent = `Target exam: ${session.examDate}`; drawer.appendChild(exam); }
    if (session.topicDetail) { const explanation = document.createElement("p"); explanation.className = "gco-session-topic-detail"; explanation.textContent = session.topicDetail; drawer.appendChild(explanation); }
    renderRecommendedResources(drawer, session);

    if (session.status !== "completed") {
      const api = window.GCOCoordinatedRelease;
      const form = document.createElement("form"); form.className = "gco-session-drawer-form"; form.noValidate = true;
      const addField = (labelText, input) => { const label = document.createElement("label"); label.className = "gco-drawer-field"; const span = document.createElement("span"); span.textContent = labelText; label.append(span, input); form.appendChild(label); };
      let dateField = null, dayField = null;
      if (session.date) { dateField = document.createElement("input"); dateField.type = "date"; dateField.min = Core.localISO(new Date()); dateField.value = session.date; addField("Date", dateField); }
      else {
        dayField = document.createElement("select");
        [["Mon","Monday"],["Tue","Tuesday"],["Wed","Wednesday"],["Thu","Thursday"],["Fri","Friday"],["Sat","Saturday"],["Sun","Sunday"]].forEach(([value,label]) => { const option = document.createElement("option"); option.value = value; option.textContent = label; dayField.appendChild(option); });
        dayField.value = session.day; addField("Repeats on", dayField);
      }
      const timeField = document.createElement("input"); timeField.type = "time"; timeField.value = `${String(Math.floor((Number(session.startMinutes) || 0) / 60)).padStart(2,"0")}:${String((Number(session.startMinutes) || 0) % 60).padStart(2,"0")}`; addField("Start time", timeField);
      const durationField = document.createElement("select");
      [5,10,15,20,25,30,40,45,50,60,75,90,120,150,180,240].forEach(value => { const option = document.createElement("option"); option.value = String(value); option.textContent = `${value} minutes`; durationField.appendChild(option); });
      durationField.value = String(session.durationMinutes || 25); addField("Duration", durationField);
      const message = document.createElement("p"); message.className = "gco-drawer-message"; message.setAttribute("role", "status"); form.appendChild(message);
      const actions = document.createElement("div"); actions.className = "gco-drawer-actions";
      const save = document.createElement("button"); save.type = "submit"; save.className = "btn"; save.textContent = session.status === "missed" ? "Reschedule session" : "Save changes";
      const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "btn secondary"; cancel.textContent = "Cancel"; cancel.addEventListener("click", () => openSessionDrawer(sessionId));
      actions.append(save, cancel); form.appendChild(actions);
      form.addEventListener("submit", event => {
        event.preventDefault();
        const latest = readModel();
        if (!latest || !api?.prepareSessionEdit) { text(message, "The saved timetable could not be read safely. No change was made."); return; }
        const startParts = timeField.value.split(":").map(Number);
        const startMinutes = startParts.length === 2 ? startParts[0] * 60 + startParts[1] : -1;
        const result = api.prepareSessionEdit({ sessions: latest.sessions, sessionId: session.id, date: dateField?.value, day: dayField?.value, startMinutes, durationMinutes: Number(durationField.value), now: new Date() });
        if (!result.ok) {
          const messages = { conflict: "That time overlaps another session. Choose a different date or time.", "past-date": "Choose today or a future date.", "past-time": "Choose a start time that has not passed today.", "invalid-time-or-duration": "Check the start time and duration.", "invalid-date": "Choose a valid date.", "completed-session": "Completed study records cannot be edited.", "session-not-found": "This session is no longer in the timetable." };
          text(message, messages[result.reason] || "This change could not be saved."); message.classList.add("is-error"); return;
        }
        latest.sessions = result.sessions;
        if (!writeModel(latest)) { text(message, "Your browser could not save this change. The original record remains unchanged."); return; }
        window.GCOCalendar?.render?.();
        window.dispatchEvent(new Event("gco:plan-updated"));
        const savedId = result.session.id;
        // Rebuild the hidden session-card/timer layer from the committed model,
        // then reopen the edited occurrence (including a newly rescheduled ID).
        window.location.href = `timetable.html?session=${encodeURIComponent(savedId)}`;
      });
      drawer.appendChild(form);
    } else {
      const note = document.createElement("p"); note.className = "gco-session-topic-detail"; note.textContent = `Tracked focus: ${Math.round((Number(session.actualFocusSeconds) || 0) / 60)} minutes.`; drawer.appendChild(note);
    }
    const hiddenCard = $$("#weeklySchedule .timetable-session-card[data-session-id]").find(card => card.dataset.sessionId === String(session.id));
    const timerControl = hiddenCard?.querySelector(".gco-study-activity-button") || hiddenCard?.querySelector(".gco-study-activity-controls button");
    if (timerControl) {
      const timerRow = document.createElement("div"); timerRow.className = "gco-drawer-timer-row";
      const timerButton = document.createElement("button"); timerButton.type = "button"; timerButton.className = "btn gco-drawer-timer";
      const syncTimerLabel = () => { const label = timerControl.textContent || "Start study session"; if (timerButton.textContent !== label) timerButton.textContent = label; if (timerButton.disabled !== timerControl.disabled) timerButton.disabled = timerControl.disabled; };
      syncTimerLabel();
      timerButton.addEventListener("click", () => { timerControl.click(); window.setTimeout(syncTimerLabel, 100); });
      timerRow.appendChild(timerButton);
      const note = document.createElement("span"); note.textContent = "Tracked focus time updates Progress. The timer runs while ONTRACK stays open and visible."; timerRow.appendChild(note);
      drawer.appendChild(timerRow);
      if (window.MutationObserver) { activeTimerObserver = new MutationObserver(syncTimerLabel); activeTimerObserver.observe(timerControl, { childList: true, characterData: true, attributes: true, subtree: true }); }
    }
    renderDrawerResources(drawer, session);
    drawer.hidden = false;
    drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function refreshCalendarBlockLabels(panel = $("#gcoCalendarPanel")) {
    const model = readModel();
    if (!panel || !model) return;
    const sessions = new Map(model.sessions.map(session => [String(session.id), session]));
    $$(".gco-calendar-event", panel).forEach(card => {
      const session = sessions.get(String(card.dataset.sessionId || ""));
      const meta = $(".gco-calendar-event-meta", card);
      if (!session || !meta) return;
      const start = Math.max(0, Number(session.startMinutes) || 0);
      const time = `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`;
      const duration = Math.max(5, Number(session.durationMinutes) || 25);
      const value = `${time} · ${duration} min`;
      if (meta.textContent !== value) text(meta, value);
    });
  }

  function installTimetable() {
    if (!$("#timetablePage") || $("#gcoCalendarPanel")?.dataset.gcoFeedbackInstalled === "true") return;
    const panel = $("#gcoCalendarPanel"); if (!panel) return;
    panel.dataset.gcoFeedbackInstalled = "true";
    [".planner-view-switch", ".planner-summary", ".manual-session-panel", "footer"].forEach(selector => $(selector)?.remove());
    const legacySessionHost = $(".timetable-panel");
    if (legacySessionHost) { legacySessionHost.hidden = true; legacySessionHost.setAttribute("aria-hidden", "true"); legacySessionHost.dataset.gcoPreserveForTimers = "true"; }
    const header = $("#timetablePage");
    if (header) {
      const kicker = $(".gco-kicker", header); text(kicker, "YOUR STUDY SCHEDULE");
      const heading = $("h1", header); text(heading, "Timetable");
      const description = $("p", header); text(description, "Your schedule, in one calendar. Move blocks to change their dates or times, resize them to change duration, and select one for its full details and resources.");
    }
    const wrap = panel.closest(".gco-calendar-panel-wrap");
    if (wrap) {
      const heading = $(".section-heading", wrap); const h2 = $("h2", heading); text(h2, "Your calendar");
      const p = $("p", heading); text(p, "Select a session for its details and controls. Drag to reschedule; resize to adjust duration.");
      $("a.btn", heading)?.remove();
    }
    const help = $(".gco-calendar-help", panel); if (help) text(help, "Select a session for details and resources. Drag to move it; use the lower handle to adjust duration.");
    refreshCalendarBlockLabels(panel);
    if (window.MutationObserver) {
      const labelObserver = new MutationObserver(() => refreshCalendarBlockLabels(panel));
      labelObserver.observe(panel, { childList: true, subtree: true });
    }
    window.addEventListener("gco:plan-updated", () => refreshCalendarBlockLabels(panel));
    const requestedSession = new URLSearchParams(window.location.search).get("session");
    if (requestedSession) {
      let requestedHandled = false;
      let requestedObserver = null;
      const revealRequestedSession = () => {
        if (requestedHandled) return;
        const exists = $$(".gco-calendar-event", panel).some(node => node.dataset.sessionId === requestedSession);
        if (!exists) return;
        requestedHandled = true;
        requestedObserver?.disconnect();
        openSessionDrawer(requestedSession);
      };
      revealRequestedSession();
      if (!requestedHandled && window.MutationObserver) {
        requestedObserver = new MutationObserver(revealRequestedSession);
        requestedObserver.observe(panel, { childList: true, subtree: true });
        window.setTimeout(() => requestedObserver?.disconnect(), 12000);
      }
    }
    document.addEventListener("click", event => {
      const button = event.target?.closest?.(".gco-calendar-open, .gco-calendar-move-grip, .gco-calendar-resize-grip");
      if (!button) return;
      if (button.dataset.suppressClick === "1") return;
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      openSessionDrawer(button.closest(".gco-calendar-event")?.dataset.sessionId || "");
    }, true);
  }

  /* ---------------------------------------------------------------
     Progress: measured activity and learning evidence, charts only
  ---------------------------------------------------------------- */
  function formatMinutes(seconds) {
    const mins = Math.round(Math.max(0, Number(seconds) || 0) / 60);
    const hours = Math.floor(mins / 60), rest = mins % 60;
    return hours ? `${hours}h ${rest}m` : `${mins}m`;
  }
  function makeSvgDonut(values, total) {
    const colors = ["#b58a2d", "#477b62", "#3d8290", "#7966a8", "#9a6251", "#536b83"];
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 120 120"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Distribution chart");
    const background = document.createElementNS(svg.namespaceURI, "circle"); background.setAttribute("cx","60"); background.setAttribute("cy","60"); background.setAttribute("r","43"); background.setAttribute("fill","none"); background.setAttribute("stroke","#eee9df"); background.setAttribute("stroke-width","15"); svg.appendChild(background);
    const circumference = 2 * Math.PI * 43; let offset = 0;
    values.forEach((value, index) => {
      if (!value.value || !total) return;
      const circle = document.createElementNS(svg.namespaceURI, "circle");
      circle.setAttribute("cx","60"); circle.setAttribute("cy","60"); circle.setAttribute("r","43"); circle.setAttribute("fill","none");
      circle.setAttribute("stroke", colors[index % colors.length]); circle.setAttribute("stroke-width","15");
      circle.setAttribute("stroke-dasharray", `${circumference * value.value / total} ${circumference}`);
      circle.setAttribute("stroke-dashoffset", String(-offset)); circle.setAttribute("transform","rotate(-90 60 60)");
      svg.appendChild(circle); offset += circumference * value.value / total;
    });
    return svg;
  }
  function legend(values, formatter = value => String(value.value)) {
    const host = document.createElement("div"); host.className = "gco-chart-legend";
    const colors = ["#b58a2d", "#477b62", "#3d8290", "#7966a8", "#9a6251", "#536b83"];
    values.forEach((value, index) => {
      const row = document.createElement("div"); row.className = "gco-chart-legend-row";
      const dot = document.createElement("span"); dot.className = "gco-chart-dot"; dot.style.background = colors[index % colors.length];
      const label = document.createElement("span"); label.textContent = value.label;
      const amount = document.createElement("strong"); amount.textContent = formatter(value);
      row.append(dot, label, amount); host.appendChild(row);
    });
    return host;
  }
  function installProgress() {
    if (!$("#progressPage")) return;
    const header = $("#progressPage");
    text($("#progressPage p"), "Measured study time, achieved sessions and recorded topic evidence — kept separate so the figures remain meaningful.");
    [".grid.grid4", "#quickActions", ".grid.grid2", ".progress-next", "#workspaceBackups", "#progressBackups", "footer"].forEach(selector => $$(selector).forEach(node => node.remove()));
    $("#historyList")?.closest("section")?.remove();
    const mistake = $(".free-mistake-log");
    if (mistake) {
      const p = $("p.muted", mistake); if (p) text(p, "Record recurring errors and the correction to revisit. Entries stay connected to your own learning record.");
      $("#mistakeExport", mistake)?.remove(); $("#mistakeImport", mistake)?.remove(); $("#mistakeImportFile", mistake)?.remove();
      text($("h2", mistake), "Mistake & Fix Log");
    }

    function removeProgressExports() {
      [".free-mistake-log", "#gcoLearningEvidence", "#gcoStudyActivityDashboard"].forEach(selector => {
        const section = $(selector);
        if (!section) return;
        $$('button,a', section).filter(control => /export|import|backup/i.test(`${control.id} ${control.textContent || ""} ${control.getAttribute("aria-label") || ""}`)).forEach(control => control.remove());
        if (selector === ".free-mistake-log") $("#mistakeImportFile", section)?.remove();
      });
    }
    removeProgressExports();
    if (window.MutationObserver) {
      const progressRoot = $(".container") || document.body;
      const exportObserver = new MutationObserver(removeProgressExports);
      exportObserver.observe(progressRoot, { childList: true, subtree: true });
    }

    // The activity dashboard is injected by the existing timer module. Wait
    // for it before placing analytics so script load order cannot lose charts.
    observe("#gcoStudyActivityDashboard", dashboard => {
      $("#gcoExportStudyReport", dashboard)?.remove();
      const note = $(".gco-study-evidence-note", dashboard);
      if (note) text(note, "Tracked time and achieved sessions record study activity, not proof of learning. Topic understanding is shown separately only when an outcome or marked practice result is recorded.");
      const oldSubjects = $(".gco-study-subject-head p", dashboard);
      if (oldSubjects) text(oldSubjects, "Measured time and topics worked on — not predicted grades.");
      const legacyEvidence = $("#gcoLearningEvidence");
      if (legacyEvidence) $$("button", legacyEvidence).filter(button => /export|import/i.test(button.textContent || "") || /export|import/i.test(button.id)).forEach(button => button.remove());
      let charts = $("#gcoProgressVisuals");
      if (!charts) {
        charts = document.createElement("section"); charts.id = "gcoProgressVisuals"; charts.className = "gco-progress-visuals";
        charts.innerHTML = '<div class="gco-progress-visuals-head"><span class="gco-kicker">YOUR STUDY DATA</span><h2>Progress at a glance</h2><p>Updated from measured study sessions and topic evidence recorded in ONTRACK.</p></div><div class="gco-progress-chart-grid"><article class="gco-progress-chart-card"><h3>Daily focus time</h3><p>Last seven days</p><div id="gcoDailyFocusChart"></div></article><article class="gco-progress-chart-card"><h3>Focus time by subject</h3><p>Share of recorded focus time</p><div id="gcoSubjectFocusChart" class="gco-donut-layout"></div></article><article class="gco-progress-chart-card"><h3>Latest topic outcomes</h3><p>One current recorded outcome per subject and topic</p><div id="gcoEvidenceChart" class="gco-donut-layout"></div></article><article class="gco-progress-chart-card"><h3>Topic evidence by subject</h3><p>Latest recorded outcomes across each course</p><div id="gcoTopicProgressChart"></div></article><article class="gco-progress-chart-card"><h3>Recorded practice performance</h3><p>Weighted score from practice records that include marks</p><div id="gcoPracticeScoreChart"></div></article></div>';
        dashboard.insertAdjacentElement("afterend", charts);
      }
      function updateCharts() {
        const progress = readJson(PROGRESS_KEY, []);
        const data = Array.isArray(progress) ? progress[0] : progress;
        const entries = Array.isArray(data?.studyActivity?.entries) ? data.studyActivity.entries : [];
        const daily = {};
        entries.forEach(entry => Object.entries(entry.dailySeconds || {}).forEach(([date, seconds]) => { daily[date] = (daily[date] || 0) + Math.max(0, Number(seconds) || 0); }));
        const today = new Date(); const focusDays = [];
        for (let i = 6; i >= 0; i -= 1) { const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i); focusDays.push({ label: date.toLocaleDateString("en-GB", { weekday: "short" }), seconds: daily[Core.localISO(date)] || 0 }); }
        const host = $("#gcoDailyFocusChart");
        if (host) {
          host.replaceChildren(); const max = Math.max(60, ...focusDays.map(day => day.seconds));
          const bars = document.createElement("div"); bars.className = "gco-daily-focus-bars";
          focusDays.forEach(day => { const col = document.createElement("div"); col.className = "gco-daily-focus-column"; const amount = document.createElement("span"); amount.textContent = day.seconds ? formatMinutes(day.seconds) : "0m"; const bar = document.createElement("div"); bar.className = "gco-daily-focus-bar"; const fill = document.createElement("span"); fill.style.height = `${day.seconds / max * 100}%`; bar.appendChild(fill); const label = document.createElement("small"); label.textContent = day.label; col.append(amount, bar, label); bars.appendChild(col); }); host.appendChild(bars);
        }
        const subjectTotals = new Map();
        entries.forEach(entry => { const key = String(entry.subject || "Uncategorised"); subjectTotals.set(key, (subjectTotals.get(key) || 0) + Math.max(0, Number(entry.focusSeconds) || 0)); });
        const subjectValues = [...subjectTotals].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
        const subjectHost = $("#gcoSubjectFocusChart");
        if (subjectHost) {
          subjectHost.replaceChildren(); const total = subjectValues.reduce((sum, item) => sum + item.value, 0);
          if (!total) { const empty = document.createElement("p"); empty.className = "gco-chart-empty"; empty.textContent = "Subject focus data will appear after study sessions are timed."; subjectHost.appendChild(empty); }
          else subjectHost.append(makeSvgDonut(subjectValues, total), legend(subjectValues, item => formatMinutes(item.value)));
        }
        const recordStore = readJson(EVIDENCE_KEY, {}); const records = Array.isArray(recordStore?.records) ? recordStore.records : [];
        const latestEvidence = Core.latestTopicEvidence(records);
        const outcomeMap = new Map([["confident", "Understood"], ["practice", "Needs more practice"], ["fundamentals", "Needs fundamentals revisited"]]);
        const outcomes = [...outcomeMap].map(([value, label]) => ({ label, value: latestEvidence.filter(record => record.outcome === value).length })).filter(item => item.value > 0);
        const evidenceHost = $("#gcoEvidenceChart");
        if (evidenceHost) {
          evidenceHost.replaceChildren(); const total = outcomes.reduce((sum, item) => sum + item.value, 0);
          if (!total) { const empty = document.createElement("p"); empty.className = "gco-chart-empty"; empty.textContent = "Topic evidence will appear here after you record practice and learning outcomes."; evidenceHost.appendChild(empty); }
          else evidenceHost.append(makeSvgDonut(outcomes, total), legend(outcomes, item => String(item.value)));
        }

        const topicHost = $("#gcoTopicProgressChart");
        if (topicHost) {
          topicHost.replaceChildren();
          const bySubject = Core.aggregateTopicEvidence(latestEvidence);
          if (!bySubject.length) {
            const empty = document.createElement("p"); empty.className = "gco-chart-empty"; empty.textContent = "Subject-level topic evidence appears after you record outcomes for studied topics."; topicHost.appendChild(empty);
          } else {
            const rows = document.createElement("div"); rows.className = "gco-topic-progress-rows";
            bySubject.forEach(item => {
              const row = document.createElement("div"); row.className = "gco-topic-progress-row";
              const title = document.createElement("strong"); title.textContent = item.subject;
              const values = document.createElement("span"); values.className = "gco-topic-progress-counts"; values.textContent = `${item.confident} understood · ${item.practice} more practice · ${item.fundamentals} fundamentals`;
              const bar = document.createElement("div"); bar.className = "gco-topic-progress-stack"; bar.setAttribute("role", "img"); bar.setAttribute("aria-label", `${item.subject}: ${item.confident} understood, ${item.practice} needing more practice, ${item.fundamentals} needing fundamentals revisited`);
              [[item.confident, "is-understood"], [item.practice, "is-practice"], [item.fundamentals, "is-fundamentals"]].forEach(([count, className]) => {
                if (!count) return;
                const segment = document.createElement("span"); segment.className = className; segment.style.width = `${count / item.total * 100}%`; bar.appendChild(segment);
              });
              row.append(title, values, bar); rows.appendChild(row);
            });
            topicHost.appendChild(rows);
          }
        }

        const scoreHost = $("#gcoPracticeScoreChart");
        if (scoreHost) {
          scoreHost.replaceChildren();
          const scores = Core.practiceScoreBySubject(records);
          if (!scores.length) {
            const empty = document.createElement("p"); empty.className = "gco-chart-empty"; empty.textContent = "Record practice scores in Learning Evidence to see subject performance here."; scoreHost.appendChild(empty);
          } else {
            const rows = document.createElement("div"); rows.className = "gco-practice-score-rows";
            scores.forEach(value => {
              const row = document.createElement("div"); row.className = "gco-practice-score-row";
              const top = document.createElement("div"); top.className = "gco-practice-score-top";
              const name = document.createElement("strong"); name.textContent = value.subject;
              const figure = document.createElement("span"); figure.textContent = `${value.percent}% · ${value.score}/${value.maximum}`;
              top.append(name, figure);
              const bar = document.createElement("div"); bar.className = "gco-practice-score-bar";
              const fill = document.createElement("span"); fill.style.width = `${value.percent}%`; bar.appendChild(fill);
              row.append(top, bar); rows.appendChild(row);
            });
            scoreHost.appendChild(rows);
          }
        }
      }
      updateCharts();
      window.addEventListener("storage", event => { if (!event.key || [PROGRESS_KEY, EVIDENCE_KEY].includes(event.key)) updateCharts(); });
      window.addEventListener("gco:plan-updated", updateCharts);
      window.setInterval(updateCharts, 15000);
    });
  }

  /* ---------------------------------------------------------------
     Resource Centre: duplicate normalisation and relevance gate
  ---------------------------------------------------------------- */
  function installResourceGate() {
    if (!$("#resourceCentreApp")) return;
    document.addEventListener("click", event => {
      const button = event.target?.closest?.(".rc-dialog .rc-dialog-footer .rc-button-primary, .rc-dialog-shell .rc-dialog-footer .rc-button-primary, .rc-dialog-footer .rc-button-primary");
      if (!button) return;
      const dialog = button.closest(".rc-dialog");
      if (!dialog) return;
      const urlField = $('input[type="url"]', dialog);
      if (!urlField) return;
      const titleField = $$('input[type="text"]', dialog).find(input => input !== urlField);
      const title = titleField?.value || "";
      const fieldControl = labelText => {
        const needle = labelText.toLowerCase();
        const labels = $$('label, .rc-field, .rc-form-field', dialog);
        const wrapper = labels.find(node => (node.textContent || "").trim().toLowerCase().startsWith(needle));
        return wrapper?.querySelector("input,select,textarea") || null;
      };
      const subject = fieldControl("subject")?.value || "General";
      const topic = fieldControl("topic")?.value || "";
      const normalized = Core.normalizedResourceUrl(urlField.value);
      const relevance = Core.resourceRelevance(normalized, title, subject, topic);
      if (!relevance.ok) {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        const message = $(".rc-dialog-message", dialog);
        text(message, relevance.message); message?.classList.add("is-error");
        urlField.setAttribute("aria-invalid", "true"); urlField.classList.add("gco-field-invalid"); urlField.focus();
        return;
      }
      const rows = readResources();
      const duplicateRows = rows.filter(item => item && Core.normalizedResourceUrl(item.url) === normalized && String(item.id) !== String(editingResourceId));
      const duplicate = duplicateRows.length > 0;
      if (duplicate) {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        const message = $(".rc-dialog-message", dialog);
        text(message, "This link is already in your Resource Centre, including an archived or deleted copy. Open the existing record instead of adding it again.");
        message?.classList.add("is-error"); urlField.setAttribute("aria-invalid", "true"); urlField.focus(); return;
      }
      urlField.value = normalized;
      urlField.removeAttribute("aria-invalid"); urlField.classList.remove("gco-field-invalid");
      const status = $(".rc-dialog-message", dialog);
      status?.classList.remove("is-error");
      window.setTimeout(() => {
        if (dialog.isConnected) return;
        // Keep the student's selected library filters and search unchanged.
        // The Resource Centre save handler switches to the active library and
        // tells the student when those existing filters hide the new record.
        editingResourceId = "";
      }, 50);
    }, true);
  }

  const RESOURCE_TOPIC_HINTS = Object.freeze({
    "Maths": ["algebraic fractions", "circle theorems", "simultaneous equations", "quadratic equations", "trigonometry", "probability", "sequences", "vectors", "ratio", "percentages", "indices", "surds", "standard form", "bounds", "graphs", "statistics", "transformations", "pythagoras", "fractions", "equations"],
    "Biology": ["cell structure", "osmosis", "diffusion", "enzymes", "infection and response", "photosynthesis", "respiration", "bioenergetics", "heart", "digestion", "organisation", "homeostasis", "inheritance", "ecology", "evolution", "nervous system"],
    "Chemistry": ["ionic bonding", "covalent bonding", "metallic bonding", "atomic structure", "periodic table", "rates of reaction", "electrolysis", "chemical changes", "organic chemistry", "chemical analysis", "atmosphere", "using resources", "energy changes", "moles", "bonding", "acids"],
    "Physics": ["electricity", "forces", "waves", "energy", "magnetism", "radioactivity", "particle model", "particles", "space physics", "motion", "density", "thermal physics", "resistance"],
    "History": ["germany 1890", "inter-war years", "conflict and tension", "health and the people", "elizabethan england", "cold war", "norman england", "weimar", "nazi germany", "nhs", "black death"],
    "Business": ["marketing", "finance", "operations", "human resources", "enterprise", "business growth", "external influences", "market research", "cash flow", "break even"],
    "Geography": ["tectonic hazards", "weather hazards", "ecosystems", "urban issues", "resource management", "rivers", "coasts", "development"],
    "Computer Science": ["algorithms", "programming", "networks", "cyber security", "data representation", "hardware", "software"],
    "IT / Digital IT": ["digital systems", "user interfaces", "data protection", "spreadsheets", "cyber security", "database"],
    "English Language": ["language paper", "creative writing", "non-fiction", "transactional writing", "reading analysis", "language analysis", "paper 1 question 2", "paper 2 question 3"],
    "English Literature": ["macbeth", "a christmas carol", "an inspector calls", "power and conflict", "love and relationships", "unseen poetry"]
  });
  function inferResourceDetails(url, title) {
    const host = Core.hostnameOf(url);
    let decodedUrl = String(url || "").replace(/%2f/gi, "/");
    try { decodedUrl = decodeURIComponent(decodedUrl); } catch (_) { /* Keep the valid URL text if an escape is incomplete. */ }
    const haystack = `${decodedUrl} ${title || ""}`.toLowerCase().replace(/[._-]+/g, " ");
    let subject = "General", topic = "";
    for (const [candidate, hints] of Object.entries(RESOURCE_TOPIC_HINTS)) {
      const hit = hints.find(hint => haystack.includes(hint));
      if (hit) { subject = candidate; topic = hit.replace(/\b\w/g, char => char.toUpperCase()); break; }
    }
    if (subject === "General") {
      const subjectRules = [
        ["Maths", /\b(math|maths|mathematics)\b/], ["Biology", /\bbiology\b/], ["Chemistry", /\bchemistry\b/],
        ["Physics", /\bphysics\b/], ["History", /\bhistory\b/], ["Business", /\bbusiness\b/],
        ["Geography", /\bgeography\b/], ["Computer Science", /\b(computer science|computing)\b/],
        ["English Literature", /\b(literature|macbeth|poetry|novel)\b/], ["English Language", /\b(english language|language paper)\b/]
      ];
      const match = subjectRules.find(([, pattern]) => pattern.test(haystack));
      if (match) subject = match[0];
    }
    let type = "Website";
    if (/past paper|exam paper|mark scheme|question paper/.test(haystack)) type = "Past paper";
    else if (/flashcard|quizlet|anki|knowt/.test(haystack)) type = "Flashcards";
    else if (/practice question|exam question|worksheet|question pack|topic question/.test(haystack)) type = "Practice questions";
    else if (/video|watch|youtube|vimeo|lesson recording/.test(haystack) || /youtube\.com|youtu\.be|vimeo\.com/.test(host)) type = "Video lesson";
    else if (/revision notes|study guide|summary sheet|revision guide|notes/.test(haystack)) type = "Notes & guide";
    else if (Core.isKnownEducationResource(url)) type = "Learning platform";
    return { subject, topic, type };
  }
  function installResourceSuggestions() {
    if (!$("#resourceCentreApp")) return;
    document.addEventListener("click", event => {
      if (event.target?.closest?.("#rcAddResourceButton, #rcEmptyAddButton")) { editingResourceId = ""; return; }
      const edit = event.target?.closest?.(".rc-resource-card .rc-resource-actions button");
      if (edit && /^edit$/i.test((edit.textContent || "").trim())) editingResourceId = edit.closest(".rc-resource-card")?.dataset.resourceId || "";
    }, true);
    const getField = (dialog, labelText) => {
      const wrapper = $$(".rc-field", dialog).find(node => $(".rc-field-label", node)?.textContent.trim().toLowerCase() === labelText.toLowerCase());
      return wrapper?.querySelector("input,select,textarea") || null;
    };
    document.addEventListener("input", event => {
      const dialog = event.target?.closest?.(".rc-dialog");
      if (!dialog) return;
      const control = event.target;
      if (control.matches('input[type="text"],select,textarea')) control.dataset.gcoUserEdited = "true";
      if (!control.matches('input[type="url"],input[type="text"]')) return;
      window.setTimeout(() => {
        if (!dialog.isConnected) return;
        const url = getField(dialog, "Resource link")?.value || "";
        const title = getField(dialog, "Resource title")?.value || "";
        const isEditing = Boolean(editingResourceId);
        if (isEditing) ["Resource title", "Subject", "Topic", "Resource type"].forEach(label => { const field = getField(dialog, label); if (field) field.dataset.gcoUserEdited = "true"; });
        const hint = inferResourceDetails(url, title);
        const subject = getField(dialog, "Subject"), topic = getField(dialog, "Topic"), type = getField(dialog, "Resource type");
        const setSuggested = (field, value) => {
          if (!field || field.dataset.gcoUserEdited === "true" || !value) return;
          if (field.tagName === "SELECT" && ![...field.options].some(option => option.value === value)) return;
          field.value = value;
        };
        setSuggested(subject, hint.subject);
        setSuggested(topic, hint.topic);
        setSuggested(type, hint.type);
        const preview = $(".rc-categorisation-preview p", dialog);
        if (preview) {
          const currentSubject = subject?.value || hint.subject;
          const currentTopic = topic?.value || hint.topic;
          const currentType = type?.value || hint.type;
          preview.textContent = `${Core.isKnownEducationResource(url) ? "Recognised learning provider." : "Suggested from the page address and title."} Suggested category: ${currentSubject}${currentTopic ? ` · ${currentTopic}` : ""} · ${currentType}. Check and adjust these suggestions before saving.`;
        }
      }, 0);
    }, true);
    document.addEventListener("change", event => {
      const dialog = event.target?.closest?.(".rc-dialog");
      if (dialog && event.target.matches("select")) event.target.dataset.gcoUserEdited = "true";
    }, true);
  }

  function installFocusStyles() {
    document.documentElement.classList.add("gco-feedback-refinements");
  }

  function installAll() {
    refineBrand(); installFocusStyles();
    installHome();
    installPlannerWatch();
    installTimetable();
    installProgress();
    installResourceGate();
    installResourceSuggestions();
  }
  function installPlannerWatch() { observe("#gcoCoordinatedPlanner", installPlanner); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", installAll, { once: true });
  else installAll();
})();
