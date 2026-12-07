/* GCSE ONTRACK — homepage action hierarchy.
 * Upcoming planned sessions lead the dashboard; past-due work stays visible
 * in a separate review area instead of displacing the next useful action.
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

  function dayIndex(value) {
    if (DAY_IDS.includes(value)) return DAY_IDS.indexOf(value);
    if (Object.prototype.hasOwnProperty.call(DAY_NAMES, value)) return DAY_NAMES[value];
    return -1;
  }

  function startMinutes(session) {
    const value = Number(session && session.startMinutes);
    return Number.isFinite(value) ? Math.max(0, Math.min(1439, value)) : 0;
  }

  function candidateFor(session, now) {
    if (!session || session.kind === "break" || session.status !== "planned") return null;

    const start = startMinutes(session);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let date;

    if (session.date) {
      date = validLocalDate(session.date);
      if (!date || date < today) return null;
    } else {
      const weekday = dayIndex(session.day);
      if (weekday < 0) return null;
      let offset = (weekday - now.getDay() + 7) % 7;
      if (offset === 0 && start < now.getHours() * 60 + now.getMinutes()) offset = 7;
      date = new Date(today);
      date.setDate(date.getDate() + offset);
    }

    const dueAt = new Date(date.getFullYear(), date.getMonth(), date.getDate(),
      Math.floor(start / 60), start % 60, 0, 0);
    const dueMinutes = Math.ceil((dueAt.getTime() - now.getTime()) / MINUTE_MS);
    if (dueMinutes < 0) return null;

    return { session, date, startMinutes: start, dueMinutes };
  }

  function pickNextPlannedSession(sessions, now = new Date()) {
    return (Array.isArray(sessions) ? sessions : [])
      .map(session => candidateFor(session, now))
      .filter(Boolean)
      .sort((a, b) => a.dueMinutes - b.dueMinutes || a.startMinutes - b.startMinutes)[0] || null;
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
    return `${date} · ${hours}:${minutes} · ${duration} minutes`;
  }

  function setText(doc, id, value) {
    const element = doc.getElementById(id);
    if (element) element.textContent = value;
  }

  function installStyles(doc) {
    if (doc.getElementById("gcoHomeActionPolicyStyles")) return;
    const style = doc.createElement("style");
    style.id = "gcoHomeActionPolicyStyles";
    style.textContent = `
      #gcoHomeNeedsAttention{margin-top:18px;padding:16px;border:1px solid #ead8d1;border-radius:16px;background:#fff9f7}
      #gcoHomeNeedsAttention .gco-section-head{margin-bottom:12px}
      #gcoHomeNeedsAttention .gco-kicker{color:#98594d}
      #gcoHomeNeedsAttention .gco-section-head p{max-width:70ch;line-height:1.5}
      #gcoHomeNeedsAttention .gco-upcoming-card{background:#fff}
      #gcoHomeNeedsAttention .gco-upcoming-open{white-space:nowrap}
      @media(max-width:700px){#gcoHomeNeedsAttention{padding:12px}}
    `;
    doc.head.appendChild(style);
  }

  function movePastDueCards(doc) {
    const upcoming = doc.getElementById("gcoHomeUpcoming");
    if (!upcoming || doc.getElementById("gcoHomeNeedsAttention")) return;
    const sourceList = upcoming.querySelector(".gco-upcoming-list");
    if (!sourceList) return;
    const pastDue = [...sourceList.querySelectorAll(
      ".gco-upcoming-card.status-overdue, .gco-upcoming-card.status-missed"
    )];
    if (!pastDue.length) return;

    const section = doc.createElement("section");
    section.id = "gcoHomeNeedsAttention";
    section.className = "gco-home-section";
    section.setAttribute("aria-labelledby", "gcoHomeNeedsAttentionTitle");

    const heading = doc.createElement("div");
    heading.className = "gco-section-head";
    const copy = doc.createElement("div");
    const kicker = doc.createElement("span");
    kicker.className = "gco-kicker";
    kicker.textContent = "NEEDS ATTENTION";
    const title = doc.createElement("h2");
    title.id = "gcoHomeNeedsAttentionTitle";
    title.textContent = pastDue.length === 1 ? "One past session to review" : `${pastDue.length} past sessions to review`;
    const description = doc.createElement("p");
    description.textContent = "These sessions are kept separate from your upcoming schedule. Open the timetable to mark them complete or reschedule them.";
    copy.append(kicker, title, description);
    const timetableLink = doc.createElement("a");
    timetableLink.href = "timetable.html";
    timetableLink.textContent = "Review timetable →";
    heading.append(copy, timetableLink);

    const list = doc.createElement("div");
    list.className = "gco-upcoming-list";
    pastDue.forEach(card => list.appendChild(card));
    section.append(heading, list);
    upcoming.insertAdjacentElement("afterend", section);
  }

  function renderUpcomingSessions(doc, sessions, now) {
    const host = doc.querySelector("#gcoHomeUpcoming .gco-upcoming-list");
    if (!host) return;
    const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const items = (Array.isArray(sessions) ? sessions : [])
      .map(session => candidateFor(session, now))
      .filter(Boolean)
      .sort((a, b) => a.dueMinutes - b.dueMinutes)
      .slice(0, 5);

    host.replaceChildren();
    if (!items.length) {
      const empty = doc.createElement("div");
      empty.className = "gco-upcoming-empty";
      const strong = doc.createElement("strong");
      strong.textContent = "Nothing upcoming is scheduled";
      const copy = doc.createElement("p");
      copy.textContent = "Choose one topic, then give it a date and a realistic amount of time.";
      const action = doc.createElement("a");
      action.className = "btn";
      action.href = "plan.html";
      action.textContent = "Plan a study session →";
      empty.append(strong, copy, action);
      host.appendChild(empty);
      return;
    }

    items.forEach(item => {
      const card = doc.createElement("article");
      card.className = "gco-upcoming-card status-planned";
      const dateBlock = doc.createElement("div");
      dateBlock.className = "gco-upcoming-date";
      const day = doc.createElement("strong");
      day.textContent = item.date.toLocaleDateString("en-GB", { weekday: "short" });
      const monthDay = doc.createElement("span");
      monthDay.textContent = item.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      if (item.date.getFullYear() === now.getFullYear() && item.date.getMonth() === now.getMonth() && item.date.getDate() === now.getDate()) {
        day.textContent = "Today";
      }
      dateBlock.append(day, monthDay);

      const body = doc.createElement("div");
      body.className = "gco-upcoming-body";
      const name = doc.createElement("strong");
      name.textContent = sessionTitle(item.session);
      const when = doc.createElement("span");
      const hours = String(Math.floor(item.startMinutes / 60)).padStart(2, "0");
      const minutes = String(item.startMinutes % 60).padStart(2, "0");
      const duration = Math.max(5, Number(item.session.durationMinutes) || 25);
      when.textContent = `${hours}:${minutes} · ${duration} minutes`;
      body.append(name, when);

      const status = doc.createElement("span");
      status.className = "gco-upcoming-status";
      status.textContent = "Planned";
      const link = doc.createElement("a");
      link.className = "gco-upcoming-open";
      link.href = "timetable.html";
      link.textContent = "Open →";
      card.append(dateBlock, body, status, link);
      host.appendChild(card);
    });
  }

  function apply(doc, win, now = new Date()) {
    const host = doc.getElementById("gcoHomeDashboard");
    if (!host || doc.documentElement.dataset.gcoHomeActionPolicyApplied === "true") return;
    doc.documentElement.dataset.gcoHomeActionPolicyApplied = "true";
    installStyles(doc);

    let model = {};
    try {
      model = JSON.parse(win.localStorage.getItem("gcoStudyPlanner_v1") || "{}");
    } catch (_) {
      model = {};
    }

    const next = pickNextPlannedSession(model.sessions, now);
    if (next) {
      setText(doc, "gcoHomeStatus", "YOUR NEXT SCHEDULED SESSION");
      setText(doc, "gcoNextTitle", sessionTitle(next.session));
      setText(doc, "gcoNextDetail", sessionDetail(next));
      const action = doc.getElementById("gcoNextAction");
      if (action) {
        action.href = "timetable.html";
        action.textContent = "Open my timetable →";
      }
    } else {
      setText(doc, "gcoHomeStatus", "PLAN YOUR NEXT STEP");
      setText(doc, "gcoNextTitle", "Nothing upcoming is scheduled");
      setText(doc, "gcoNextDetail", "Your past sessions are listed separately below. Add a future session to keep your week moving.");
      const action = doc.getElementById("gcoNextAction");
      if (action) {
        action.href = "plan.html";
        action.textContent = "Plan my next session →";
      }
    }

    movePastDueCards(doc);
    const upcomingDescription = doc.querySelector("#gcoHomeUpcoming .gco-section-head p");
    if (upcomingDescription) upcomingDescription.textContent = "Your next scheduled sessions, in chronological order.";
    renderUpcomingSessions(doc, model.sessions, now);
  }

  if (typeof window !== "undefined" && window.__GCO_HOME_ACTION_TEST_MODE__ === true) {
    window.GCOHomeActionPolicyTest = Object.freeze({
      pickNextPlannedSession, sessionTitle, sessionDetail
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
