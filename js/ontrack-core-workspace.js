/* GCSE ONTRACK — homepage composition refinements. */
(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  function enhanceHome(doc) {
    const welcome = $(".gco-home-welcome", doc);
    if (!welcome) return;
    // The shared shell owns the single top-left logo + wordmark lockup.
    // Do not repeat the same branding inside the hero; keep the homepage calm.
    $(".gco-home-brand", welcome)?.remove();
    const heading = $("h1", welcome);
    if (heading) heading.textContent = "Your next step, made clear.";
    const intro = $("p", welcome);
    if (intro) intro.textContent = "Plan your study time, manage your sessions and use real learning evidence to decide what needs attention.";

    const resourceShortcut = $('.gco-shortcut[href="resources.html"]', doc);
    if (resourceShortcut) resourceShortcut.remove();
    const shortcuts = $(".gco-shortcuts", doc);
    if (shortcuts) {
      const copy = {
        "plan.html": ["Build a study plan", "Choose your courses, priorities and realistic study availability."],
        "timetable.html": ["Manage your timetable", "View, move, reschedule and open your planned sessions."],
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

  }

  function install() {
    const doc = document;
    const page = (doc.body.dataset.gcoPage || location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (doc.documentElement.dataset.gcoCoreWorkspaceEnhanced === "true") return;
    doc.documentElement.dataset.gcoCoreWorkspaceEnhanced = "true";
    doc.documentElement.classList.add("gco-core-workspace");
    if (page === "index" || page === "index.html") enhanceHome(doc);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
  else install();
})();
