/* GCSE ONTRACK — planning, organisation and progress command centre. */
(() => {
  "use strict";
  const read = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
  const dayIds = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const pad = n => String(n).padStart(2, "0");
  const duration = s => Math.max(0, Number(s.durationMinutes) || 0);
  const DAY_MS = 86400000;
  const MAX_RECENT_ACTION_AGE_DAYS = 7;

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

  function localDateOnly(value) {
    if (dateDayIndex(value) < 0) return null;
    const [year, month, day] = String(value).split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function timestampDateOnly(value) {
    if (!value) return null;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return null;
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }

  function startOfLocalDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function currentWeekBounds(now = new Date()) {
    const start = startOfLocalDay(now);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { start, end };
  }

  function isWithinRange(date, start, end) {
    return Boolean(date && date >= start && date < end);
  }

  function sessionsForCurrentWeek(sessions, now = new Date()) {
    const { start, end } = currentWeekBounds(now);
    return (Array.isArray(sessions) ? sessions : []).filter(session => {
      if (!session || session.kind === "break") return false;
      if (session.date) {
        if (isWithinRange(localDateOnly(session.date), start, end)) return true;
        if (session.status === "completed") {
          return isWithinRange(timestampDateOnly(session.completedAt), start, end);
        }
        if (session.status === "missed") {
          return isWithinRange(timestampDateOnly(session.statusChangedAt), start, end);
        }
        return false;
      }

      // Date-less entries are legacy weekly templates. Planned entries recur weekly.
      const weekday = dayIds.indexOf(session.day);
      if (weekday < 0) return false;
      if (session.status === "planned") return true;

      // A completed or missed recurring entry counts only when its recorded
      // status event happened in the current week; old entries have no reliable
      // event date and must not inflate this week's figures.
      if (session.status === "completed") {
        return isWithinRange(timestampDateOnly(session.completedAt), start, end);
      }
      if (session.status === "missed") {
        return isWithinRange(timestampDateOnly(session.statusChangedAt), start, end);
      }
      return false;
    });
  }

  function pickNextSession(sessions, now = new Date()) {
    const next = nextOccurrences(sessions, now)[0];
    if (!next) return null;
    return {
      s: next.session,
      day: next.date.getDay(),
      dayOffset: next.dayOffset,
      start: next.start,
      dueMinutes: next.dueMinutes,
      status: next.status,
      date: next.date
    };
  }

  function formatDue(next) {
    if (!next) return "";
    const s = next.s;
    const time = pad(Math.floor(next.start / 60)) + ":" + pad(next.start % 60);
    const length = duration(s) + " minutes";
    const dayLabel = next.date
      ? next.date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })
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
    const now = new Date();
    const d = readState(), all = sessionsForCurrentWeek(d.sessions, now);
    const planned = all.filter(s => s.status === "planned"), completed = all.filter(s => s.status === "completed"), missed = all.filter(s => s.status === "missed");
    const next = pickNextSession(d.sessions, now);
    const rate = all.length ? Math.round(completed.length / all.length * 100) : 0;
    const metrics = { gcoMetricPlanned: planned.length, gcoMetricCompleted: completed.length, gcoMetricResources: d.resources.length, gcoMetricStreak: streak(d.progress), gcoMetricRate: rate + "%", gcoMetricMinutes: completed.reduce((n, s) => n + duration(s), 0) + "m", gcoWeekResourceCount: d.resources.length, gcoWeekCompletedCount: completed.length };
    Object.entries(metrics).forEach(([id, value]) => { const e = document.getElementById(id); if (e) e.textContent = value; });
    const bar = document.getElementById("gcoWeekProgress"); if (bar) bar.style.width = rate + "%";
    const cap = document.getElementById("gcoWeekProgressText"); if (cap) cap.textContent = completed.length + " of " + all.length + " sessions counted this week completed";
    const title = document.getElementById("gcoNextTitle"), detail = document.getElementById("gcoNextDetail"), action = document.getElementById("gcoNextAction");
    if (title && detail && action) {
      if (next) {
        const s = next.s;
        title.textContent = (s.subject ? s.subject + " — " : "") + (s.topic || s.title || "Study session");
        detail.textContent = formatDue(next);
        action.href = "timetable.html";
        action.textContent = next.status === "missed" || next.status === "overdue" ? "Review this session →" : "Open this session →";
      } else if (!all.length && !d.sessions.length) {
        title.textContent = "Build a realistic week"; detail.textContent = "Choose your subjects, topics and available study windows. You can adjust every session later.";
        action.href = "plan.html"; action.textContent = "Set up my planner →";
      } else {
        title.textContent = "No upcoming session is scheduled";
        detail.textContent = "Review your progress or add the next specific topic you need to work on.";
        action.href = "plan.html"; action.textContent = "Plan my next session →";
      }
    }
    const status = document.getElementById("gcoHomeStatus");
    if (status) status.textContent = missed.length ? "A missed session needs attention" : (next?.status === "overdue" ? "A planned session is overdue" : (next ? "Your next session" : (d.sessions.length ? "No upcoming session scheduled" : "Start with a plan")));
    const context = document.getElementById("gcoHomeContext");
    if (context) {
      if (!d.subjects.length) context.textContent = "Start with your subjects and exam boards. Your plan is stored in this browser; export backups before changing device.";
      else if (missed.length) context.textContent = missed.length + " session(s) marked missed this week need rescheduling or a conscious decision to leave them. Keep the plan realistic.";
      else if (!d.resources.length) context.textContent = "Your plan is in place. Save the third-party resources you actually use, then attach them to the right topic sessions.";
      else context.textContent = "Your plan, saved resources and completed sessions are connected. Use the timetable to act, then review progress.";
    }
  }

  function escapeText(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[character]));
  }

  function nextOccurrences(sessions, now = new Date()) {
    const today = startOfLocalDay(now);
    const todayISO = localISODate(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    return (Array.isArray(sessions) ? sessions : []).filter(session => session && session.kind !== "break" && session.status !== "completed")
      .map(session => {
        if (session.status !== "planned" && session.status !== "missed") return null;
        const start = Math.max(0, Math.min(1439, Number(session.startMinutes) || 0));
        let date;

        if (session.date) {
          date = localDateOnly(session.date);
          if (!date) return null;
        } else {
          const weekday = dayIds.indexOf(session.day);
          if (weekday < 0) return null;

          if (session.status === "missed") {
            // Old weekly "missed" flags have no event date. Exclude them rather
            // than presenting a stale item as if it were missed this week.
            const markedAt = timestampDateOnly(session.statusChangedAt);
            if (!markedAt) return null;
            date = markedAt;
          } else {
            let offset = (weekday - now.getDay() + 7) % 7;
            if (offset === 0 && start < nowMinutes) offset = 7;
            date = new Date(today);
            date.setDate(date.getDate() + offset);
          }
        }

        const dayOffset = Math.round((date.getTime() - today.getTime()) / DAY_MS);
        const dueMinutes = dayOffset * 1440 + start - nowMinutes;
        const status = session.status === "missed" ? "missed" : (session.date && dueMinutes < 0 ? "overdue" : "planned");
        if ((status === "missed" || status === "overdue") && dayOffset < -MAX_RECENT_ACTION_AGE_DAYS) return null;
        if (dayOffset > 0 && status === "missed") return null;
        return { session, date, dateISO: localISODate(date), dayOffset, start, dueMinutes, status };
      })
      .filter(Boolean)
      .sort((a, b) => {
        const priority = { missed: 0, overdue: 1, planned: 2 };
        const byPriority = priority[a.status] - priority[b.status];
        if (byPriority) return byPriority;
        if (a.status === "missed" || a.status === "overdue") {
          return b.dueMinutes - a.dueMinutes || a.start - b.start;
        }
        return a.dueMinutes - b.dueMinutes || a.start - b.start;
      });
  }

  function renderHomeUpcoming() {
    const host = document.getElementById("gcoHomeDashboard");
    if (!host || document.getElementById("gcoHomeUpcoming")) return;
    const state = readState();
    const now = new Date();
    const items = nextOccurrences(state.sessions, now).slice(0, 5);
    const todayISO = localISODate(now);
    const section = document.createElement("section");
    section.id = "gcoHomeUpcoming";
    section.className = "gco-home-section gco-upcoming-section";
    const heading = document.createElement("div");
    heading.className = "gco-section-head";
    const intro = document.createElement("div");
    const kicker = document.createElement("span"); kicker.className = "gco-kicker"; kicker.textContent = "YOUR NEXT ACTIONS";
    const title = document.createElement("h2"); title.textContent = "Today and coming up";
    const description = document.createElement("p"); description.textContent = "Recent items needing attention and the next sessions on your schedule.";
    intro.append(kicker, title, description);
    const open = document.createElement("a"); open.href = "timetable.html"; open.textContent = "Open calendar →";
    heading.append(intro, open);
    section.appendChild(heading);
    const list = document.createElement("div"); list.className = "gco-upcoming-list";
    if (!items.length) {
      const empty = document.createElement("div"); empty.className = "gco-upcoming-empty";
      const strong = document.createElement("strong"); strong.textContent = "Nothing scheduled next";
      const copy = document.createElement("p"); copy.textContent = "Choose one topic, then give it a date and a realistic amount of time.";
      const action = document.createElement("a"); action.className = "btn"; action.href = "plan.html"; action.textContent = "Plan a study session →";
      empty.append(strong, copy, action); list.appendChild(empty);
    } else {
      items.forEach(item => {
        const card = document.createElement("article");
        card.className = `gco-upcoming-card status-${item.status}`;
        const dateBlock = document.createElement("div"); dateBlock.className = "gco-upcoming-date";
        const date = document.createElement("strong");
        date.textContent = item.dateISO === todayISO ? "Today" : item.date.toLocaleDateString("en-GB", { weekday: "short" });
        const monthDay = document.createElement("span"); monthDay.textContent = item.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
        dateBlock.append(date, monthDay);
        const body = document.createElement("div"); body.className = "gco-upcoming-body";
        const name = document.createElement("strong"); name.textContent = `${item.session.subject ? item.session.subject + " · " : ""}${item.session.topic || item.session.title || "Study session"}`;
        const when = document.createElement("span"); when.textContent = `${pad(Math.floor(item.start / 60))}:${pad(item.start % 60)} · ${duration(item.session)} minutes`;
        body.append(name, when);
        const status = document.createElement("span"); status.className = "gco-upcoming-status";
        status.textContent = item.status === "missed" ? "Missed" : item.status === "overdue" ? "Overdue" : "Planned";
        const link = document.createElement("a"); link.className = "gco-upcoming-open"; link.href = "timetable.html"; link.textContent = "Open →";
        card.append(dateBlock, body, status, link); list.appendChild(card);
      });
    }
    section.appendChild(list);

    const evidenceStore = read("gcoLearningEvidence_v1") || {};
    const evidenceRows = Array.isArray(evidenceStore.records) ? evidenceStore.records : [];
    const latestEvidence = new Map();
    evidenceRows.forEach(record => {
      if (!record || !record.subject || !record.topic) return;
      const key = `${String(record.subject).toLowerCase()}\u0000${String(record.topic).toLowerCase()}`;
      const prior = latestEvidence.get(key);
      if (!prior || String(record.createdAt || "").localeCompare(String(prior.createdAt || "")) >= 0) latestEvidence.set(key, record);
    });
    const attention = [...latestEvidence.values()]
      .filter(record => record.outcome === "practice" || record.outcome === "fundamentals" || (record.nextReview && record.nextReview <= todayISO))
      .sort((a, b) => String(a.nextReview || "9999-99-99").localeCompare(String(b.nextReview || "9999-99-99")))
      .slice(0, 3);
    const reviewPanel = document.createElement("div");
    reviewPanel.className = "gco-home-review-panel";
    const reviewTitle = document.createElement("strong"); reviewTitle.textContent = "Topics to revisit";
    const reviewCopy = document.createElement("p");
    reviewCopy.textContent = attention.length ? "Use your latest practice results to decide what deserves another session." : (evidenceRows.length ? "Your recorded topics are currently secure. Keep checking them with retrieval practice." : "After a session, record what your practice showed you. ONTRACK will surface topics that need another look.");
    reviewPanel.append(reviewTitle, reviewCopy);
    if (attention.length) {
      const reviewList = document.createElement("div"); reviewList.className = "gco-home-review-list";
      attention.forEach(record => {
        const link = document.createElement("a");
        link.href = `progress.html?subject=${encodeURIComponent(record.subject)}&topic=${encodeURIComponent(record.topic)}`;
        link.textContent = `${record.subject} · ${record.topic}`;
        const tag = document.createElement("span");
        tag.textContent = record.outcome === "fundamentals" ? "Revisit basics" : record.outcome === "practice" ? "More practice" : "Review due";
        link.appendChild(tag); reviewList.appendChild(link);
      });
      reviewPanel.appendChild(reviewList);
    }
    section.appendChild(reviewPanel);
    const metrics = host.querySelector(".gco-home-metrics");
    if (metrics && metrics.parentNode) metrics.insertAdjacentElement("afterend", section);
    else host.appendChild(section);
  }

  function updateHomeNavigationCopy() {
    const descriptions = {
      "plan.html": "Choose a subject, topic, date, start time and duration. Conflicts are checked before anything is saved.",
      "timetable.html": "See sessions on a calendar, then edit their date, start time or duration.",
      "progress.html": "Record what you understand, what needs practice and what to revisit next."
    };
    Object.entries(descriptions).forEach(([href, text]) => {
      const card = document.querySelector(`.gco-shortcut[href="${href}"]`);
      const spans = card ? card.querySelectorAll("span") : [];
      if (spans.length) spans[spans.length - 1].textContent = text;
    });
  }

  function ensureLearningEvidenceModule() {
    if (!document.getElementById("quickActions") || document.getElementById("gcoLearningEvidenceLoader")) return;
    const script = document.createElement("script");
    script.id = "gcoLearningEvidenceLoader";
    script.src = "js/ontrack-learning-evidence.js";
    script.async = true;
    document.body.appendChild(script);
  }

  function ensureExperienceStyles() {
    if (document.querySelector('link[data-gco-experience="true"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "css/ontrack-experience.css";
    link.dataset.gcoExperience = "true";
    document.head.appendChild(link);
  }

  function renderProgressOverview() {
    const marker = document.getElementById("quickActions"); if (!marker || document.getElementById("gcoScheduleProgress")) return;
    const now = new Date();
    const d = readState(), all = sessionsForCurrentWeek(d.sessions, now), planned = all.filter(s => s.status === "planned"), completed = all.filter(s => s.status === "completed"), missed = all.filter(s => s.status === "missed");
    const rate = all.length ? Math.round(completed.length / all.length * 100) : 0, minutes = completed.reduce((n, s) => n + duration(s), 0);
    const panel = document.createElement("section"); panel.id = "gcoScheduleProgress"; panel.className = "gco-progress-overview";
    panel.innerHTML = '<div class="gco-section-head"><div><span class="gco-kicker">CONNECTED TO YOUR TIMETABLE</span><h2>This week’s plan progress</h2><p>Sessions are counted by their scheduled date, or by their completion/marking date when updated outside that week.</p></div><a href="timetable.html">Manage timetable →</a></div><div class="gco-progress-stats"><div><strong>' + completed.length + '</strong><span>Completed</span></div><div><strong>' + planned.length + '</strong><span>Still planned</span></div><div><strong>' + missed.length + '</strong><span>Missed</span></div><div><strong>' + minutes + '</strong><span>Minutes completed</span></div></div><div class="gco-progress-track"><span style="width:' + rate + '%"></span></div><p class="gco-progress-caption">' + rate + '% of this week’s recorded sessions completed</p>';
    marker.parentNode.insertBefore(panel, marker);
  }

  if (typeof window !== "undefined" && window.__GCO_HOME_TEST_MODE__ === true) {
    window.GCOHomeDashboardTest = Object.freeze({ pickNextSession, formatDue, nextOccurrences, sessionsForCurrentWeek, currentWeekBounds });
  }
  document.addEventListener("DOMContentLoaded", () => {
    ensureExperienceStyles();
    renderHome();
    renderHomeUpcoming();
    updateHomeNavigationCopy();
    renderProgressOverview();
    ensureLearningEvidenceModule();
  });
})();
