/* GCSE ONTRACK — responsive, date-aware study calendar.
 * Keeps the existing planner model and older session cards as a detail layer.
 * Calendar edits are explicit, touch-friendly and conflict-checked.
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
  const START_HOUR = 6;
  const END_HOUR = 24;
  const PIXELS_PER_MINUTE = 1.5;
  const MINUTES_VISIBLE = (END_HOUR - START_HOUR) * 60 * PIXELS_PER_MINUTE;
  const DURATIONS = [15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 120];

  function localISO(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function parseISO(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
    const [y, m, d] = value.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
  }
  function addDays(date, amount) {
    const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    result.setDate(result.getDate() + amount);
    return result;
  }
  function mondayOf(date) {
    const offset = (date.getDay() + 6) % 7;
    return addDays(date, -offset);
  }
  function weekDates(anchor) {
    const monday = mondayOf(anchor);
    return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  }
  function timeLabel(minutes) {
    const value = Math.max(0, Number(minutes) || 0);
    return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  }
  function overlaps(startA, durationA, startB, durationB) {
    return startA < startB + durationB && startA + durationA > startB;
  }
  function sessionsForDate(sessions, date) {
    const iso = localISO(date);
    const day = DAYS[date.getDay()];
    return (Array.isArray(sessions) ? sessions : []).filter(session => {
      if (!session) return false;
      return session.date ? session.date === iso : session.day === day;
    }).sort((a, b) => (Number(a.startMinutes) || 0) - (Number(b.startMinutes) || 0));
  }
  function findConflict(sessions, date, start, duration, exceptId = "") {
    const day = DAYS[date.getDay()];
    const iso = localISO(date);
    return (Array.isArray(sessions) ? sessions : []).find(session => {
      if (!session || session.id === exceptId) return false;
      const sameDate = session.date ? session.date === iso : session.day === day;
      if (!sameDate) return false;
      return overlaps(start, duration, Number(session.startMinutes) || 0, Number(session.durationMinutes) || 25);
    }) || null;
  }

  function install(root) {
    const doc = root.document;
    const panel = doc.getElementById("gcoCalendarPanel");
    if (!panel || panel.dataset.installed === "true") return;
    panel.dataset.installed = "true";

    const $ = id => doc.getElementById(id);
    const el = (tag, className, value) => {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (value !== undefined) node.textContent = String(value);
      return node;
    };
    const button = (label, className, handler) => {
      const node = el("button", className || "btn secondary small", label);
      node.type = "button";
      node.addEventListener("click", handler);
      return node;
    };
    const loadModel = () => {
      try {
        const value = JSON.parse(root.localStorage.getItem(KEY) || "{}");
        return value && typeof value === "object" && !Array.isArray(value)
          ? { ...value, sessions: Array.isArray(value.sessions) ? value.sessions : [] }
          : { sessions: [], subjects: [] };
      } catch (_) { return { sessions: [], subjects: [] }; }
    };
    const saveModel = model => {
      try {
        model.updatedAt = new Date().toISOString();
        root.localStorage.setItem(KEY, JSON.stringify(model));
        return true;
      } catch (error) {
        console.error("GCSE ONTRACK calendar could not save the session.", error);
        return false;
      }
    };

    let anchor = mondayOf(new Date());
    let activeDate = new Date();
    let view = root.matchMedia && root.matchMedia("(max-width: 700px)").matches ? "day" : "week";

    const toolbar = el("div", "gco-calendar-toolbar");
    const nav = el("div", "gco-calendar-nav");
    const prev = button("‹", "gco-calendar-arrow", () => move(-1));
    prev.setAttribute("aria-label", "Previous week");
    const range = el("strong", "gco-calendar-range");
    const next = button("›", "gco-calendar-arrow", () => move(1));
    next.setAttribute("aria-label", "Next week");
    const today = button("Today", "btn secondary small", () => { anchor = mondayOf(new Date()); activeDate = new Date(); render(); });
    nav.append(prev, range, next, today);
    const modes = el("div", "gco-calendar-modes");
    const weekMode = button("Week", "gco-calendar-mode", () => { view = "week"; render(); });
    const dayMode = button("Day", "gco-calendar-mode", () => { view = "day"; render(); });
    modes.append(weekMode, dayMode);
    toolbar.append(nav, modes);

    const dayStrip = el("div", "gco-calendar-day-strip");
    const grid = el("div", "gco-calendar-grid");
    const note = el("p", "gco-calendar-help", "Select a session to edit its date, time or duration. On a phone, use the Day view or swipe across the week.");
    panel.replaceChildren(toolbar, dayStrip, grid, note);

    function move(direction) {
      anchor = addDays(anchor, direction * 7);
      activeDate = addDays(activeDate, direction * 7);
      render();
    }
    function updateDateRange(dates) {
      const first = dates[0], last = dates[6];
      const options = { day: "numeric", month: "short" };
      range.textContent = `${first.toLocaleDateString("en-GB", options)} – ${last.toLocaleDateString("en-GB", { ...options, year: "numeric" })}`;
    }
    function showLegacyDetails(sessionId) {
      const details = doc.querySelector(".gco-session-details");
      if (details) details.open = true;
      const card = [...doc.querySelectorAll("#weeklySchedule [data-session-id]")]
        .find(item => item.dataset.sessionId === String(sessionId));
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.classList.add("gco-session-highlight");
        root.setTimeout(() => card.classList.remove("gco-session-highlight"), 1600);
      }
    }
    function openLegacyEditor(sessionId) {
      showLegacyDetails(sessionId);
      const card = [...doc.querySelectorAll("#weeklySchedule [data-session-id]")]
        .find(item => item.dataset.sessionId === String(sessionId));
      if (!card) return;
      const edit = [...card.querySelectorAll("button")].find(item => /edit \/ move|reschedule \/ edit/i.test(item.textContent || ""));
      if (edit) edit.click();
    }
    function makeEvent(session, date) {
      const start = Number(session.startMinutes) || 0;
      const duration = Number(session.durationMinutes) || 25;
      const block = el("article", `gco-calendar-event status-${session.status || "planned"}${session.kind === "break" ? " is-break" : ""}`);
      const visibleStart = Math.max(start, START_HOUR * 60);
      const visibleEnd = Math.min(start + duration, END_HOUR * 60);
      block.style.top = `${(visibleStart - START_HOUR * 60) * PIXELS_PER_MINUTE}px`;
      const visibleDuration = Math.max(0, visibleEnd - visibleStart);
      const minimumHeight = duration < 20 ? 30 : 38;
      block.style.height = `${Math.max(minimumHeight, visibleDuration * PIXELS_PER_MINUTE)}px`;
      block.dataset.sessionId = String(session.id || "");
      const openButton = el("button", "gco-calendar-open", "");
      openButton.type = "button";
      const title = el("strong", "gco-calendar-event-title", session.subject ? `${session.subject} · ${session.topic || "Study session"}` : (session.topic || session.title || "Study session"));
      const meta = el("span", "gco-calendar-event-meta", `${timeLabel(start)} · ${duration} min${session.date ? "" : " · Weekly"}`);
      const status = el("span", "gco-calendar-event-status", session.status === "completed" ? "Completed" : session.status === "missed" ? "Missed" : "Planned");
      if (duration < 20) status.hidden = true;
      openButton.append(title, meta, status);
      openButton.setAttribute("aria-label", `${session.subject || session.title || "Study session"}, ${timeLabel(start)}, ${duration} minutes, ${session.status || "planned"}. Open session controls.`);
      openButton.addEventListener("click", () => session.status === "completed" ? showLegacyDetails(session.id) : openLegacyEditor(session.id));
      block.appendChild(openButton);
      return block;
    }
    function render() {
      const dates = weekDates(anchor);
      updateDateRange(dates);
      weekMode.classList.toggle("is-active", view === "week");
      dayMode.classList.toggle("is-active", view === "day");
      weekMode.setAttribute("aria-pressed", String(view === "week"));
      dayMode.setAttribute("aria-pressed", String(view === "day"));
      grid.dataset.view = view;
      dayStrip.replaceChildren();
      dates.forEach(date => {
        const iso = localISO(date);
        const label = `${date.toLocaleDateString("en-GB", { weekday: "short" })} ${date.getDate()}`;
        const item = button(label, `gco-calendar-day-button${localISO(activeDate) === iso ? " is-active" : ""}`, () => { activeDate = date; if (root.matchMedia && root.matchMedia("(max-width: 700px)").matches) view = "day"; render(); });
        item.setAttribute("aria-pressed", String(localISO(activeDate) === iso));
        item.dataset.date = iso;
        dayStrip.appendChild(item);
      });
      const visibleDates = view === "day" ? [parseISO(localISO(activeDate)) || dates[0]] : dates;
      const timeRail = el("div", "gco-calendar-time-rail");
      timeRail.style.height = `${44 + MINUTES_VISIBLE}px`;
      timeRail.appendChild(el("div", "gco-calendar-time-spacer"));
      for (let hour = START_HOUR; hour <= END_HOUR; hour += 1) {
        const cell = el("span", "gco-calendar-hour", `${String(hour).padStart(2, "0")}:00`);
        cell.style.top = `${44 + (hour - START_HOUR) * 60 * PIXELS_PER_MINUTE}px`;
        timeRail.appendChild(cell);
      }
      grid.replaceChildren(timeRail);
      visibleDates.forEach(date => {
        const iso = localISO(date);
        const column = el("section", "gco-calendar-day-column");
        column.dataset.date = iso;
        const heading = el("header", "gco-calendar-day-heading");
        heading.append(el("strong", "", date.toLocaleDateString("en-GB", { weekday: "short" })), el("span", "", date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })));
        if (iso === localISO(new Date())) heading.classList.add("is-today");
        const timeline = el("div", "gco-calendar-timeline");
        timeline.style.height = `${MINUTES_VISIBLE}px`;
        for (let hour = 0; hour < END_HOUR - START_HOUR; hour += 1) {
          const line = el("div", "gco-calendar-hour-line");
          line.style.top = `${hour * 60 * PIXELS_PER_MINUTE}px`;
          timeline.appendChild(line);
        }
        sessionsForDate(loadModel().sessions, date).forEach(session => {
          const start = Number(session.startMinutes) || 0;
          const finish = start + (Number(session.durationMinutes) || 25);
          if (start >= END_HOUR * 60 || finish <= START_HOUR * 60) return;
          timeline.appendChild(makeEvent(session, date));
        });
        column.append(heading, timeline);
        grid.appendChild(column);
      });
      if (!visibleDates.some(date => sessionsForDate(loadModel().sessions, date).length)) {
        const empty = el("div", "gco-calendar-empty");
        empty.append(el("strong", "", "No study sessions in this view"), el("p", "", "Add a session for this date or use your planner to choose a subject and topic."));
        grid.appendChild(empty);
      }
      const currentDay = parseISO(localISO(activeDate)) || new Date();
      if (view === "day") dayStrip.setAttribute("aria-label", `Choose a day. Showing ${currentDay.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}`);
    }
    render();
    const details = doc.querySelector(".gco-session-details");
    if (details) details.open = false;
    const dateField = $("manualDate");
    if (dateField && !dateField.value) dateField.value = localISO(new Date());
    const addForm = $("manualSessionForm");
    if (addForm && dateField) {
      addForm.addEventListener("submit", event => {
        // The base planner handler handles persistence; this listener is a
        // validation guard so the date cannot be omitted or set in the past.
        const date = parseISO(dateField.value);
        if (!date || localISO(date) < localISO(new Date())) {
          event.preventDefault();
          const message = $("manualSessionMessage");
          if (message) { message.textContent = "Choose today or a future date."; message.classList.add("is-error"); }
        }
      }, true);
    }
    root.GCOCalendar = Object.freeze({ weekDates, sessionsForDate, findConflict, render });
  }

  return Object.freeze({ localISO, parseISO, addDays, mondayOf, weekDates, overlaps, sessionsForDate, findConflict, install });
});
