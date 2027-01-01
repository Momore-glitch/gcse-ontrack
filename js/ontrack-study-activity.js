/* GCSE ONTRACK — session achievement and measured focus-time ledger.
 * Activity is self-directed timer evidence, not independent proof of learning.
 */
(() => {
  "use strict";

  const ActivityCore = window.GCOStudyActivityCore || null;
  const KEY = "progressData";
  const MODEL_KEY = "gcoStudyPlanner_v1";
  const LEDGER_VERSION = 1;
  const CHECKPOINT_MS = 15000;
  const STREAK_THRESHOLD_SECONDS = 600;
  const $ = id => document.getElementById(id);
  const pad = value => String(value).padStart(2, "0");
  const localISO = ActivityCore?.localISO || (date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`);
  const parseISO = ActivityCore?.parseISO || (value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
    const [y, m, d] = value.split("-").map(Number);
    const result = new Date(y, m - 1, d);
    return result.getFullYear() === y && result.getMonth() === m - 1 && result.getDate() === d ? result : null;
  });
  const shiftISO = ActivityCore?.shiftISO || ((iso, amount) => { const date = parseISO(iso); if (!date) return ""; date.setDate(date.getDate() + amount); return localISO(date); });
  const mondayOf = ActivityCore?.weekStart || (date => { const start = new Date(date.getFullYear(), date.getMonth(), date.getDate()); start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); return start; });
  const readProgress = (storage = localStorage) => {
    try {
      const raw = storage.getItem(KEY);
      if (raw == null) return { papers: 0, history: [], subjects: {}, studyActivity: { version: LEDGER_VERSION, entries: [] } };
      const parsed = JSON.parse(raw);
      const record = Array.isArray(parsed) ? parsed[0] : parsed;
      if (!record || typeof record !== "object" || Array.isArray(record)) return null;
      const copy = { ...record };
      const ledger = copy.studyActivity && typeof copy.studyActivity === "object" ? copy.studyActivity : {};
      copy.studyActivity = {
        ...ledger,
        version: LEDGER_VERSION,
        entries: Array.isArray(ledger.entries) ? ledger.entries.filter(validEntry).map(normaliseEntry) : []
      };
      return copy;
    } catch (_) { return null; }
  };
  const writeProgress = (data, storage = localStorage) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) return false;
    try {
      storage.setItem(KEY, JSON.stringify([data]));
      return true;
    } catch (error) {
      console.error("GCSE ONTRACK study activity could not be saved.", error);
      return false;
    }
  };
  const validEntry = value => Boolean(value && typeof value === "object" && !Array.isArray(value) &&
    typeof value.sessionId === "string" && value.sessionId.length > 0);
  function normaliseEntry(value) {
    const target = Math.max(60, Math.min(14400, Number(value.targetSeconds) || 1500));
    const dailySeconds = {};
    if (value.dailySeconds && typeof value.dailySeconds === "object" && !Array.isArray(value.dailySeconds)) {
      Object.entries(value.dailySeconds).forEach(([date, seconds]) => {
        if (parseISO(date)) dailySeconds[date] = Math.max(0, Math.min(86400, Number(seconds) || 0));
      });
    }
    const focusSeconds = Object.values(dailySeconds).reduce((sum, seconds) => sum + seconds, 0);
    return {
      ...value,
      id: String(value.id || `activity_${value.sessionId}`),
      sessionId: String(value.sessionId),
      subject: String(value.subject || "Uncategorised").slice(0, 80),
      examBoard: String(value.examBoard || "").slice(0, 80),
      qualification: String(value.qualification || "").slice(0, 120),
      qualificationCode: String(value.qualificationCode || "").slice(0, 40),
      sessionDate: String(value.sessionDate || "").slice(0, 10),
      topic: String(value.topic || "Study session").slice(0, 140),
      targetSeconds: target,
      focusSeconds: Math.max(focusSeconds, Math.max(0, Number(value.focusSeconds) || 0)),
      dailySeconds,
      state: ["active", "paused", "completed", "needs-sync"].includes(value.state) ? value.state : "paused",
      startedAt: value.startedAt || "",
      updatedAt: value.updatedAt || "",
      completedAt: value.completedAt || ""
    };
  }
  const readModel = () => {
    try {
      const model = JSON.parse(localStorage.getItem(MODEL_KEY) || "null");
      return model && typeof model === "object" && !Array.isArray(model) && Array.isArray(model.sessions) ? model : null;
    } catch (_) { return null; }
  };
  const saveLedger = (entries, data = readProgress()) => {
    if (!data) return false;
    data.studyActivity = {
      ...(data.studyActivity && typeof data.studyActivity === "object" ? data.studyActivity : {}),
      version: LEDGER_VERSION,
      entries: entries.map(normaliseEntry),
      updatedAt: new Date().toISOString()
    };
    return writeProgress(data);
  };
  const sumDaily = entries => ActivityCore ? ActivityCore.sumDaily(entries) : {};
  const currentStreak = (daily, today = localISO()) => ActivityCore ? ActivityCore.currentStreak(daily, today, STREAK_THRESHOLD_SECONDS) : 0;
  const weekSeconds = (daily, now = new Date()) => ActivityCore ? ActivityCore.weekSeconds(daily, now) : 0;
  const formatDuration = seconds => ActivityCore ? ActivityCore.formatDuration(seconds) : `${Math.floor((Number(seconds) || 0) / 60)} min`;

  let interval = null;
  let activeSessionId = "";
  let lastCheckpoint = 0;
  let lastWrittenAt = 0;
  let dashboardObserver = null;
  let lastDashboardSignature = "";

  function updateEntry(sessionId, mutator) {
    const data = readProgress();
    if (!data) return null;
    const entries = data.studyActivity.entries;
    const entry = entries.find(item => item.sessionId === String(sessionId));
    if (!entry) return null;
    mutator(entry);
    entry.updatedAt = new Date().toISOString();
    if (!saveLedger(entries, data)) return null;
    return entry;
  }

  function checkpoint(entry, now = Date.now()) {
    if (!entry || entry.state !== "active" || !entry.lastStartedAt) return 0;
    if (ActivityCore) return ActivityCore.applyFocusCheckpoint(entry, now);
    const start = typeof entry.lastStartedAt === "number" ? entry.lastStartedAt : Date.parse(String(entry.lastStartedAt));
    if (!Number.isFinite(start) || start <= 0) return 0;
    const elapsed = Math.max(0, Math.floor((now - start) / 1000));
    const remaining = Math.max(0, entry.targetSeconds - entry.focusSeconds);
    const add = Math.min(elapsed, remaining);
    if (add > 0) { const day = localISO(new Date(now)); entry.dailySeconds[day] = (Number(entry.dailySeconds[day]) || 0) + add; entry.focusSeconds += add; }
    entry.lastStartedAt = new Date(now).toISOString(); entry.updatedAt = new Date(now).toISOString();
    return add;
  }

  function pauseActive(reason = "paused") {
    if (!activeSessionId) return;
    if (interval !== null) clearInterval(interval);
    interval = null;
    const id = activeSessionId;
    activeSessionId = "";
    const data = readProgress();
    if (!data) return;
    const entry = data.studyActivity.entries.find(item => item.sessionId === id);
    if (!entry) return;
    checkpoint(entry);
    entry.state = "paused";
    entry.lastStartedAt = "";
    entry.pauseReason = reason;
    saveLedger(data.studyActivity.entries, data);
    refreshDashboard();
    refreshTimerControls();
  }

  function completeWithPlanner(entry) {
    const api = window.GCOCoordinatedRelease;
    if (!api || typeof api.completeSessionFromActivity !== "function") return false;
    const result = api.completeSessionFromActivity(entry.sessionId, new Date(), localStorage, entry.focusSeconds);
    if (!result?.ok) return false;
    if (result.templateId) {
      const rows = (() => { try { return JSON.parse(localStorage.getItem("resources") || "[]"); } catch (_) { return []; } })();
      if (Array.isArray(rows)) {
        let changed = false;
        rows.forEach(resource => {
          if (resource && Array.isArray(resource.linkedSessionIds) && resource.linkedSessionIds.includes(entry.sessionId) && !resource.linkedSessionIds.includes(result.templateId)) {
            resource.linkedSessionIds.push(result.templateId); changed = true;
          }
        });
        if (changed) {
          try { if (typeof window.setCollection === "function") window.setCollection("resources", rows); else localStorage.setItem("resources", JSON.stringify(rows)); }
          catch (error) { console.warn("ONTRACK could not extend Resource Centre links to the next recurring session.", error); }
        }
      }
    }
    return true;
  }

  function finishSession(sessionId) {
    const data = readProgress();
    if (!data) return;
    const entry = data.studyActivity.entries.find(item => item.sessionId === String(sessionId));
    if (!entry) return;
    entry.focusSeconds = Math.min(entry.targetSeconds, Math.max(entry.focusSeconds, Object.values(entry.dailySeconds).reduce((sum, n) => sum + Number(n || 0), 0)));
    entry.state = "completed";
    entry.completedAt = new Date().toISOString();
    entry.lastStartedAt = "";
    if (!completeWithPlanner(entry)) {
      entry.state = "needs-sync";
      entry.syncMessage = "Session activity reached its target, but the timetable status could not yet be updated.";
    }
    if (!saveLedger(data.studyActivity.entries, data)) return;
    activeSessionId = "";
    if (interval !== null) clearInterval(interval);
    interval = null;
    refreshDashboard();
    refreshTimerControls();
    const card = [...document.querySelectorAll(".timetable-session-card[data-session-id]")].find(item => item.dataset.sessionId === String(sessionId));
    if (card) {
      const status = card.querySelector(".gco-study-activity-status");
      if (status) status.textContent = entry.state === "completed" ? "Session achieved · recorded automatically" : entry.syncMessage;
      const controls = card.querySelector(".gco-study-activity-controls");
      if (controls) controls.replaceChildren();
    }
    if (entry.state === "completed") window.setTimeout(() => window.location.reload(), 700);
  }

  function renderCard(card, session, entry) {
    if (!session || session.kind === "break" || !session.subject || !session.topic || session.status !== "planned") return;
    const displayEntry = entry || normaliseEntry({
      id: `activity_${session.id}`, sessionId: String(session.id), subject: session.subject,
      examBoard: session.examBoard || session.board || "",
      qualification: session.qualification || session.courseName || "",
      qualificationCode: session.qualificationCode || session.specificationCode || session.specCode || "",
      sessionDate: session.date || session.nextOccurrenceDate || "",
      topic: session.topic, targetSeconds: Math.max(1, Number(session.durationMinutes) || 25) * 60,
      focusSeconds: 0, dailySeconds: {}, state: "paused", startedAt: ""
    });
    const host = card.querySelector(".session-actions") || card;
    const manualComplete = [...card.querySelectorAll("button")].find(button => /mark complete/i.test(button.textContent || ""));
    if (manualComplete) {
      manualComplete.hidden = true;
      manualComplete.setAttribute("aria-hidden", "true");
      manualComplete.tabIndex = -1;
    }
    const old = card.querySelector(".gco-study-activity");
    if (old && old.dataset.sessionId === String(session.id)) {
      const current = entry || displayEntry;
      const detail = old.querySelector(".gco-study-activity-detail");
      const button = old.querySelector(".gco-study-activity-button");
      const status = old.querySelector(".gco-study-activity-status");
      if (detail) detail.textContent = `${formatDuration(current.focusSeconds)} tracked of ${formatDuration(current.targetSeconds)} planned`;
      if (button) {
        button.textContent = activeSessionId === String(session.id) ? "Pause study session" : current.state === "paused" ? "Resume study session" : "Start study session";
        button.disabled = current.state === "completed" || current.state === "needs-sync";
        button.dataset.remainingSeconds = String(Math.max(0, current.targetSeconds - current.focusSeconds));
      }
      if (status) status.textContent = current.state === "completed" ? "Session achieved · recorded automatically." : current.state === "needs-sync" ? current.syncMessage || "Session completion needs to sync." : current.state === "paused" ? "Paused — your recorded time is saved." : "Time counts only while this study timer is running in the foreground.";
      return;
    }
    old?.remove();
    const wrap = document.createElement("section");
    wrap.className = "gco-study-activity";
    wrap.dataset.sessionId = String(session.id);
    const heading = document.createElement("strong");
    heading.textContent = "Study session";
    const detail = document.createElement("p"); detail.className = "gco-study-activity-detail";
    const controls = document.createElement("div"); controls.className = "gco-study-activity-controls";
    const button = document.createElement("button"); button.type = "button"; button.className = "btn gco-study-activity-button";
    const status = document.createElement("p"); status.className = "gco-study-activity-status"; status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    function paint() {
      const current = readProgress()?.studyActivity.entries.find(item => item.sessionId === String(session.id)) || displayEntry;
      const remaining = Math.max(0, current.targetSeconds - current.focusSeconds);
      detail.textContent = `${formatDuration(current.focusSeconds)} tracked of ${formatDuration(current.targetSeconds)} planned`;
      button.textContent = activeSessionId === String(session.id) ? "Pause study session" : current.state === "paused" ? "Resume study session" : "Start study session";
      status.textContent = current.state === "paused" ? "Paused — your recorded time is saved." : current.state === "needs-sync" ? current.syncMessage || "Session completion needs to sync." : "Time counts only while this study timer is running in the foreground.";
      button.disabled = current.state === "completed" || current.state === "needs-sync";
      if (current.state === "completed") status.textContent = "Session achieved · recorded automatically.";
      button.dataset.remainingSeconds = String(remaining);
    }
    button.addEventListener("click", () => {
      const currentData = readProgress();
      if (!currentData) { status.textContent = "Progress storage could not be read safely. No timer was started."; return; }
      let current = currentData.studyActivity.entries.find(item => item.sessionId === String(session.id));
      if (activeSessionId === String(session.id)) { pauseActive("student paused"); return; }
      if (activeSessionId) pauseActive("another session started");
      if (!current) {
        current = normaliseEntry({
          id: `activity_${session.id}`, sessionId: String(session.id), subject: session.subject,
          examBoard: session.examBoard || session.board || "",
          qualification: session.qualification || session.courseName || "",
          qualificationCode: session.qualificationCode || session.specificationCode || session.specCode || "",
          sessionDate: session.date || session.nextOccurrenceDate || "",
          topic: session.topic, targetSeconds: Math.max(1, Number(session.durationMinutes) || 25) * 60,
          focusSeconds: 0, dailySeconds: {}, state: "paused", startedAt: ""
        });
        currentData.studyActivity.entries.push(current);
      }
      if (current.state === "needs-sync") {
        if (completeWithPlanner(current)) { current.state = "completed"; current.completedAt ||= new Date().toISOString(); saveLedger(currentData.studyActivity.entries, currentData); paint(); }
        else status.textContent = "The timetable still needs to sync this completion. Refresh after checking the saved timetable.";
        return;
      }
      if (current.state === "completed") return;
      current.state = "active";
      current.lastStartedAt = new Date().toISOString();
      current.startedAt ||= current.lastStartedAt;
      if (!saveLedger(currentData.studyActivity.entries, currentData)) { status.textContent = "Could not save the timer. Your previous progress was kept."; return; }
      activeSessionId = String(session.id);
      lastCheckpoint = Date.now();
      lastWrittenAt = 0;
      if (interval !== null) clearInterval(interval);
      interval = window.setInterval(() => tick(String(session.id), card), 1000);
      paint();
    });
    controls.appendChild(button);
    wrap.append(heading, detail, controls, status);
    if (host === card) card.appendChild(wrap); else host.insertAdjacentElement("afterend", wrap);
    paint();
  }

  function tick(sessionId, card) {
    const data = readProgress();
    if (!data) { pauseActive("storage unavailable"); return; }
    const entry = data.studyActivity.entries.find(item => item.sessionId === sessionId);
    if (!entry || entry.state !== "active") { pauseActive("session record unavailable"); return; }
    const now = Date.now();
    checkpoint(entry, now);
    const completed = entry.focusSeconds >= entry.targetSeconds;
    const shouldSave = now - lastWrittenAt >= CHECKPOINT_MS || completed;
    if (shouldSave) {
      if (!saveLedger(data.studyActivity.entries, data)) { pauseActive("storage unavailable"); return; }
      lastWrittenAt = now;
      refreshDashboard();
    }
    const display = card?.querySelector(".gco-study-activity-detail");
    if (display) display.textContent = `${formatDuration(entry.focusSeconds)} tracked of ${formatDuration(entry.targetSeconds)} planned`;
    if (completed) finishSession(sessionId);
  }

  function installTimetable() {
    const host = $("weeklySchedule");
    if (!host) return;
    const renderAll = (initialPageLoad = false) => {
      const model = readModel();
      const data = readProgress();
      if (!model || !data) return;
      const byId = new Map(data.studyActivity.entries.map(entry => [entry.sessionId, entry]));
      const sessionsById = new Map(model.sessions.map(item => [String(item?.id || ""), item]));
      host.querySelectorAll(".timetable-session-card[data-session-id]").forEach(card => {
        const session = sessionsById.get(String(card.dataset.sessionId));
        if (!session) return;
        let entry = byId.get(String(session.id));
        if (initialPageLoad && entry?.state === "active") {
          // Only the first pass after a page load pauses a previously active
          // timer. DOM updates during this visit must never pause a live timer.
          entry.state = "paused"; entry.lastStartedAt = ""; entry.pauseReason = "page reloaded";
          saveLedger(data.studyActivity.entries, data);
        }
        if (entry && ActivityCore?.syncTargetDuration?.(entry, session.durationMinutes)) {
          saveLedger(data.studyActivity.entries, data);
          if (entry.state === "paused" && entry.focusSeconds >= entry.targetSeconds) {
            finishSession(session.id);
            return;
          }
        }
        if (entry?.state === "needs-sync" && completeWithPlanner(entry)) {
          entry.state = "completed"; entry.completedAt ||= new Date().toISOString();
          saveLedger(data.studyActivity.entries, data);
        }
        renderCard(card, session, entry || null);
      });
    };
    renderAll(true);
    if (!host.dataset.gcoStudyActivityObserver && window.MutationObserver) {
      const observer = new MutationObserver(() => renderAll());
      observer.observe(host, { childList: true });
      host.dataset.gcoStudyActivityObserver = "true";
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden) pauseActive("page hidden"); });
    window.addEventListener("pagehide", () => pauseActive("page closed"));
  }

  function ensureDashboard() {
    if (!$("progressPage")) return null;
    let host = $("gcoStudyActivityDashboard");
    if (host) return host;
    host = document.createElement("section"); host.id = "gcoStudyActivityDashboard"; host.className = "gco-study-dashboard";
    host.setAttribute("aria-labelledby", "gcoStudyActivityTitle");
    host.innerHTML = `
      <div class="gco-study-dashboard-head"><div><span class="gco-kicker">MEASURED STUDY ACTIVITY</span><h2 id="gcoStudyActivityTitle">Your study record</h2><p>Time is recorded from study-session timers while ONTRACK is active. Session achievement is recorded when the planned focus time is reached.</p></div><button type="button" class="btn secondary" id="gcoExportStudyReport">Export study report</button></div>
      <div class="gco-study-metrics">
        <article><span>Study time this week</span><strong id="gcoWeekStudyTime">0 min</strong><small>Tracked timer time</small></article>
        <article><span>Study streak</span><strong id="gcoStudyStreak">0 days</strong><small>10+ tracked minutes per day</small></article>
        <article><span>Sessions achieved</span><strong id="gcoSessionsAchieved">0</strong><small>Planned focus time reached</small></article>
        <article><span>Topics worked on</span><strong id="gcoTopicsWorked">0</strong><small>Distinct subject/topic pairs</small></article>
      </div>
      <div class="gco-study-subjects"><div class="gco-study-subject-head"><h3>Activity by subject</h3><p>Tracked time and topic coverage — not grades or proof of mastery.</p></div><div id="gcoStudySubjectRows"></div></div>
      <p class="gco-study-evidence-note"><strong>How to read this record.</strong> Timer data shows tracked study activity, not independent verification that learning took place. Topic understanding and exam performance are recorded separately in Learning Evidence using practice results, review history and the student's recorded outcome. Export this report to discuss study patterns with a teacher.</p>`;
    const header = $("progressPage");
    header.insertAdjacentElement("afterend", host);
    const confidence = $("subjectProgress")?.closest("section"); if (confidence) confidence.hidden = true;
    const dailyGoal = document.querySelector(".progress-next"); if (dailyGoal) dailyGoal.hidden = true;
    const history = $("historyList")?.closest("section"); if (history) history.hidden = true;
    const oldBackups = $("progressBackups"); if (oldBackups) oldBackups.hidden = true;
    const streakLabel = $("streak")?.closest(".stat")?.querySelector("h3"); if (streakLabel) streakLabel.textContent = "Study streak";
    const streakFoot = $("streak")?.closest(".stat")?.querySelector(".stat-footnote"); if (streakFoot) streakFoot.textContent = "Days with 10+ tracked focus minutes";
    const quick = $("quickActions");
    const oldSubject = $("progressSummary")?.closest("section"); if (oldSubject) oldSubject.hidden = true;
    const focusTimerHeading = [...(quick?.querySelectorAll("h3") || [])].find(item => /focus timer/i.test(item.textContent || ""));
    if (focusTimerHeading) focusTimerHeading.textContent = "General focus timer (not linked to a session)";
    $("gcoExportStudyReport")?.addEventListener("click", exportStudyReport);
    return host;
  }

  function getMetrics() {
    const data = readProgress();
    if (!data) return null;
    const entries = data.studyActivity.entries;
    const activity = ActivityCore ? ActivityCore.aggregate(entries) : { daily: {}, weekSeconds: 0, streak: 0, achieved: 0, topicsWorked: 0, subjects: [] };
    return { data, entries, daily: activity.daily, week: activity.weekSeconds, streak: activity.streak, achieved: activity.achieved, topics: activity.topicsWorked, subjects: activity.subjects };
  }

  function refreshDashboard() {
    const metrics = getMetrics();
    const host = metrics && ensureDashboard();
    if (!metrics || !host) return;
    const signature = JSON.stringify({ week: metrics.week, streak: metrics.streak, achieved: metrics.achieved, topics: metrics.topics, subjects: metrics.subjects.map(row => [row.subject, row.seconds, row.achieved, [...row.topics].sort()]) });
    if (signature === lastDashboardSignature) {
      if ($("streak") && $("streak").textContent !== String(metrics.streak)) $("streak").textContent = String(metrics.streak);
      if ($("gcoStudyStreak") && $("gcoStudyStreak").textContent !== `${metrics.streak} ${metrics.streak === 1 ? "day" : "days"}`) $("gcoStudyStreak").textContent = `${metrics.streak} ${metrics.streak === 1 ? "day" : "days"}`;
      return;
    }
    lastDashboardSignature = signature;
    $("gcoWeekStudyTime").textContent = formatDuration(metrics.week);
    $("gcoStudyStreak").textContent = `${metrics.streak} ${metrics.streak === 1 ? "day" : "days"}`;
    $("gcoSessionsAchieved").textContent = String(metrics.achieved);
    $("gcoTopicsWorked").textContent = String(metrics.topics);
    $("streak").textContent = String(metrics.streak);
    const rowsHost = $("gcoStudySubjectRows"); rowsHost.replaceChildren();
    if (!metrics.subjects.length) {
      const empty = document.createElement("p"); empty.className = "gco-study-empty"; empty.textContent = "Your subject activity will appear here as you complete timed study sessions."; rowsHost.appendChild(empty); return;
    }
    const max = Math.max(1, ...metrics.subjects.map(row => row.seconds));
    metrics.subjects.forEach(row => {
      const item = document.createElement("article"); item.className = "gco-study-subject-row";
      const top = document.createElement("div"); top.className = "gco-study-subject-top";
      const name = document.createElement("strong"); name.textContent = row.subject;
      const stat = document.createElement("span"); stat.textContent = `${formatDuration(row.seconds)} · ${row.topics.size} topic${row.topics.size === 1 ? "" : "s"} · ${row.achieved} achieved`;
      top.append(name, stat);
      const bar = document.createElement("div"); bar.className = "gco-study-bar"; bar.setAttribute("role", "img"); bar.setAttribute("aria-label", `${row.subject}: ${formatDuration(row.seconds)} tracked`);
      const fill = document.createElement("span"); fill.style.width = `${Math.max(0, Math.min(100, row.seconds / max * 100))}%`; bar.appendChild(fill);
      item.append(top, bar); rowsHost.appendChild(item);
    });
  }

  function exportStudyReport() {
    const metrics = getMetrics();
    if (!metrics) return;
    const evidence = (() => { try { const value = JSON.parse(localStorage.getItem("gcoLearningEvidence_v1") || "{}"); return Array.isArray(value?.records) ? value.records : []; } catch (_) { return []; } })();
    const headers = ["Record type", "Date", "Session ID", "Subject", "Exam board", "Qualification", "Specification code", "Topic", "Planned duration (minutes)", "Tracked focus time (minutes)", "Session status", "Completion source", "Topic outcome", "Practice method", "Score", "Maximum score", "Next review", "Evidence note", "Record created"];
    const rows = [];
    metrics.entries.forEach(entry => {
      const days = Object.entries(entry.dailySeconds || {}).sort(([a], [b]) => a.localeCompare(b));
      if (!days.length) days.push([String(entry.startedAt || entry.updatedAt || "").slice(0, 10), 0]);
      days.forEach(([date, seconds]) => rows.push([
        "Study activity", date, entry.sessionId, entry.subject, entry.examBoard, entry.qualification, entry.qualificationCode, entry.topic,
        Math.round((Number(entry.targetSeconds) || 0) / 60),
        Math.round((Number(seconds) || 0) / 60),
        entry.state === "completed" ? "Achieved" : entry.state === "needs-sync" ? "Achievement awaiting timetable sync" : "In progress / paused",
        entry.state === "completed" ? "Foreground study-session timer" : "",
        "", "", "", "", "", "", entry.startedAt || entry.updatedAt || ""
      ]));
    });
    evidence.forEach(record => rows.push([
      "Learning evidence", String(record.createdAt || "").slice(0, 10), record.sessionId || "", record.subject || "",
      record.examBoard || "", record.qualification || "", record.qualificationCode || "", record.topic || "",
      "", "", "", "", record.outcome || "", record.method || "",
      record.score ?? "", record.maxScore ?? "", record.nextReview || "", record.note || record.notes || record.feedback || "", record.createdAt || ""
    ]));
    const csvCell = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const explanation = [
      ["GCSE ONTRACK study report", ""],
      ["Interpretation", "Study activity time is self-directed timer time while ONTRACK is active; it is not independent verification of learning."],
      ["Interpretation", "A session is marked achieved automatically when its planned timer duration is reached."],
      ["Interpretation", "Learning evidence is listed separately; scores, written notes and outcomes are evidence records, not grade predictions or proof of mastery."],
      ["", ""]
    ];
    const csv = [...explanation, headers, ...rows].map(row =>
      [...row, ...Array(Math.max(0, headers.length - row.length)).fill("")].map(csvCell).join(",")
    ).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = `gcse-ontrack-study-report-${localISO()}.csv`; document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function refreshTimerControls() {
    document.querySelectorAll(".gco-study-activity[data-session-id]").forEach(wrap => {
      const button = wrap.querySelector("button");
      const status = wrap.querySelector(".gco-study-activity-status");
      const id = wrap.dataset.sessionId;
      const entry = readProgress()?.studyActivity.entries.find(item => item.sessionId === id);
      if (!button || !entry) return;
      button.textContent = activeSessionId === id ? "Pause study session" : entry.state === "paused" ? "Resume study session" : "Start study session";
      if (status && entry.state === "paused") status.textContent = "Paused — your recorded time is saved.";
    });
  }

  function start() {
    const page = document.body.dataset.gcoPage || location.pathname.split("/").pop();
    if (page === "timetable" || page === "timetable.html" || $("weeklySchedule")) installTimetable();
    if (page === "progress" || page === "progress.html" || $("progressPage")) {
      const data = readProgress();
      if (data) {
        let repaired = false;
        data.studyActivity.entries.forEach(entry => {
          if (entry.state === "active") { entry.state = "paused"; entry.lastStartedAt = ""; entry.pauseReason = "page reloaded"; repaired = true; }
        });
        if (repaired) saveLedger(data.studyActivity.entries, data);
      }
      refreshDashboard();
      if (!dashboardObserver && window.MutationObserver) {
        dashboardObserver = new MutationObserver(() => refreshDashboard());
        dashboardObserver.observe($("progressPage"), { childList: true, subtree: true, characterData: true });
      }
    }
  }

  document.addEventListener("DOMContentLoaded", start, { once: true });
  if (document.readyState !== "loading") start();
  window.GCOStudyActivity = Object.freeze({ readProgress, writeProgress, sumDaily, currentStreak, weekSeconds, formatDuration, getMetrics, refreshDashboard, exportStudyReport });
})();
