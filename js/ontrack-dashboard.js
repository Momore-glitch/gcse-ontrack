/* GCSE ONTRACK — planning, organisation and progress command centre. */
(() => {
  "use strict";
  const read = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
  const dayIds = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const pad = n => String(n).padStart(2, "0");
  const duration = s => Math.max(0, Number(s.durationMinutes) || 0);

  function localISODate(date) {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  function dateDayIndex(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return -1;
    const date = new Date(`${value}T12:00:00`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return -1;
    return date.getDay();
  }

  function pickNextSession(sessions, now = new Date()) {
    const list = Array.isArray(sessions) ? sessions : [];
    const today = now.getDay();
    const todayISO = localISODate(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const missed = [];
    const overdue = [];
    const planned = [];

    list.forEach(session => {
      if (!session || session.kind === "break") return;
      const start = Number.isFinite(Number(session.startMinutes))
        ? Math.max(0, Math.min(1439, Number(session.startMinutes)))
        : 0;

      if (session.date) {
        const day = dateDayIndex(session.date);
        if (day < 0) return;
        const dayOffset = Math.round((new Date(`${session.date}T12:00:00`).getTime() - new Date(`${todayISO}T12:00:00`).getTime()) / 86400000);
        const dueMinutes = dayOffset * 1440 + start - nowMinutes;
        const item = { s: session, day, dayOffset, start, dueMinutes };
        if (session.status === "missed") missed.push({ ...item, status: "missed" });
        else if (session.status === "planned" && dueMinutes < 0) overdue.push({ ...item, status: "overdue" });
        else if (session.status === "planned") planned.push({ ...item, status: "planned" });
        return;
      }

      // Backwards compatibility for older weekly entries that do not have dates.
      const day = dayIds.indexOf(session.day);
      if (day < 0) return;
      let dayOffset = (day - today + 7) % 7;
      if (session.status === "missed") {
        missed.push({ s: session, day, dayOffset, start, dueMinutes: dayOffset * 1440 + start - nowMinutes, status: "missed" });
        return;
      }
      if (session.status !== "planned") return;
      // A date-less weekly entry keeps its former recurring-week behaviour.
      if (dayOffset === 0 && start < nowMinutes) dayOffset = 7;
      planned.push({ s: session, day, dayOffset, start, dueMinutes: dayOffset * 1440 + start - nowMinutes, status: "planned" });
    });

    const byDueTime = (a, b) => a.dueMinutes - b.dueMinutes || a.start - b.start;
    missed.sort(byDueTime);
    overdue.sort(byDueTime);
    planned.sort(byDueTime);
    return missed[0] || overdue[0] || planned[0] || null;
  }

  function formatDue(next) {
    if (!next) return "";
    const s = next.s;
    const time = pad(Math.floor(next.start / 60)) + ":" + pad(next.start % 60);
    const length = duration(s) + " minutes";
    const dayLabel = s.date
      ? new Date(`${s.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })
      : dayNames[next.day];
    if (next.status === "missed") return "Missed · " + dayLabel + " · " + time + " · " + length;
    if (next.status === "overdue") return "Overdue · " + dayLabel + " · " + time + " · " + length;

    const mins = Math.max(0, next.dueMinutes);
    let when;
    if (mins < 60) {
      when = mins === 0 ? "Due now" : "In " + mins + (mins === 1 ? " minute" : " minutes");
    } else if (mins < 1440) {
      const hours = Math.floor(mins / 60);
      const remainder = mins % 60;
      when = "In " + hours + (hours === 1 ? " hour" : " hours") +
        (remainder ? " " + remainder + (remainder === 1 ? " minute" : " minutes") : "");
    } else if (next.dayOffset === 1) {
      when = "Tomorrow";
    } else {
      when = "In " + Math.floor(mins / 1440) + " days";
    }
    return when + " · " + dayLabel + " · " + time + " · " + length;
  }

  function readState() {
    const model = read("gcoStudyPlanner_v1") || {};
    const progressRaw = read("progressData");
    return {
      model, sessions: Array.isArray(model.sessions) ? model.sessions : [],
      subjects: Array.isArray(model.subjects) ? model.subjects : [],
      progress: Array.isArray(progressRaw) ? (progressRaw[0] || {}) : (progressRaw || {}),
      resources: (Array.isArray(read("resources")) ? read("resources") : []).filter(x => x && !x.deleted && !x.archived)
    };
  }

  function streak(p) {
    const set = new Set([...(Array.isArray(p.activeDays) ? p.activeDays : []), ...(Array.isArray(p.history) ? p.history : [])].map(x => String(x).slice(0, 10)));
    const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const shift = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    let cursor = set.has(iso(new Date())) ? new Date() : shift(new Date(), -1), total = 0;
    while (set.has(iso(cursor))) { total++; cursor = shift(cursor, -1); }
    return total;
  }

  function renderHome() {
    const host = document.getElementById("gcoHomeDashboard"); if (!host) return;
    const d = readState(), all = d.sessions.filter(s => s && s.kind !== "break");
    const planned = all.filter(s => s.status === "planned"), completed = all.filter(s => s.status === "completed"), missed = all.filter(s => s.status === "missed");
    const next = pickNextSession(all, new Date());
    const rate = all.length ? Math.round(completed.length / all.length * 100) : 0;
    const metrics = { gcoMetricPlanned: planned.length, gcoMetricCompleted: completed.length, gcoMetricResources: d.resources.length, gcoMetricStreak: streak(d.progress), gcoMetricRate: rate + "%", gcoMetricMinutes: completed.reduce((n, s) => n + duration(s), 0) + "m", gcoWeekResourceCount: d.resources.length, gcoWeekCompletedCount: completed.length };
    Object.entries(metrics).forEach(([id, value]) => { const e = document.getElementById(id); if (e) e.textContent = value; });
    const bar = document.getElementById("gcoWeekProgress"); if (bar) bar.style.width = rate + "%";
    const cap = document.getElementById("gcoWeekProgressText"); if (cap) cap.textContent = completed.length + " of " + all.length + " planned sessions completed";
    const title = document.getElementById("gcoNextTitle"), detail = document.getElementById("gcoNextDetail"), action = document.getElementById("gcoNextAction");
    if (title && detail && action) {
      if (next) {
        const s = next.s;
        title.textContent = (s.subject ? s.subject + " — " : "") + (s.topic || s.title || "Study session");
        detail.textContent = formatDue(next);
        action.href = "timetable.html";
        action.textContent = next.status === "missed" || next.status === "overdue" ? "Review this session →" : "Open this session →";
      } else if (!all.length) {
        title.textContent = "Build a realistic week"; detail.textContent = "Choose your subjects, topics and available study windows. You can adjust every session later.";
        action.href = "plan.html"; action.textContent = "Set up my planner →";
      } else {
        title.textContent = "Your planned sessions are up to date"; detail.textContent = "Review your activity and decide what deserves attention next.";
        action.href = "progress.html"; action.textContent = "Review my progress →";
      }
    }
    const status = document.getElementById("gcoHomeStatus");
    if (status) status.textContent = missed.length ? "A missed session needs attention" : (next?.status === "overdue" ? "A planned session is overdue" : (next ? "Your next session" : (all.length ? "All planned sessions up to date" : "Start with a plan")));
    const context = document.getElementById("gcoHomeContext");
    if (context) {
      if (!d.subjects.length) context.textContent = "Start with your subjects and exam boards. Your plan is stored in this browser; export backups before changing device.";
      else if (missed.length) context.textContent = missed.length + " session(s) need rescheduling or a conscious decision to leave them. Keep the plan realistic.";
      else if (!d.resources.length) context.textContent = "Your plan is in place. Save the third-party resources you actually use, then attach them to the right topic sessions.";
      else context.textContent = "Your plan, saved resources and completed sessions are connected. Use the timetable to act, then review progress.";
    }
  }

  function renderProgressOverview() {
    const marker = document.getElementById("quickActions"); if (!marker || document.getElementById("gcoScheduleProgress")) return;
    const d = readState(), all = d.sessions.filter(s => s && s.kind !== "break"), planned = all.filter(s => s.status === "planned"), completed = all.filter(s => s.status === "completed"), missed = all.filter(s => s.status === "missed");
    const rate = all.length ? Math.round(completed.length / all.length * 100) : 0, minutes = completed.reduce((n, s) => n + duration(s), 0);
    const panel = document.createElement("section"); panel.id = "gcoScheduleProgress"; panel.className = "gco-progress-overview";
    panel.innerHTML = '<div class="gco-section-head"><div><span class="gco-kicker">CONNECTED TO YOUR TIMETABLE</span><h2>Weekly plan progress</h2><p>These figures come from sessions you mark in your timetable, not predicted grades.</p></div><a href="timetable.html">Manage timetable →</a></div><div class="gco-progress-stats"><div><strong>' + completed.length + '</strong><span>Completed</span></div><div><strong>' + planned.length + '</strong><span>Still planned</span></div><div><strong>' + missed.length + '</strong><span>Missed</span></div><div><strong>' + minutes + '</strong><span>Minutes completed</span></div></div><div class="gco-progress-track"><span style="width:' + rate + '%"></span></div><p class="gco-progress-caption">' + rate + '% of recorded sessions completed</p>';
    marker.parentNode.insertBefore(panel, marker);
  }

  if (typeof window !== "undefined" && window.__GCO_HOME_TEST_MODE__ === true) {
    window.GCOHomeDashboardTest = Object.freeze({ pickNextSession, formatDue });
  }
  document.addEventListener("DOMContentLoaded", () => { renderHome(); renderProgressOverview(); });
})();
