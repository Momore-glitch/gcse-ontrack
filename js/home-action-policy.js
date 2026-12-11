/* GCSE ONTRACK — evidence-led homepage action hierarchy.
 * Outstanding work always takes priority over future planned sessions.
 * No overdue or missed session is silently discarded because of its age.
 */
(() => {
  "use strict";

  const DAY_IDS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DAY_NAMES = {
    Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3,
    Thursday: 4, Friday: 5, Saturday: 6
  };
  const MINUTE_MS = 60_000;

  function validLocalDate(value) {
    const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.getFullYear() === Number(match[1]) &&
      date.getMonth() === Number(match[2]) - 1 &&
      date.getDate() === Number(match[3]) ? date : null;
  }

  function localDateFromTimestamp(value) {
    if (!value) return null;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return null;
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }

  function dayIndex(value) {
    if (DAY_IDS.includes(value)) return DAY_IDS.indexOf(value);
    if (Object.prototype.hasOwnProperty.call(DAY_NAMES, value)) return DAY_NAMES[value];
    return -1;
  }

  function startMinutes(session) {
    const value = Number(session && session.startMinutes);
    return Number.isFinite(value) ? Math.max(0, Math.min(1439, value)) : 0;
  }

  function candidateFor(session, now = new Date()) {
    if (!session || session.kind === "break") return null;
    const status = session.status || "planned";
    if (status !== "planned" && status !== "missed") return null;

    const start = startMinutes(session);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    let date;

    if (session.date) {
      date = validLocalDate(session.date);
      if (!date) return null;
    } else if (status === "missed") {
      // Status changes are dated by storage.js. For older records without a
      // timestamp, use the most recent occurrence of the saved weekday.
      date = localDateFromTimestamp(session.statusChangedAt);
      if (!date) {
        const weekday = dayIndex(session.day);
        if (weekday < 0) return null;
        let daysAgo = (now.getDay() - weekday + 7) % 7;
        if (daysAgo === 0 && start >= nowMinutes) daysAgo = 7;
        date = new Date(today);
        date.setDate(date.getDate() - daysAgo);
      }
    } else {
      const weekday = dayIndex(session.day);
      if (weekday < 0) return null;
      let offset = (weekday - now.getDay() + 7) % 7;
      // A weekly template whose time has passed today belongs to its next
      // weekly occurrence; it is not an overdue one-off appointment.
      if (offset === 0 && start < nowMinutes) offset = 7;
      date = new Date(today);
      date.setDate(date.getDate() + offset);
    }

    const dueAt = new Date(date.getFullYear(), date.getMonth(), date.getDate(),
      Math.floor(start / 60), start % 60, 0, 0);
    const dueMinutes = Math.ceil((dueAt.getTime() - now.getTime()) / MINUTE_MS);

    if (status === "missed") {
      // A future-dated missed flag is inconsistent; do not present it as past work.
      if (dueMinutes > 0) return null;
      return { session, date, startMinutes: start, dueMinutes, dueAt, status: "missed" };
    }

    const isDated = Boolean(session.date);
    if (isDated && dueMinutes < 0) {
      return { session, date, startMinutes: start, dueMinutes, dueAt, status: "overdue" };
    }
    return { session, date, startMinutes: start, dueMinutes, dueAt, status: "planned" };
  }

  function compareCandidates(a, b) {
    const priority = { missed: 0, overdue: 1, planned: 2 };
    const byPriority = priority[a.status] - priority[b.status];
    if (byPriority) return byPriority;
    if (a.status !== "planned") return a.dueAt - b.dueAt || a.startMinutes - b.startMinutes;
    return a.dueMinutes - b.dueMinutes || a.startMinutes - b.startMinutes;
  }

  function pickNextAction(sessions, now = new Date()) {
    return (Array.isArray(sessions) ? sessions : [])
      .map(session => candidateFor(session, now))
      .filter(Boolean)
      .sort(compareCandidates)[0] || null;
  }

  function pickNextPlannedSession(sessions, now = new Date()) {
    return (Array.isArray(sessions) ? sessions : [])
      .map(session => candidateFor(session, now))
      .filter(candidate => candidate && candidate.status === "planned")
      .sort(compareCandidates)[0] || null;
  }

  function sessionTitle(session) {
    const subject = String(session && session.subject || "").trim();
    const topic = String(session && (session.topic || session.title) || "Study session").trim();
    return subject ? `${subject} — ${topic}` : topic;
  }

  function sessionDetail(candidate) {
    const date = candidate.date.toLocaleDateString("en-GB", {
      weekday: "short", day: "numeric", month: "short"
    });
    const hours = String(Math.floor(candidate.startMinutes / 60)).padStart(2, "0");
    const minutes = String(candidate.startMinutes % 60).padStart(2, "0");
    const duration = Math.max(5, Number(candidate.session.durationMinutes) || 25);
    const state = candidate.status === "missed" ? "Missed · " : candidate.status === "overdue" ? "Overdue · " : "";
    return `${state}${date} · ${hours}:${minutes} · ${duration} minutes`;
  }

  function setText(doc, id, value) {
    const element = doc.getElementById(id);
    if (element) element.textContent = value;
  }

  function makeUpcomingCard(doc, candidate, now) {
    const card = doc.createElement("article");
    card.className = `gco-upcoming-card status-${candidate.status}`;
    const dateBlock = doc.createElement("div");
    dateBlock.className = "gco-upcoming-date";
    const day = doc.createElement("strong");
    const isToday = candidate.date.getFullYear() === now.getFullYear() &&
      candidate.date.getMonth() === now.getMonth() && candidate.date.getDate() === now.getDate();
    day.textContent = isToday ? "Today" : candidate.date.toLocaleDateString("en-GB", { weekday: "short" });
    const monthDay = doc.createElement("span");
    monthDay.textContent = candidate.date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    dateBlock.append(day, monthDay);

    const body = doc.createElement("div");
    body.className = "gco-upcoming-body";
    const name = doc.createElement("strong");
    name.textContent = sessionTitle(candidate.session);
    const time = doc.createElement("span");
    time.textContent = `${String(Math.floor(candidate.startMinutes / 60)).padStart(2, "0")}:${String(candidate.startMinutes % 60).padStart(2, "0")} · ${Math.max(5, Number(candidate.session.durationMinutes) || 25)} minutes`;
    body.append(name, time);

    const status = doc.createElement("span");
    status.className = "gco-upcoming-status";
    status.textContent = candidate.status === "missed" ? "Missed" : candidate.status === "overdue" ? "Overdue" : "Planned";
    const link = doc.createElement("a");
    link.className = "gco-upcoming-open";
    link.href = "timetable.html";
    link.textContent = candidate.status === "planned" ? "Open →" : "Review →";
    card.append(dateBlock, body, status, link);
    return card;
  }

  function renderNeedsAttention(doc, sessions, now) {
    const upcoming = doc.getElementById("gcoHomeUpcoming");
    if (!upcoming) return;
    let section = doc.getElementById("gcoHomeNeedsAttention");
    if (!section) {
      section = doc.createElement("section");
      section.id = "gcoHomeNeedsAttention";
      section.className = "gco-home-section gco-needs-attention";
      section.setAttribute("aria-labelledby", "gcoHomeNeedsAttentionTitle");
      const heading = doc.createElement("div");
      heading.className = "gco-section-head";
      const intro = doc.createElement("div");
      const kicker = doc.createElement("span");
      kicker.className = "gco-kicker";
      kicker.textContent = "NEEDS ATTENTION";
      const title = doc.createElement("h2");
      title.id = "gcoHomeNeedsAttentionTitle";
      const description = doc.createElement("p");
      description.textContent = "Review these sessions, mark them complete or reschedule them. They remain visible until you deal with them.";
      intro.append(kicker, title, description);
      const link = doc.createElement("a");
      link.href = "timetable.html";
      link.textContent = "Open timetable →";
      heading.append(intro, link);
      const list = doc.createElement("div");
      list.className = "gco-upcoming-list";
      section.append(heading, list);
    }

    const items = (Array.isArray(sessions) ? sessions : [])
      .map(session => candidateFor(session, now))
      .filter(candidate => candidate && candidate.status !== "planned")
      .sort(compareCandidates);
    const title = section.querySelector("#gcoHomeNeedsAttentionTitle");
    const list = section.querySelector(".gco-upcoming-list");
    if (title) title.textContent = items.length === 1 ? "One session needs attention" : `${items.length} sessions need attention`;
    if (list) {
      list.replaceChildren();
      if (!items.length) {
        const empty = doc.createElement("div");
        empty.className = "gco-upcoming-empty";
        const strong = doc.createElement("strong");
        strong.textContent = "Nothing overdue";
        const copy = doc.createElement("p");
        copy.textContent = "Your past sessions have been dealt with. Keep following your next planned session.";
        empty.append(strong, copy);
        list.appendChild(empty);
      } else {
        items.forEach(item => list.appendChild(makeUpcomingCard(doc, item, now)));
      }
    }
    if (!section.parentNode) upcoming.insertAdjacentElement("beforebegin", section);
    section.hidden = items.length === 0;
  }

  function renderUpcomingSessions(doc, sessions, now) {
    const host = doc.querySelector("#gcoHomeUpcoming .gco-upcoming-list");
    if (!host) return;
    const items = (Array.isArray(sessions) ? sessions : [])
      .map(session => candidateFor(session, now))
      .filter(candidate => candidate && candidate.status === "planned")
      .sort(compareCandidates)
      .slice(0, 5);
    host.replaceChildren();
    const description = doc.querySelector("#gcoHomeUpcoming .gco-section-head p");
    if (description) description.textContent = "Your next planned sessions, in chronological order.";
    if (!items.length) {
      const empty = doc.createElement("div");
      empty.className = "gco-upcoming-empty";
      const strong = doc.createElement("strong");
      strong.textContent = "No future sessions scheduled";
      const copy = doc.createElement("p");
      copy.textContent = "Choose a topic and add a realistic date and time to keep your plan moving.";
      const action = doc.createElement("a");
      action.className = "btn";
      action.href = "plan.html";
      action.textContent = "Plan the next session →";
      empty.append(strong, copy, action);
      host.appendChild(empty);
      return;
    }
    items.forEach(item => host.appendChild(makeUpcomingCard(doc, item, now)));
  }

  function apply(doc, win, now = new Date()) {
    const host = doc.getElementById("gcoHomeDashboard");
    if (!host || doc.documentElement.dataset.gcoHomeActionPolicyApplied === "true") return;
    doc.documentElement.dataset.gcoHomeActionPolicyApplied = "true";

    let model = {};
    try {
      model = JSON.parse(win.localStorage.getItem("gcoStudyPlanner_v1") || "{}");
    } catch (_) {
      model = {};
    }
    const sessions = Array.isArray(model.sessions) ? model.sessions : [];
    const candidates = sessions.map(session => candidateFor(session, now)).filter(Boolean);
    const attentionCount = candidates.filter(item => item.status !== "planned").length;
    const next = pickNextAction(sessions, now);

    if (next) {
      const urgent = next.status === "missed" || next.status === "overdue";
      setText(doc, "gcoHomeStatus", next.status === "missed" ? "A MISSED SESSION NEEDS REVIEW" : next.status === "overdue" ? "A PLANNED SESSION IS OVERDUE" : "YOUR NEXT SCHEDULED SESSION");
      setText(doc, "gcoNextTitle", sessionTitle(next.session));
      setText(doc, "gcoNextDetail", sessionDetail(next));
      const action = doc.getElementById("gcoNextAction");
      if (action) {
        action.href = "timetable.html";
        action.textContent = urgent ? "Review this session →" : "Open my timetable →";
      }
    } else {
      setText(doc, "gcoHomeStatus", "PLAN YOUR NEXT STEP");
      setText(doc, "gcoNextTitle", "Nothing upcoming is scheduled");
      setText(doc, "gcoNextDetail", "Choose one specific topic and give it a realistic place in your week.");
      const action = doc.getElementById("gcoNextAction");
      if (action) {
        action.href = "plan.html";
        action.textContent = "Plan my next session →";
      }
    }

    // Re-purpose the old resource-count tile for actionable outstanding work.
    const attentionValue = doc.getElementById("gcoMetricResources");
    if (attentionValue) attentionValue.textContent = String(attentionCount);
    const attentionLabel = attentionValue && attentionValue.parentElement && attentionValue.parentElement.querySelector("span");
    if (attentionLabel) attentionLabel.textContent = "Needs attention";

    renderNeedsAttention(doc, sessions, now);
    renderUpcomingSessions(doc, sessions, now);
  }

  if (typeof window !== "undefined" && window.__GCO_HOME_ACTION_TEST_MODE__ === true) {
    window.GCOHomeActionPolicyTest = Object.freeze({
      candidateFor, pickNextAction, pickNextPlannedSession, sessionTitle, sessionDetail
    });
    return;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => apply(document, window), { once: true });
    } else {
      apply(document, window);
    }
  }
})();
