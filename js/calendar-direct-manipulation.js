/* GCSE ONTRACK — direct calendar move and resize controls.
 * Full-day, five-minute touch/keyboard movement on the shared timetable model.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) {
    const start = () => api.install(root);
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const KEY = "gcoStudyPlanner_v1";
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const START_HOUR = 0;
  const PIXELS_PER_MINUTE = 1.5;

  function parseISO(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  }
  function localISO(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }
  function buildSessionSteps(duration) {
    const total = Math.max(5, Math.min(240, Number(duration) || 25));
    if (total < 15) {
      const recall = Math.max(1, Math.floor(total * 0.2));
      const review = Math.max(1, Math.floor(total * 0.2));
      const practice = total - recall - review;
      return [
        `${recall} min — Recall what you already know`,
        `${practice} min — Practise one focused question or task`,
        `${review} min — Check, correct and note one improvement`
      ];
    }
    if (total <= 24) {
      const recall = 5, mark = 3, practice = total - recall - mark;
      return [`${recall} min — Closed-book recall`, `${practice} min — Focused practice`, `${mark} min — Mark and correct`];
    }
    if (total === 25) return [
      "5 min — Closed-book recall", "10 min — Review the key ideas",
      "7 min — Answer an exam-style question", "3 min — Mark and correct"
    ];
    if (total <= 35) {
      const recall = 5, exam = 5, mark = 3, review = total - recall - exam - mark;
      return [`${recall} min — Closed-book recall`, `${review} min — Review and practise the topic`, `${exam} min — Exam-style check`, `${mark} min — Mark and correct`];
    }
    if (total <= 45) {
      const recall = 5, learn = 15, exam = 15, mark = total - recall - learn - exam;
      return [`${recall} min — Quick retrieval practice`, `${learn} min — Learn or review the topic`, `${exam} min — Exam-style questions`, `${mark} min — Mark, correct and record one improvement`];
    }
    const recall = 10, exam = 15, mark = 5, learn = total - recall - exam - mark;
    return [`${recall} min — Closed-book recall`, `${learn} min — Focused topic learning or review`, `${exam} min — Exam-style questions or applied practice`, `${mark} min — Mark, correct and identify what to revisit`];
  }
  function findConflict(sessions, targetISO, targetDay, start, duration, exceptId, recurringTemplate = false, todayISO = "") {
    const end = start + duration;
    return (Array.isArray(sessions) ? sessions : []).find(session => {
      if (!session || String(session.id) === String(exceptId)) return false;
      let sameOccurrence = false;
      if (session.date) {
        // Moving an undated template changes its recurring weekday. Check all
        // future one-off entries on that weekday, not only the dragged date.
        if (recurringTemplate) {
          const otherDate = parseISO(session.date);
          sameOccurrence = Boolean(otherDate && session.date >= targetISO && (!todayISO || session.date >= todayISO) && DAYS[otherDate.getDay()] === targetDay);
        } else {
          sameOccurrence = session.date === targetISO;
        }
      } else {
        sameOccurrence = session.day === targetDay && (!session.nextOccurrenceDate || targetISO >= session.nextOccurrenceDate);
      }
      if (!sameOccurrence) return false;
      const otherStart = Number(session.startMinutes) || 0;
      const otherEnd = otherStart + (Number(session.durationMinutes) || 25);
      return start < otherEnd && end > otherStart;
    }) || null;
  }
  function prepareEdit(options) {
    const { sessions, sessionId, targetDate, startMinutes, durationMinutes, todayISO = "", nowMinutes = null, idFactory } = options || {};
    const date = parseISO(targetDate);
    if (!date) return { ok: false, reason: "invalid-date" };
    const start = Number(startMinutes), duration = Number(durationMinutes);
    if (!Number.isInteger(start) || start < 0 || start > 1439 || !Number.isInteger(duration) || duration < 5 || duration > 240 || start + duration > 1440) {
      return { ok: false, reason: "invalid-time-or-duration" };
    }
    const source = Array.isArray(sessions) ? sessions : [];
    const index = source.findIndex(item => item && String(item.id) === String(sessionId));
    if (index < 0) return { ok: false, reason: "session-not-found" };
    const current = source[index];
    if (current.status === "completed") return { ok: false, reason: "completed-session" };
    const targetISO = localISO(date);
    if (todayISO && targetISO < todayISO) return { ok: false, reason: "past-date" };
    if (todayISO && targetISO === todayISO && Number.isFinite(Number(nowMinutes)) && start < Number(nowMinutes)) return { ok: false, reason: "past-time" };
    const targetDay = DAYS[date.getDay()];
    if (current.status === "missed" && targetISO === current.date &&
        start < (Number(current.startMinutes) || 0) + (Number(current.durationMinutes) || 25) &&
        start + duration > (Number(current.startMinutes) || 0)) {
      return { ok: false, reason: "overlaps-missed-history" };
    }
    const conflict = findConflict(source, targetISO, targetDay, start, duration, sessionId, !current.date, todayISO);
    if (conflict) return { ok: false, reason: "conflict", conflict };
    const updated = {
      ...current,
      day: targetDay,
      date: current.date ? targetISO : "",
      startMinutes: start,
      durationMinutes: duration,
      status: "planned",
      completedAt: "",
      statusChangedAt: ""
    };
    if (updated.date) delete updated.nextOccurrenceDate;
    else updated.nextOccurrenceDate = targetISO;
    const next = source.slice();
    if (current.status === "missed") {
      updated.id = typeof idFactory === "function" ? idFactory("rescheduled") : `rescheduled_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      updated.rescheduledFromId = current.id;
      updated.rescheduledFromIds = [...new Set([
        ...(Array.isArray(current.rescheduledFromIds) ? current.rescheduledFromIds : []),
        current.rescheduledFromId,
        current.id
      ].map(value => String(value || "")).filter(Boolean))];
      updated.createdAt = new Date().toISOString();
      next.push(updated);
      return { ok: true, session: updated, sessions: next, historySession: current, preservedHistory: true };
    }
    next[index] = updated;
    return { ok: true, session: updated, sessions: next, preservedHistory: false };
  }

  function install(root) {
    const doc = root.document, panel = doc && doc.getElementById("gcoCalendarPanel");
    if (!panel || panel.dataset.directManipulationInstalled === "true" || !root.GCOCalendar) return false;
    panel.dataset.directManipulationInstalled = "true";
    const style = doc.createElement("style");
    style.textContent = `
      .gco-calendar-event { position: absolute; }
      .gco-calendar-open { padding-right: 31px; padding-bottom: 14px; }
      .gco-calendar-move-grip, .gco-calendar-resize-grip {
        position: absolute; z-index: 4; display: flex; align-items: center; justify-content: center;
        padding: 0; border: 1px solid #cbbb96; background: #fffdf6; color: #71520e;
        font: inherit; font-weight: 900; line-height: 1; touch-action: none; user-select: none; -webkit-user-select: none;
      }
      .gco-calendar-move-grip { top: 3px; right: 3px; width: 25px; height: 24px; border-radius: 6px; cursor: grab; font-size: 1rem; }
      .gco-calendar-move-grip:active { cursor: grabbing; }
      .gco-calendar-resize-grip { left: calc(50% - 19px); bottom: 1px; width: 38px; height: 10px; border-radius: 99px; cursor: ns-resize; font-size: .6rem; }
      .gco-calendar-event.is-manipulating { z-index: 8; opacity: .9; outline: 2px solid #a77c21; box-shadow: 0 5px 16px #211a0c30; }
      .gco-calendar-move-grip:focus-visible, .gco-calendar-resize-grip:focus-visible { outline: 3px solid #a77c21; outline-offset: 2px; }
      .gco-calendar-help.is-error { color: #a43c37; font-weight: 800; }
      @media(max-width:700px) {
        .gco-calendar-move-grip { width: 28px; height: 28px; }
        .gco-calendar-resize-grip { width: 44px; left: calc(50% - 22px); height: 12px; }
        .gco-calendar-open { padding-right: 35px; padding-bottom: 16px; }
      }
    `;
    doc.head.appendChild(style);
    let gesture = null;
    const DETAILS_REOPEN_KEY = "gcoCalendarDirectDetailsOpen";
    const readModel = () => {
      try {
        const model = JSON.parse(root.localStorage.getItem(KEY) || "{}");
        if (!model || typeof model !== "object" || Array.isArray(model)) return null;
        model.sessions = Array.isArray(model.sessions) ? model.sessions : [];
        return model;
      } catch (_) { return null; }
    };
    const note = () => panel.querySelector(".gco-calendar-help");
    const setNote = (message, isError = false) => { const host = note(); if (!host) return; host.textContent = message; host.classList.toggle("is-error", Boolean(isError)); };

    function openLegacyEditor(sessionId) {
      const details = doc.querySelector(".gco-session-details"); if (details) details.open = true;
      const card = [...doc.querySelectorAll("#weeklySchedule [data-session-id]")].find(item => item.dataset.sessionId === String(sessionId));
      if (!card) return;
      const edit = [...card.querySelectorAll("button")].find(item => /edit \/ move|reschedule \/ edit/i.test(item.textContent || ""));
      if (edit && !edit.disabled) edit.click();
    }
    function syncSummary(model) {
      const study = model.sessions.filter(item => item && item.kind !== "break");
      const planned = study.filter(item => item.status === "planned"), completed = study.filter(item => item.status === "completed");
      const minutes = study.reduce((sum, item) => sum + (Number(item.durationMinutes) || 0), 0);
      const set = (id, value) => { const el = doc.getElementById(id); if (el) el.textContent = String(value); };
      set("ttSummarySessions", planned.length); set("ttSummaryCompleted", completed.length); set("ttSummaryMinutes", minutes);
    }
    function columnAt(x) {
      return [...panel.querySelectorAll(".gco-calendar-day-column")].find(column => { const rect = column.getBoundingClientRect(); return x >= rect.left && x <= rect.right; }) || null;
    }
    function preview(current) {
      const visibleStart = Math.max(current.nextStart, START_HOUR * 60);
      const visibleEnd = Math.min(current.nextStart + current.nextDuration, 24 * 60);
      current.block.style.top = `${(visibleStart - START_HOUR * 60) * PIXELS_PER_MINUTE}px`;
      current.block.style.height = `${Math.max(30, Math.max(0, visibleEnd - visibleStart) * PIXELS_PER_MINUTE)}px`;
      const meta = current.block.querySelector(".gco-calendar-event-meta");
      if (meta) meta.textContent = `${String(Math.floor(current.nextStart / 60)).padStart(2, "0")}:${String(current.nextStart % 60).padStart(2, "0")} · ${current.nextDuration} min${current.session.date ? "" : " · Weekly"}`;
    }
    function startGesture(event, mode, session, block, date, handle) {
      if (gesture || session.status === "completed") return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      gesture = { pointerId: event.pointerId, mode, session, block, handle, originX: event.clientX, originY: event.clientY,
        originStart: Number(session.startMinutes) || 0, originDuration: Number(session.durationMinutes) || 25,
        targetDate: date, nextStart: Number(session.startMinutes) || 0, nextDuration: Number(session.durationMinutes) || 25, moved: false };
      handle.dataset.suppressClick = "0"; block.classList.add("is-manipulating");
      try { handle.setPointerCapture(event.pointerId); } catch (_) {}
    }
    function moveGesture(event) {
      const current = gesture; if (!current || event.pointerId !== current.pointerId) return;
      const delta = Math.round(((event.clientY - current.originY) / PIXELS_PER_MINUTE) / 5) * 5;
      if (Math.abs(event.clientX - current.originX) > 5 || Math.abs(event.clientY - current.originY) > 5) { current.moved = true; current.handle.dataset.suppressClick = "1"; }
      if (current.mode === "move") {
        const column = columnAt(event.clientX);
        if (column && column.dataset.date) { current.targetDate = column.dataset.date; const targetTimeline = column.querySelector(".gco-calendar-timeline"); if (targetTimeline && current.block.parentElement !== targetTimeline) targetTimeline.appendChild(current.block); }
        current.nextStart = Math.max(START_HOUR * 60, Math.min(1440 - current.originDuration, current.originStart + delta));
        current.nextStart = Math.round(current.nextStart / 5) * 5;
      } else {
        const maximum = Math.min(240, 1440 - current.originStart);
        current.nextDuration = Math.max(5, Math.min(maximum, current.originDuration + delta));
        current.nextDuration = Math.round(current.nextDuration / 5) * 5;
      }
      preview(current);
    }
    function finishGesture(event, cancelled = false) {
      const current = gesture; if (!current || event.pointerId !== current.pointerId) return;
      gesture = null; current.block.classList.remove("is-manipulating");
      try { current.handle.releasePointerCapture(current.pointerId); } catch (_) {}
      if (cancelled) { root.GCOCalendar.render(); return; }
      if (!current.moved) return;
      const targetDate = parseISO(current.targetDate);
      if (!targetDate) { setNote("No change made. Choose a valid calendar date.", true); root.GCOCalendar.render(); return; }
      const targetDay = DAYS[targetDate.getDay()];
      if (!current.session.date && targetDay !== current.session.day && !root.confirm("This is a weekly session. Moving it to another weekday changes its recurring weekly day. Continue?")) {
        setNote("No change made. Your weekly session remains on its original day."); root.GCOCalendar.render(); return;
      }
      saveEdit(current.session, current.targetDate, current.nextStart, current.nextDuration);
    }
    function saveEdit(session, targetDate, start, duration) {
      const model = readModel();
      if (!model) { setNote("Your timetable could not be read. No change was saved.", true); root.GCOCalendar.render(); return false; }
      const now = new Date();
      const result = prepareEdit({ sessions: model.sessions, sessionId: session.id, targetDate, startMinutes: start, durationMinutes: duration,
        todayISO: localISO(now), nowMinutes: now.getHours() * 60 + now.getMinutes() });
      if (!result.ok) {
        const messages = { "invalid-date": "That calendar date is invalid.", "invalid-time-or-duration": "Choose a valid time and a duration between 5 and 240 minutes.",
          "session-not-found": "That session is no longer in your timetable. Refresh the page and try again.", "completed-session": "Completed sessions are locked so your study record is preserved.",
          "past-date": "A dated session cannot be moved into the past.", "past-time": "Choose a start time that has not already passed today.",
          "conflict": "That change overlaps another session. Choose a different time or day." };
        setNote(messages[result.reason] || "That change could not be applied.", true); root.GCOCalendar.render(); return false;
      }
      model.sessions = result.sessions;
      if (result.session.kind !== "break") result.session.steps = buildSessionSteps(result.session.durationMinutes);
      model.updatedAt = now.toISOString();
      try { root.localStorage.setItem(KEY, JSON.stringify(model)); }
      catch (_) { setNote("Your change could not be saved. Your previous timetable remains intact.", true); root.GCOCalendar.render(); return false; }
      syncSummary(model);
      setNote(result.session.date ? "Session moved and saved. The calendar and planner data are updated." : "Weekly session updated and saved. Its new day and time will recur each week.");
      root.GCOCalendar.render();
      const details = doc.querySelector(".gco-session-details");
      if (details && details.open) { try { root.sessionStorage.setItem(DETAILS_REOPEN_KEY, "1"); } catch (_) {} }
      // The legacy session-card view shares this data model but is rendered separately.
      // Reload after a saved edit so it cannot display stale IDs or status labels.
      root.location.reload();
      return true;
    }
    function addHandles() {
      panel.querySelectorAll(".gco-calendar-event").forEach(block => {
        if (block.dataset.directHandles === "true") return;
        const sessionId = block.dataset.sessionId, model = readModel();
        const session = model && model.sessions.find(item => String(item.id) === String(sessionId));
        if (!session || session.status === "completed") return;
        const column = block.closest(".gco-calendar-day-column"), date = column && column.dataset.date;
        if (!date) return;
        block.dataset.directHandles = "true";
        const addHandle = (mode, text, label, className) => {
          const handle = doc.createElement("button"); handle.type = "button"; handle.className = className; handle.textContent = text; handle.setAttribute("aria-label", label);
          handle.addEventListener("pointerdown", event => startGesture(event, mode, session, block, date, handle));
          handle.addEventListener("click", () => { if (handle.dataset.suppressClick === "1") { handle.dataset.suppressClick = "0"; return; } openLegacyEditor(sessionId); });
          handle.addEventListener("keydown", event => {
            const allowed = mode === "move" ? ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
            if (!allowed.includes(event.key)) return; event.preventDefault();
            const currentDate = parseISO(date);
            const nextDate = mode === "move" ? new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() + (event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0)) : currentDate;
            const start = Number(session.startMinutes) || 0, duration = Number(session.durationMinutes) || 25;
            const nextStart = mode === "move" ? Math.max(START_HOUR * 60, Math.min(1440 - duration, start + (event.key === "ArrowUp" ? -5 : event.key === "ArrowDown" ? 5 : 0))) : start;
            const nextDuration = mode === "resize" ? Math.max(5, Math.min(240, Math.min(1440 - start, duration + (event.key === "ArrowUp" ? -5 : 5)))) : duration;
            if (mode === "move" && !session.date && DAYS[nextDate.getDay()] !== session.day && !root.confirm("This is a weekly session. Moving it to another weekday changes its recurring weekly day. Continue?")) return;
            saveEdit(session, localISO(nextDate), nextStart, nextDuration);
          });
          block.appendChild(handle);
        };
        addHandle("move", "⠿", `Move ${session.subject || session.topic || "study session"} on the calendar`, "gco-calendar-move-grip");
        addHandle("resize", "↕", `Change duration for ${session.subject || session.topic || "study session"}`, "gco-calendar-resize-grip");
      });
    }
    const observer = new root.MutationObserver(addHandles); observer.observe(panel, { childList: true, subtree: true }); addHandles();
    doc.addEventListener("pointermove", moveGesture, { passive: false });
    doc.addEventListener("pointerup", event => finishGesture(event, false));
    doc.addEventListener("pointercancel", event => finishGesture(event, true));
    const details = doc.querySelector(".gco-session-details");
    if (details) {
      try { if (root.sessionStorage.getItem(DETAILS_REOPEN_KEY) === "1") { root.sessionStorage.removeItem(DETAILS_REOPEN_KEY); details.open = true; } } catch (_) {}
      details.addEventListener("toggle", () => {
        if (details.open) {
          // No stale hidden editor is carried across calendar renders.
          const editor = doc.querySelector(".gco-safe-session-editor");
          if (editor && !editor.isConnected) editor.remove();
        }
      });
    }
    return true;
  }

  return Object.freeze({ parseISO, localISO, buildSessionSteps, prepareEdit, findConflict, startHour: START_HOUR, install });
});
