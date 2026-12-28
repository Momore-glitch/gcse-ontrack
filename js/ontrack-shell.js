/* GCSE ONTRACK — shared navigation and connected product shell. */
(() => {
  "use strict";

  const PRIMARY_LINKS = [
    ["index.html", "Home"], ["plan.html", "Planner"],
    ["timetable.html", "Timetable"], ["progress.html", "Progress"]
  ];
  const MORE_LINKS = [["resources.html", "Resource Centre"]];
  const PRODUCT_PAGES = new Set(["index.html", "plan.html", "timetable.html", "progress.html", "resources.html", "mission.html"]);
  const CORE_PAGES = new Set(["index.html", "plan.html", "timetable.html", "progress.html"]);
  const FEEDBACK_PAGES = new Set(["index.html", "plan.html", "timetable.html", "progress.html", "resources.html"]);
  const RESOURCE_VIEWER_PAGES = new Set([...FEEDBACK_PAGES, "past-papers.html"]);

  const currentPage = () => {
    const last = location.pathname.split("/").filter(Boolean).pop() || "index.html";
    return /\.html?$/i.test(last) ? last.toLowerCase() : "index.html";
  };

  function makeLink(href, label, current) {
    const anchor = document.createElement("a"); anchor.href = href; anchor.textContent = label;
    if (href === current) { anchor.classList.add("active"); anchor.setAttribute("aria-current", "page"); }
    return anchor;
  }

  function buildNavigation(current) {
    const nav = document.createElement("nav"); nav.className = "gco-main-nav"; nav.setAttribute("aria-label", "Main navigation");
    const brand = makeLink("index.html", "", current); brand.className = "gco-brand-link";
    brand.setAttribute("aria-label", "GCSE ONTRACK — A clearer way to organise your GCSE study");
    const mark = document.createElement("img"); mark.className = "gco-brand-mark"; mark.src = "assets/gcse-ontrack-mark.png"; mark.alt = ""; mark.width = 52; mark.height = 52;
    const lockup = document.createElement("span"); lockup.className = "gco-brand-lockup";
    const name = document.createElement("strong"); name.textContent = "GCSE ONTRACK";
    const tagline = document.createElement("small"); tagline.textContent = "A clearer way to organise your GCSE study";
    lockup.append(name, tagline); brand.append(mark, lockup); nav.appendChild(brand);
    const primary = document.createElement("div"); primary.className = "gco-nav-primary";
    PRIMARY_LINKS.forEach(([href, label]) => primary.appendChild(makeLink(href, label, current)));
    nav.appendChild(primary);
    const more = document.createElement("details"); more.className = "gco-nav-more";
    const isMorePage = MORE_LINKS.some(([href]) => href === current); if (isMorePage) more.open = true;
    const summary = document.createElement("summary"); summary.textContent = "More";
    if (isMorePage) summary.setAttribute("aria-current", "true"); more.appendChild(summary);
    const menu = document.createElement("div"); menu.className = "gco-nav-menu";
    MORE_LINKS.forEach(([href, label]) => menu.appendChild(makeLink(href, label, current)));
    more.appendChild(menu); nav.appendChild(more); return nav;
  }

  function installSharedStyles(doc) {
    if (doc.querySelector('link[data-gco-shell-css="true"]')) return;
    if ([...doc.querySelectorAll('link[rel="stylesheet"]')].some(link => link.getAttribute("href") === "css/ontrack-overhaul.css")) return;
    const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "css/ontrack-overhaul.css"; css.dataset.gcoShellCss = "true"; doc.head.appendChild(css);
  }

  function installProductExperience(root, current) {
    if (!PRODUCT_PAGES.has(current)) return;
    const doc = root.document;
    if (!doc.querySelector('link[data-gco-product-css="true"]') && ![...doc.querySelectorAll('link[rel="stylesheet"]')].some(link => link.getAttribute("href") === "css/ontrack-product-experience.css")) {
      const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "css/ontrack-product-experience.css"; css.dataset.gcoProductCss = "true"; doc.head.appendChild(css);
    }
    if (!doc.getElementById("gcoProductExperienceScript")) {
      const script = doc.createElement("script"); script.id = "gcoProductExperienceScript"; script.src = "js/ontrack-product-experience.js"; script.defer = true; doc.body.appendChild(script);
    }
  }

  function installCoreWorkspaceExperience(doc, current) {
    if (!PRODUCT_PAGES.has(current)) return;
    if (!doc.querySelector('link[data-gco-core-workspace-css="true"]')) {
      const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "css/ontrack-core-workspace.css"; css.dataset.gcoCoreWorkspaceCss = "true"; doc.head.appendChild(css);
    }
    if (!doc.getElementById("gcoCoreWorkspaceScript")) {
      const script = doc.createElement("script"); script.id = "gcoCoreWorkspaceScript"; script.src = "js/ontrack-core-workspace.js"; script.async = true; doc.body.appendChild(script);
    }
  }

  function installStudyActivity(doc, current) {
    if (!CORE_PAGES.has(current) || doc.getElementById("gcoStudyActivityScript")) return;
    const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "css/ontrack-study-activity.css"; css.dataset.gcoStudyActivityCss = "true"; doc.head.appendChild(css);
    const core = doc.createElement("script"); core.id = "gcoStudyActivityCoreScript"; core.src = "js/ontrack-study-activity-core.js"; core.async = false; doc.body.appendChild(core);
    const script = doc.createElement("script"); script.id = "gcoStudyActivityScript"; script.src = "js/ontrack-study-activity.js"; script.async = false; doc.body.appendChild(script);
  }

  function installResourceSessionLinks(doc, current) {
    if (current !== "timetable.html" || doc.getElementById("gcoResourceSessionLinksScript")) return;
    const script = doc.createElement("script"); script.id = "gcoResourceSessionLinksScript"; script.src = "js/ontrack-resource-session-links.js"; script.async = false; doc.body.appendChild(script);
  }

  function installCoordinatedRelease(doc, current) {
    if (!CORE_PAGES.has(current) || doc.getElementById("gcoCoordinatedReleaseScript")) return;
    const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "css/ontrack-coordinated-release.css"; css.dataset.gcoCoordinatedReleaseCss = "true"; doc.head.appendChild(css);
    const script = doc.createElement("script"); script.id = "gcoCoordinatedReleaseScript"; script.src = "js/ontrack-coordinated-release.js"; script.async = false; doc.body.appendChild(script);
  }

  function installFeedbackRefinements(doc, current) {
    if (!FEEDBACK_PAGES.has(current) || doc.getElementById("gcoFeedbackRefinementScript")) return;
    if (!doc.querySelector('link[data-gco-feedback-css="true"]')) {
      const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "css/ontrack-feedback-refinement.css"; css.dataset.gcoFeedbackCss = "true"; doc.head.appendChild(css);
    }
    const core = doc.createElement("script"); core.id = "gcoFeedbackRefinementCoreScript"; core.src = "js/ontrack-feedback-refinement-core.js"; core.async = false;
    const script = doc.createElement("script"); script.id = "gcoFeedbackRefinementScript"; script.src = "js/ontrack-feedback-refinement.js"; script.async = false;
    doc.body.append(core, script);
  }

  function installInAppResourceViewer(doc, current) {
    if (!RESOURCE_VIEWER_PAGES.has(current) || doc.getElementById("gcoInAppResourceViewerScript")) return;
    if (!doc.querySelector('link[data-gco-in-app-resource-css="true"]')) {
      const css = doc.createElement("link");
      css.rel = "stylesheet";
      css.href = "css/ontrack-in-app-resource-viewer.css";
      css.dataset.gcoInAppResourceCss = "true";
      doc.head.appendChild(css);
    }
    const script = doc.createElement("script");
    script.id = "gcoInAppResourceViewerScript";
    script.src = "js/ontrack-in-app-resource-viewer.js";
    script.async = false;
    doc.body.appendChild(script);
  }

  function installTopicResourceBridge(doc, current) {
    if (current !== "timetable.html" || doc.getElementById("gcoTopicResourceBridgeScript")) return;
    const script = doc.createElement("script");
    script.id = "gcoTopicResourceBridgeScript";
    script.src = "js/ontrack-topic-resource-bridge.js";
    script.async = false;
    doc.body.appendChild(script);
  }

  function installResourceAttachmentGuard(doc, current) {
    if (current !== "resources.html" || doc.getElementById("gcoResourceAttachmentGuardScript")) return;
    const script = doc.createElement("script");
    script.id = "gcoResourceAttachmentGuardScript";
    script.src = "js/ontrack-resource-attachment-guard.js";
    script.async = false;
    doc.body.appendChild(script);
  }

  function installResourceActivity(doc, current) {
    if (current !== "progress.html" || doc.getElementById("gcoResourceActivityScript")) return;
    const script = doc.createElement("script");
    script.id = "gcoResourceActivityScript";
    script.src = "js/ontrack-resource-activity.js";
    script.async = false;
    doc.body.appendChild(script);
  }

  function installPlannerPolish(doc, current) {
    if (!new Set(["plan.html", "timetable.html"]).has(current)) return;
    if (!doc.querySelector('link[data-gco-planner-polish-css="true"]')) {
      const css = doc.createElement("link");
      css.rel = "stylesheet";
      css.href = "css/ontrack-planner-polish.css";
      css.dataset.gcoPlannerPolishCss = "true";
      doc.head.appendChild(css);
    }
    if (!doc.getElementById("gcoPlannerPolishScript")) {
      const script = doc.createElement("script");
      script.id = "gcoPlannerPolishScript";
      script.src = "js/ontrack-planner-polish.js";
      script.async = false;
      doc.body.appendChild(script);
    }
  }

  function install() {
    const doc = document, current = currentPage();
    installSharedStyles(doc);
    const nav = buildNavigation(current);
    const host = doc.querySelector(".container") || doc.body;
    // Replace only the direct-child application navigation. Resource Centre
    // has its own nested Library / Archive / Recycle Bin tabs; never remove them.
    const isMainNav = child => child?.tagName === "NAV" &&
      (child.classList.contains("gco-main-nav") || child.getAttribute("aria-label") === "Main navigation");
    const existingMainNav = [...host.children].find(isMainNav);
    const duplicateMainNavs = [...host.children].filter(child => isMainNav(child) && child !== existingMainNav);
    if (existingMainNav) existingMainNav.replaceWith(nav);
    else host.insertBefore(nav, host.firstChild);
    duplicateMainNavs.forEach(old => old.remove());
    doc.body.classList.add("gco-app"); doc.body.dataset.gcoPage = current.replace(/\.html$/i, "");
    installProductExperience(window, current);
    installCoreWorkspaceExperience(doc, current);
    installCoordinatedRelease(doc, current);
    installStudyActivity(doc, current);
    installResourceSessionLinks(doc, current);
    installTopicResourceBridge(doc, current);
    installFeedbackRefinements(doc, current);
    installInAppResourceViewer(doc, current);
    installResourceAttachmentGuard(doc, current);
    installResourceActivity(doc, current);
    installPlannerPolish(doc, current);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
  else install();
})();
