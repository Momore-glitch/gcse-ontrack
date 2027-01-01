/* GCSE ONTRACK — connected student experience layer.
 * Additive enhancement: does not replace existing planner, progress or resource data.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) {
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", () => api.install(root), { once: true });
    else api.install(root);
  }
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const DAY_LABELS = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
  const CORE_PAGES = new Set(["index.html", "plan.html", "timetable.html", "progress.html", "resources.html", "mission.html"]);
  const MOBILE_LINKS = [
    ["index.html", "Home", "⌂"],
    ["plan.html", "Plan", "＋"],
    ["timetable.html", "Calendar", "▦"],
    ["progress.html", "Progress", "↗"],
    ["resources.html", "Resources", "▤"]
  ];

  function safeRead(storage, key, fallback) {
    try {
      const value = JSON.parse(storage.getItem(key) || "null");
      return value == null ? fallback : value;
    } catch (_) { return fallback; }
  }

  function parseTime(value) {
    const match = String(value || "").match(/^(\d{2}):(\d{2})$/);
    if (!match) return null;
    const hours = Number(match[1]), minutes = Number(match[2]);
    return hours > 23 || minutes > 59 ? null : hours * 60 + minutes;
  }

  function analyseAvailability(windows) {
    const rows = Array.isArray(windows) ? windows : [];
    const valid = [];
    const issues = [];
    let totalMinutes = 0;
    rows.forEach(item => {
      const minutes = Number(item.minutes) || 0;
      if (minutes <= 0) return;
      const start = parseTime(item.start);
      const day = String(item.day || "");
      if (start === null || minutes > 180 || start + minutes > 1440) {
        issues.push(`${DAY_LABELS[day] || day}: check the start time and duration.`);
        return;
      }
      valid.push({ day, slot: item.slot || "", start, end: start + minutes, minutes });
      totalMinutes += minutes;
    });
    const byDay = new Map();
    valid.forEach(item => {
      if (!byDay.has(item.day)) byDay.set(item.day, []);
      byDay.get(item.day).push(item);
    });
    byDay.forEach((items, day) => {
      items.sort((a, b) => a.start - b.start);
      const dayTotal = items.reduce((sum, item) => sum + item.minutes, 0);
      if (dayTotal > 180) issues.push(`${DAY_LABELS[day] || day}: ${dayTotal} minutes entered; the daily limit is 180.`);
      for (let i = 1; i < items.length; i += 1) {
        if (items[i].start < items[i - 1].end) {
          issues.push(`${DAY_LABELS[day] || day}: Window ${items[i - 1].slot} overlaps Window ${items[i].slot}.`);
        }
      }
    });
    return { totalMinutes, validWindows: valid.length, issues };
  }

  function normaliseMatchText(value) {
    return String(value || "").toLocaleLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function findTopicMatch(subjects, subjectName, text) {
    const subject = (Array.isArray(subjects) ? subjects : []).find(item => item && String(item.name || "").toLowerCase() === String(subjectName || "").toLowerCase());
    const topics = subject && Array.isArray(subject.topics) ? subject.topics.filter(Boolean) : [];
    const haystack = ` ${normaliseMatchText(text)} `;
    const matches = topics.filter(topic => {
      const needle = normaliseMatchText(topic);
      return needle.length >= 3 && haystack.includes(` ${needle} `);
    });
    return matches.length === 1 ? matches[0] : "";
  }

  function titleFromUrl(value) {
    try {
      const url = new URL(String(value || "").trim());
      if (!/^https?:$/.test(url.protocol) || !url.hostname || url.username || url.password) return "";
      const host = url.hostname.replace(/^www\./i, "").toLowerCase();
      const providers = [
        ["bbc.co.uk", "BBC Bitesize"], ["bbc.com", "BBC"], ["mathsgenie.co.uk", "Maths Genie"],
        ["savemyexams.com", "Save My Exams"], ["physicsandmathstutor.com", "Physics & Maths Tutor"],
        ["cognitoedu.org", "Cognito"], ["senecalearning.com", "Seneca Learning"], ["quizlet.com", "Quizlet"],
        ["khanacademy.org", "Khan Academy"], ["youtube.com", "YouTube"]
      ];
      const provider = (providers.find(([domain]) => host === domain || host.endsWith(`.${domain}`)) || ["", host.split(".")[0]])[1];
      const part = url.pathname.split("/").filter(Boolean).pop() || "";
      const slug = decodeURIComponent(part).replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
      const readable = slug && !/^[a-f0-9]{12,}$/i.test(slug) && !/^\d+$/.test(slug)
        ? slug.replace(/\b\w/g, letter => letter.toUpperCase())
        : "Resource";
      return `${provider} · ${readable}`.slice(0, 140);
    } catch (_) { return ""; }
  }

  function localDate(now) {
    const date = now || new Date();
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  function installSkipLink(doc) {
    if (doc.getElementById("gcoSkipLink")) return;
    const target = doc.querySelector("main") || doc.querySelector("#gcoHomeDashboard") || doc.querySelector(".pageHeader") || doc.querySelector(".container");
    if (!target) return;
    if (!target.id) target.id = "gco-main-content";
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    const skip = doc.createElement("a");
    skip.id = "gcoSkipLink";
    skip.className = "gco-skip-link";
    skip.href = `#${target.id}`;
    skip.textContent = "Skip to main content";
    doc.body.insertBefore(skip, doc.body.firstChild);
  }

  function installMobileNavigation(doc, current) {
    if (doc.getElementById("gcoMobileDock")) return;
    const nav = doc.createElement("nav");
    nav.id = "gcoMobileDock";
    nav.className = "gco-mobile-dock";
    nav.setAttribute("aria-label", "Quick navigation");
    MOBILE_LINKS.forEach(([href, label, symbol]) => {
      const link = doc.createElement("a");
      link.href = href;
      link.className = "gco-mobile-dock-link";
      if (href === current) { link.classList.add("is-active"); link.setAttribute("aria-current", "page"); }
      const icon = doc.createElement("span"); icon.className = "gco-mobile-dock-icon"; icon.setAttribute("aria-hidden", "true"); icon.textContent = symbol;
      const text = doc.createElement("span"); text.textContent = label;
      link.append(icon, text);
      nav.appendChild(link);
    });
    doc.body.appendChild(nav);
  }

  function installAvailabilityHealth(root) {
    const doc = root.document;
    const host = doc.querySelector(".availability-list");
    if (!host || doc.getElementById("gcoAvailabilityHealth")) return;
    const explainer = host.querySelector(".availability-explainer");
    const panel = doc.createElement("section");
    panel.id = "gcoAvailabilityHealth";
    panel.className = "gco-availability-health";
    panel.setAttribute("aria-live", "polite");
    const title = doc.createElement("strong"); title.textContent = "Availability check";
    const summary = doc.createElement("p"); summary.className = "gco-availability-summary";
    const list = doc.createElement("ul"); list.className = "gco-availability-issues";
    panel.append(title, summary, list);
    if (explainer) explainer.insertAdjacentElement("afterend", panel); else host.insertBefore(panel, host.firstChild);

    const update = () => {
      const inputs = [...host.querySelectorAll("[data-day-window-minutes]")];
      const windows = inputs.map(input => {
        const key = input.dataset.dayWindowMinutes || "";
        const start = host.querySelector(`[data-day-window-start="${key}"]`);
        const parts = key.split("-");
        return { day: parts[0] || "", slot: parts[1] || "", minutes: input.value, start: start ? start.value : "" };
      });
      const result = analyseAvailability(windows);
      const hours = Math.floor(result.totalMinutes / 60), minutes = result.totalMinutes % 60;
      summary.textContent = result.totalMinutes
        ? `${hours ? `${hours} hr${hours === 1 ? "" : "s"} ` : ""}${minutes ? `${minutes} min` : ""} available each week across ${result.validWindows} window${result.validWindows === 1 ? "" : "s"}.`
        : "No study windows have been added yet.";
      list.replaceChildren();
      result.issues.forEach(issue => { const item = doc.createElement("li"); item.textContent = issue; list.appendChild(item); });
      panel.classList.toggle("has-issues", result.issues.length > 0);
      panel.classList.toggle("is-ready", result.totalMinutes > 0 && result.issues.length === 0);
      if (!result.issues.length && result.totalMinutes) {
        const item = doc.createElement("li"); item.textContent = "No overlapping windows detected."; list.appendChild(item);
      }
    };
    host.addEventListener("input", update);
    host.addEventListener("change", update);
    update();
  }

  function prefillPlannerFromEvidence(root) {
    if ((root.location.pathname.split("/").pop() || "index.html").toLowerCase() !== "plan.html") return;
    const params = new URLSearchParams(root.location.search || "");
    const subject = (params.get("subject") || "").trim();
    const topic = (params.get("topic") || "").trim();
    if (!subject || !topic) return;
    const doc = root.document;
    const populate = () => {
      if (!doc.getElementById("gcoDateSessionComposer")) return false;
      let checkbox = [...doc.querySelectorAll('#subjectChoices input[type="checkbox"]')].find(input => input.value.toLowerCase() === subject.toLowerCase());
      if (!checkbox) {
        const custom = doc.getElementById("customSubject"), add = doc.getElementById("addCustomSubject");
        if (custom && add) { custom.value = subject; add.click(); checkbox = [...doc.querySelectorAll('#subjectChoices input[type="checkbox"]')].find(input => input.value.toLowerCase() === subject.toLowerCase()); }
      }
      if (!checkbox) return false;
      checkbox.checked = true;
      checkbox.dispatchEvent(new root.Event("change", { bubbles: true }));
      root.setTimeout(() => {
        const select = doc.getElementById("gcoComposerSubject");
        const topicInput = doc.getElementById("gcoComposerTopic");
        const dateInput = doc.getElementById("gcoComposerDate");
        const message = doc.getElementById("gcoComposerMessage");
        if (!select || !topicInput) return;
        select.value = [...select.options].some(option => option.value === subject) ? subject : "";
        select.dispatchEvent(new root.Event("change", { bubbles: true }));
        topicInput.value = topic;
        topicInput.dispatchEvent(new root.Event("input", { bubbles: true }));
        if (dateInput && !dateInput.value) dateInput.value = localDate();
        if (message) message.textContent = "Review topic loaded. Choose a date and time, then add your study session.";
        topicInput.focus({ preventScroll: true });
        const composer = doc.getElementById("gcoDateSessionComposer");
        if (composer) composer.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
      return true;
    };
    if (populate()) return;
    if (root.MutationObserver) {
      const observer = new root.MutationObserver(() => { if (populate()) observer.disconnect(); });
      observer.observe(doc.body, { childList: true, subtree: true });
      root.setTimeout(() => observer.disconnect(), 5000);
    }
  }

  function installEvidencePlanningLinks(root) {
    const doc = root.document;
    if (!doc.getElementById("quickActions")) return;
    const enhance = (cards = doc.querySelectorAll(".gco-evidence-card")) => {
      cards.forEach(card => {
        if (!card || card.dataset.gcoPlanReview === "true") return;
        const title = card.querySelector(".gco-evidence-card-top > div");
        const text = title ? title.textContent : "";
        const split = text.indexOf(" · ");
        if (split < 1) return;
        const subject = text.slice(0, split).trim(), topic = text.slice(split + 3).trim();
        if (!subject || !topic) return;
        const actions = card.querySelector(".gco-evidence-card-actions");
        if (!actions) return;
        const link = doc.createElement("a");
        link.className = "btn secondary small gco-evidence-plan-review";
        link.href = `plan.html?subject=${encodeURIComponent(subject)}&topic=${encodeURIComponent(topic)}&focus=review`;
        link.textContent = "Plan a review session →";
        actions.appendChild(link);
        card.dataset.gcoPlanReview = "true";
      });
    };
    const attach = () => {
      const list = doc.getElementById("gcoEvidenceList");
      if (!list) return false;
      enhance();
      if (!list.dataset.gcoPlanReviewObserver && root.MutationObserver) {
        const observer = new root.MutationObserver(records => {
          const added = new Set();
          records.forEach(record => record.addedNodes.forEach(node => {
            if (node.nodeType !== 1) return;
            if (node.matches?.(".gco-evidence-card")) added.add(node);
            node.querySelectorAll?.(".gco-evidence-card").forEach(card => added.add(card));
          }));
          if (added.size) enhance([...added]);
        });
        observer.observe(list, { childList: true });
        list.dataset.gcoPlanReviewObserver = "true";
      }
      return true;
    };
    if (!attach() && root.MutationObserver) {
      const waitRoot = doc.querySelector(".container") || doc.body;
      const observer = new root.MutationObserver(() => {
        if (attach()) observer.disconnect();
      });
      observer.observe(waitRoot, { childList: true, subtree: true });
    }
  }

  function installResourceEntryAssist(root) {
    const doc = root.document;
    const urlInput = doc.getElementById("urlInput"), titleInput = doc.getElementById("titleInput");
    const tagInput = doc.getElementById("tagInput"), subjectInput = doc.getElementById("subjectInput");
    if (!urlInput || !titleInput || !tagInput || !subjectInput) return;
    const model = safeRead(root.localStorage, "gcoStudyPlanner_v1", {});
    const subjects = Array.isArray(model.subjects) ? model.subjects : [];

    subjects.forEach(item => {
      if (!item || !item.name) return;
      const exists = [...subjectInput.options].some(option => option.value.toLowerCase() === String(item.name).toLowerCase());
      if (!exists) { const option = doc.createElement("option"); option.value = item.name; option.textContent = item.name; subjectInput.appendChild(option); }
    });

    let topicList = doc.getElementById("gcoResourceTopics");
    if (!topicList) { topicList = doc.createElement("datalist"); topicList.id = "gcoResourceTopics"; tagInput.setAttribute("list", topicList.id); tagInput.insertAdjacentElement("afterend", topicList); }
    let hint = doc.getElementById("gcoResourceAssistHint");
    if (!hint) { hint = doc.createElement("p"); hint.id = "gcoResourceAssistHint"; hint.className = "gco-resource-assist-hint"; tagInput.insertAdjacentElement("afterend", hint); }

    const fillTopicSuggestions = () => {
      const selected = subjects.find(item => item && String(item.name).toLowerCase() === subjectInput.value.toLowerCase());
      topicList.replaceChildren();
      (selected && Array.isArray(selected.topics) ? selected.topics : []).forEach(topic => {
        const option = doc.createElement("option"); option.value = topic; topicList.appendChild(option);
      });
      hint.textContent = selected && selected.topics && selected.topics.length
        ? "Topic suggestions come from the subject topics already saved in your planner. Check the match before saving."
        : "Choose a topic tag that matches the exact content of the link.";
    };
    const assist = () => {
      const derived = titleFromUrl(urlInput.value);
      if (!titleInput.value.trim() && derived) titleInput.value = derived;
      const match = findTopicMatch(subjects, subjectInput.value, `${titleInput.value} ${urlInput.value}`);
      if (!tagInput.value.trim() && match) tagInput.value = match;
    };
    subjectInput.addEventListener("change", () => { fillTopicSuggestions(); assist(); });
    urlInput.addEventListener("change", assist);
    urlInput.addEventListener("blur", assist);
    titleInput.addEventListener("blur", assist);
    const saveButton = doc.getElementById("addResourceBtn");
    if (saveButton) saveButton.addEventListener("click", assist, true);
    fillTopicSuggestions();
  }

  function installCalendarSync(root) {
    const doc = root.document, host = doc.getElementById("weeklySchedule");
    if (!host || !root.MutationObserver) return;
    let queued = false;
    const refresh = () => {
      if (queued) return;
      queued = true;
      root.requestAnimationFrame(() => {
        queued = false;
        if (root.GCOCalendar && typeof root.GCOCalendar.render === "function") root.GCOCalendar.render();
      });
    };
    const observer = new root.MutationObserver(refresh);
    observer.observe(host, { childList: true });
    root.addEventListener("storage", event => {
      if (!event.key || event.key === "gcoStudyPlanner_v1") refresh();
    });
  }

  function install(root) {
    const doc = root.document;
    const current = (root.location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (!CORE_PAGES.has(current) || doc.documentElement.dataset.gcoProductExperience === "true") return;
    doc.documentElement.dataset.gcoProductExperience = "true";
    doc.body.classList.add("gco-product-experience");
    installSkipLink(doc);
    doc.querySelectorAll(".gco-main-nav a[href]").forEach(link => {
      if (link.getAttribute("href") === current) link.setAttribute("aria-current", "page");
    });
    installMobileNavigation(doc, current);
    if (current === "plan.html") { installAvailabilityHealth(root); prefillPlannerFromEvidence(root); }
    if (current === "progress.html") installEvidencePlanningLinks(root);
    if (current === "resources.html") installResourceEntryAssist(root);
    if (current === "timetable.html") installCalendarSync(root);
  }

  return Object.freeze({
    parseTime,
    analyseAvailability,
    normaliseMatchText,
    findTopicMatch,
    titleFromUrl,
    install
  });
});
