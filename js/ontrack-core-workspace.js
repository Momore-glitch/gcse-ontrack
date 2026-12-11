/* GCSE ONTRACK — progressive disclosure for the four core workspaces.
 * This layer reorganises existing controls; it does not alter stored records.
 */
(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  function disclosure(doc, label, description = "") {
    const details = doc.createElement("details");
    details.className = "gco-collapsible-panel";
    const summary = doc.createElement("summary");
    summary.textContent = label;
    details.appendChild(summary);
    if (description) {
      const note = doc.createElement("p");
      note.className = "gco-disclosure-note";
      note.textContent = description;
      details.appendChild(note);
    }
    return details;
  }

  function wrapNodeInDisclosure(node, label, description = "") {
    if (!node || node.dataset.gcoDisclosureWrapped === "true" || !node.parentNode) return null;
    const doc = node.ownerDocument;
    const details = disclosure(doc, label, description);
    details.classList.add("gco-disclosure-wrap");
    node.parentNode.insertBefore(details, node);
    details.appendChild(node);
    node.dataset.gcoDisclosureWrapped = "true";
    return details;
  }

  function enhanceHome(doc) {
    const welcome = $(".gco-home-welcome", doc);
    if (!welcome) return;
    if (!$('.gco-home-brand', welcome)) {
      const brand = doc.createElement("div");
      brand.className = "gco-home-brand";
      const logo = doc.createElement("img");
      logo.src = "assets/gcse-ontrack-mark.png";
      logo.alt = "";
      logo.setAttribute("aria-hidden", "true");
      const identity = doc.createElement("div");
      const name = doc.createElement("strong");
      name.textContent = "GCSE ONTRACK";
      const strapline = doc.createElement("span");
      strapline.textContent = "A clearer way to organise your GCSE study";
      identity.append(name, strapline);
      brand.append(logo, identity);
      welcome.insertBefore(brand, welcome.firstChild);
    }
    const heading = $("h1", welcome);
    if (heading) heading.textContent = "Your next step, made clear.";
    const intro = $("p", welcome);
    if (intro) intro.textContent = "Plan your study time, manage your sessions and use real learning evidence to decide what needs attention.";

    const metricLabels = ["Scheduled this week", "Completed this week"];
    $$(".gco-home-metric", doc).forEach((metric, index) => {
      const label = $("span", metric);
      if (label && metricLabels[index]) label.textContent = metricLabels[index];
      if (metric.querySelector("#gcoMetricStreak")) metric.classList.add("gco-home-metric-secondary");
      if (metric.querySelector("#gcoMetricResources")) metric.classList.add("gco-home-metric-attention");
    });

    const resourceShortcut = $('.gco-shortcut[href="resources.html"]', doc);
    if (resourceShortcut) resourceShortcut.remove();
    const shortcuts = $(".gco-shortcuts", doc);
    if (shortcuts) {
      const copy = {
        "plan.html": ["Build a study plan", "Choose your courses, priorities and realistic study availability."],
        "timetable.html": ["Manage your timetable", "View, move, edit and complete your planned sessions."],
        "progress.html": ["Understand your progress", "Use completed work and topic evidence to choose what needs attention."]
      };
      Object.entries(copy).forEach(([href, values]) => {
        const card = $(`.gco-shortcut[href="${href}"]`, shortcuts);
        if (!card) return;
        const strong = $("strong", card);
        const spans = $$('span:not(.gco-shortcut-icon)', card);
        if (strong) strong.textContent = values[0];
        if (spans.length) spans[spans.length - 1].textContent = values[1];
      });
    }
    const trust = $(".gco-home-trust", doc);
    if (trust) {
      const headingNode = $("h2", trust);
      const note = $("p", trust);
      if (headingNode) headingNode.textContent = "Your work stays in this browser";
      if (note) note.textContent = "Your plan and records are stored on this device. Export a workspace backup from Progress before changing browser or device.";
      const actions = $(".actions", trust);
      if (actions) actions.remove();
    }
  }

  function enhancePlanner(doc) {
    const list = $(".availability-list", doc);
    if (!list || list.dataset.gcoDisclosureWrapped === "true") return;
    const heading = $$(".planner-section-heading", doc).find(node => /YOUR TIME WINDOWS|WEEKLY AVAILABILITY/i.test(node.textContent));
    const details = disclosure(doc, "Set weekly study availability (required)", "Tell ONTRACK which days and times are realistic. Your sessions will only be placed inside these windows.");
    details.classList.add("gco-availability-disclosure");
    const hasSavedAvailability = $$("[data-day-window-minutes]", list).some(input => Number(input.value) > 0);
    // First-time planners see the required settings expanded; returning users
    // start with the saved availability tucked away unless they open it.
    details.open = !hasSavedAvailability;
    const anchor = heading || list;
    anchor.parentNode.insertBefore(details, anchor);
    if (heading) details.appendChild(heading);
    details.appendChild(list);
    list.dataset.gcoDisclosureWrapped = "true";
  }

  function enhanceTimetable(doc) {
    const manual = $(".manual-session-panel", doc);
    const calendar = $(".gco-calendar-panel-wrap", doc);
    if (!manual || !calendar || manual.dataset.gcoDisclosureWrapped === "true") return;
    const details = disclosure(doc, "Add one session manually", "Use this for a one-off study block. Existing sessions are kept and overlapping times are rejected.");
    details.classList.add("gco-manual-session-disclosure");
    calendar.insertAdjacentElement("afterend", details);
    details.appendChild(manual);
    manual.dataset.gcoDisclosureWrapped = "true";
  }

  function enhanceProgress(doc) {
    const stats = $(".grid.grid4", doc);
    wrapNodeInDisclosure(stats, "Secondary metrics and tools", "Past-paper totals, streaks, grade targets and the focus timer are optional. Your main progress picture is based on completed sessions and topic evidence.");

    const quickActions = $("#quickActions", doc);
    if (quickActions) {
      const heading = $("h2", quickActions);
      if (heading) heading.textContent = "Optional study tools";
      const description = $("p", quickActions);
      if (description) description.textContent = "Use these when they are helpful; they do not determine your learning progress.";
      // Keep the #quickActions anchor and all existing input IDs for the legacy
      // progress module and the topic-evidence module.
      const nodes = [...quickActions.childNodes].filter(node => node !== heading && node !== description);
      if (nodes.length && !quickActions.querySelector(":scope > details")) {
        const details = disclosure(doc, "Past-paper count, grade target and focus timer");
        const content = doc.createElement("div");
        content.className = "gco-disclosure-content";
        nodes.forEach(node => content.appendChild(node));
        details.appendChild(content);
        quickActions.appendChild(details);
      }
    }

    const confidence = $$(".panel", doc).find(panel => {
      const title = $("h2", panel);
      return title && title.textContent.trim().toLowerCase() === "subject confidence";
    });
    wrapNodeInDisclosure(confidence, "Legacy subject confidence (optional)", "Your saved ratings are retained, but topic practice results and corrections provide stronger evidence than a percentage you estimate yourself.");

    const history = $("#historyList", doc)?.closest("section");
    wrapNodeInDisclosure(history, "Recent activity", "A record of actions saved in this browser.");

    const mistake = $(".free-mistake-log", doc);
    if (mistake && !$(".gco-mistake-disclosure", mistake)) {
      const form = $("#mistakeLogForm", mistake);
      const status = $("#mistakeLogStatus", mistake);
      const list = $("#mistakeLogList", mistake);
      const controls = $("#mistakeLogFilter", mistake)?.parentElement;
      const details = disclosure(doc, "Open the log, add a correction or review an earlier mistake", "Keep the mistake, its correction and the next review together. These records can inform future study priorities.");
      details.classList.add("gco-mistake-disclosure");
      const content = doc.createElement("div");
      content.className = "gco-disclosure-content";
      [form, status, controls, list].filter(Boolean).forEach(node => content.appendChild(node));
      details.appendChild(content);
      mistake.appendChild(details);
    }
  }

  function install() {
    const doc = document;
    const page = (doc.body.dataset.gcoPage || location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (doc.documentElement.dataset.gcoCoreWorkspaceEnhanced === "true") return;
    doc.documentElement.dataset.gcoCoreWorkspaceEnhanced = "true";
    doc.documentElement.classList.add("gco-core-workspace");
    if (page === "index") enhanceHome(doc);
    if (page === "plan") enhancePlanner(doc);
    if (page === "timetable") enhanceTimetable(doc);
    if (page === "progress") enhanceProgress(doc);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
  else install();
})();
