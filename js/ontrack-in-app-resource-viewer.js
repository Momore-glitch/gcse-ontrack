/* GCSE ONTRACK — shared, session-aware in-app resource viewer.
 * External learning links stay inside ONTRACK by default. Provider frame
 * restrictions are respected; opening a provider tab is an explicit fallback.
 * Viewer visibility is recorded as an engagement signal, never as completion
 * or evidence of understanding.
 */
(() => {
  "use strict";

  const RESOURCE_KEY = "resources";
  const MODEL_KEY = "gcoStudyPlanner_v1";
  const ACTIVITY_KEY = "gcoResourceActivity_v1";
  const VIEWER_ID = "gcoInAppResourceViewer";
  const MAX_ACTIVITY_ROWS = 300;

  let activeVisit = null;
  let visibleSince = null;
  let triggerToRestore = null;

  function safeExternalUrl(value) {
    try {
      const url = new URL(String(value || "").trim(), window.location.href);
      if (!["https:", "http:"].includes(url.protocol) || !url.hostname || url.username || url.password) return "";
      if (url.origin === window.location.origin) return "";
      return url.href;
    } catch (_) { return ""; }
  }

  function canonicalUrl(value) {
    try {
      const url = new URL(value);
      url.hash = "";
      url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
      ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid", "si", "feature"].forEach(key => url.searchParams.delete(key));
      if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
      return url.href;
    } catch (_) { return ""; }
  }

  function readArray(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (_) { return []; }
  }

  function readObject(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch (_) { return {}; }
  }

  function youtubeEmbedUrl(value) {
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase().replace(/^www\./, "");
      let id = "";
      if (host === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
      else if (["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)) {
        if (url.pathname === "/watch") id = url.searchParams.get("v") || "";
        else {
          const parts = url.pathname.split("/").filter(Boolean);
          if (["embed", "shorts", "live"].includes(parts[0])) id = parts[1] || "";
        }
      }
      if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return "";
      const params = new URLSearchParams({ rel: "0", modestbranding: "1", playsinline: "1" });
      const startRaw = url.searchParams.get("start") || url.searchParams.get("t") || "";
      const start = /^\d+$/.test(startRaw) ? Number(startRaw) : 0;
      if (start > 0) params.set("start", String(Math.min(start, 86400)));
      return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
    } catch (_) { return ""; }
  }

  function frameSandboxFor(rawUrl) {
    // Only the fixed, privacy-enhanced YouTube player gets same-origin
    // privileges; arbitrary third-party pages run in an opaque sandbox.
    const trustedVideo = Boolean(youtubeEmbedUrl(rawUrl));
    return trustedVideo
      ? "allow-forms allow-scripts allow-same-origin allow-downloads"
      : "allow-forms allow-scripts allow-downloads";
  }

  function topicTagMatches(tagText, topicText) {
    const topic = String(topicText || "").trim().toLowerCase();
    if (!topic) return false;
    return String(tagText || "").split(";")
      .map(value => value.trim().toLowerCase())
      .filter(Boolean)
      .includes(topic);
  }

  function sessionFromHeading(value) {
    const parts = String(value || "").split(" — ");
    if (parts.length < 2) return {};
    return { subject: parts.shift().trim(), topic: parts.join(" — ").trim() };
  }

  function findSavedResource(url) {
    const target = canonicalUrl(url);
    if (!target) return null;
    return readArray(RESOURCE_KEY).find(item => item && !item.deleted && canonicalUrl(item.url) === target) || null;
  }

  function findOwnResource(title) {
    const own = readObject(MODEL_KEY).topicLearningHub_v1?.own || {};
    const wanted = String(title || "").trim().toLowerCase();
    if (!wanted) return null;
    for (const rows of Object.values(own)) {
      if (!Array.isArray(rows)) continue;
      const match = rows.find(item => item && String(item.title || "").trim().toLowerCase() === wanted && safeExternalUrl(item.url));
      if (match) return match;
    }
    return null;
  }

  function resolveResourceContext(supplied = {}, saved = null, panel = {}, heading = {}, legacy = null, fromSession = false) {
    const subject = supplied.subject || panel.subject || (fromSession ? heading.subject : "") || saved?.subject || heading.subject || legacy?.subject || "";
    const savedTopic = saved?.topic || saved?.tag?.split?.(";")[0] || "";
    const topic = supplied.topic || panel.topic || (fromSession ? heading.topic : "") || savedTopic || heading.topic || legacy?.topic || "";
    const title = supplied.title || saved?.title || "Learning resource";
    return { resourceId: saved?.id || "", subject: String(subject).trim().slice(0, 80), topic: String(topic).trim().slice(0, 140), title: String(title).trim().slice(0, 180) };
  }

  function getContext(link, url, supplied = {}) {
    const source = link instanceof Element ? link : document.activeElement;
    const saved = findSavedResource(url);
    const libraryPanel = source?.closest?.(".gco-session-library");
    const sessionCard = source?.closest?.(".timetable-session-card");
    const drawerHeading = document.querySelector("#gcoSessionDrawer h2, #gcoSessionDrawer h3");
    const cardHeading = sessionCard?.querySelector(":scope > h3");
    const headingContext = sessionFromHeading(drawerHeading?.textContent || cardHeading?.textContent || "");
    const legacy = findOwnResource(source?.closest?.(".gco-hub-own-row")?.querySelector("button")?.textContent || "");
    const fromSession = Boolean(libraryPanel || sessionCard || source?.closest?.(".gco-drawer-recommended-item, .gco-drawer-resources"));
    return resolveResourceContext(
      { ...supplied, title: supplied.title || link?.querySelector?.("strong")?.textContent || link?.textContent || "" },
      saved,
      libraryPanel?.dataset || {},
      headingContext,
      legacy,
      fromSession
    );
  }

  function saveResourceOpen(url) {
    const rows = readArray(RESOURCE_KEY);
    const canonical = canonicalUrl(url);
    let changed = false;
    rows.forEach(item => {
      if (!item || item.deleted || canonicalUrl(item.url) !== canonical) return;
      item.clicks = Math.max(0, Number(item.clicks) || 0) + 1;
      item.lastOpened = Date.now();
      changed = true;
    });
    if (changed) {
      try { localStorage.setItem(RESOURCE_KEY, JSON.stringify(rows)); }
      catch (_) { /* Tracking must never prevent a lesson from opening. */ }
    }
  }

  function stopVisibleClock() {
    if (!activeVisit || visibleSince === null) return;
    activeVisit.visibleSeconds += Math.max(0, Math.floor((Date.now() - visibleSince) / 1000));
    visibleSince = null;
  }

  function recordVisit() {
    if (!activeVisit) return;
    stopVisibleClock();
    const visit = {
      id: `rv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      resourceId: activeVisit.resourceId,
      title: activeVisit.title,
      url: activeVisit.url,
      subject: activeVisit.subject,
      topic: activeVisit.topic,
      openedAt: activeVisit.openedAt,
      closedAt: new Date().toISOString(),
      visibleSeconds: Math.min(3600, Math.max(0, activeVisit.visibleSeconds)),
      event: "opened-in-ontrack"
    };
    try {
      const rows = readArray(ACTIVITY_KEY);
      rows.push(visit);
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify(rows.slice(-MAX_ACTIVITY_ROWS)));
      window.dispatchEvent(new CustomEvent("gco:resource-activity-updated"));
    } catch (_) { /* Full/private browser storage must not break the viewer. */ }
    activeVisit = null;
  }

  function startVisibleClock() {
    if (activeVisit && document.visibilityState === "visible" && visibleSince === null) visibleSince = Date.now();
  }

  function createViewer() {
    let dialog = document.getElementById(VIEWER_ID);
    if (dialog) return dialog;

    dialog = document.createElement("dialog");
    dialog.id = VIEWER_ID;
    dialog.className = "gco-in-app-resource-viewer";
    dialog.setAttribute("aria-labelledby", "gcoInAppResourceTitle");
    dialog.innerHTML = `
      <div class="gco-irv-shell">
        <header class="gco-irv-header">
          <div class="gco-irv-heading">
            <span class="gco-kicker">GCSE ONTRACK · LEARNING RESOURCE</span>
            <h2 id="gcoInAppResourceTitle"></h2>
            <p id="gcoInAppResourceContext"></p>
          </div>
          <button type="button" class="gco-irv-close" aria-label="Close resource viewer">×</button>
        </header>
        <div class="gco-irv-frame-wrap" id="gcoInAppResourceFrameWrap"></div>
        <footer class="gco-irv-footer">
          <p id="gcoInAppResourceNotice">The resource is displayed here wherever its provider permits embedding.</p>
          <a id="gcoInAppResourceFallback" class="gco-irv-fallback" data-gco-external-choice="true" target="_blank" rel="noopener noreferrer">Provider blocked the in-page view? Open outside ONTRACK</a>
        </footer>
      </div>`;
    document.body.appendChild(dialog);

    const finishClose = () => {
      const frameWrap = dialog.querySelector("#gcoInAppResourceFrameWrap");
      frameWrap?.querySelectorAll("iframe").forEach(frame => { frame.src = "about:blank"; });
      frameWrap?.replaceChildren();
      recordVisit();
      if (triggerToRestore && triggerToRestore.isConnected) triggerToRestore.focus();
      triggerToRestore = null;
    };
    const close = () => {
      if (typeof dialog.close === "function" && dialog.open) dialog.close();
      else {
        dialog.removeAttribute("open");
        dialog.classList.remove("is-open-fallback");
        finishClose();
      }
    };
    dialog.querySelector(".gco-irv-close").addEventListener("click", close);
    dialog.addEventListener("close", finishClose);
    dialog.addEventListener("click", event => { if (event.target === dialog) close(); });
    return dialog;
  }

  function openInApp(link, url, supplied = {}) {
    if (activeVisit) recordVisit();
    const dialog = createViewer();
    const context = getContext(link, url, supplied);
    const frameWrap = dialog.querySelector("#gcoInAppResourceFrameWrap");
    const title = dialog.querySelector("#gcoInAppResourceTitle");
    const subtitle = dialog.querySelector("#gcoInAppResourceContext");
    const notice = dialog.querySelector("#gcoInAppResourceNotice");
    const fallback = dialog.querySelector("#gcoInAppResourceFallback");
    frameWrap.replaceChildren();
    title.textContent = context.title;
    subtitle.textContent = [context.subject, context.topic].filter(Boolean).join(" · ") || "Saved learning resource";
    fallback.href = url;
    fallback.hidden = false;

    const frame = document.createElement("iframe");
    frame.className = "gco-irv-frame";
    frame.title = `${context.title} — displayed inside GCSE ONTRACK`;
    frame.loading = "eager";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    frame.allowFullscreen = true;
    // Third-party content cannot navigate the top-level ONTRACK page or open
    // pop-up tabs. Arbitrary pages get an opaque origin; only the fixed,
    // privacy-enhanced YouTube player receives same-origin support.
    frame.setAttribute("sandbox", frameSandboxFor(url));
    frame.src = youtubeEmbedUrl(url) || url;
    frameWrap.appendChild(frame);

    notice.textContent = "ONTRACK keeps this viewer open wherever the provider permits embedding. Some sites block in-page display, sign-in or playback; that restriction cannot be bypassed. The viewer records visible time only — not proof that the resource was read or understood.";
    triggerToRestore = link instanceof Element ? link : document.activeElement;
    activeVisit = {
      ...context,
      url: canonicalUrl(url) || url,
      openedAt: new Date().toISOString(),
      visibleSeconds: 0
    };
    visibleSince = document.visibilityState === "visible" ? Date.now() : null;
    saveResourceOpen(url);

    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else {
        dialog.setAttribute("open", "");
        dialog.classList.add("is-open-fallback");
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
      }
    }
    dialog.querySelector(".gco-irv-close").focus();
  }

  function findTopicHubResource(button) {
    const title = String(button?.textContent || "").trim();
    const own = readObject(MODEL_KEY).topicLearningHub_v1?.own || {};
    for (const rows of Object.values(own)) {
      if (!Array.isArray(rows)) continue;
      const match = rows.find(item => item && String(item.title || "").trim() === title && safeExternalUrl(item.url));
      if (match) return match;
    }
    return null;
  }

  function legacyButtonTarget(target) {
    const libraryButton = target.closest(".gco-session-library-item button.gco-rw-small");
    if (libraryButton && /^open inside site$/i.test(libraryButton.textContent.trim())) {
      const row = libraryButton.closest(".gco-session-library-item");
      const textNode = row?.querySelector(".gco-session-library-main span");
      const raw = textNode?.textContent || "";
      const own = findTopicHubResource(row?.querySelector(".gco-session-library-main strong")?.textContent || "");
      const url = safeExternalUrl(raw) || safeExternalUrl(own?.url);
      if (url) return { link: libraryButton, url, supplied: { title: row?.querySelector("strong")?.textContent || own?.title || "Learning resource" } };
    }

    const hubButton = target.closest(".gco-hub-own-row button.gco-hub-btn.secondary");
    if (hubButton && !/^(attach saved|add resource|remove)$/i.test(hubButton.textContent.trim())) {
      const item = findTopicHubResource(hubButton);
      const url = safeExternalUrl(item?.url);
      if (url) return { link: hubButton, url, supplied: { title: item.title, subject: item.subject, topic: item.topic } };
    }
    return null;
  }

  function guardSavedAttachment(target, event) {
    const button = target.closest(".gco-rw-saved-choice button.gco-rw-small");
    if (!button || !/^attach$/i.test(button.textContent.trim())) return false;
    const dialog = button.closest(".gco-rw-dialog");
    const subtitle = dialog?.querySelector("#gcoRwSubtitle")?.textContent || "";
    const separator = subtitle.indexOf(" — ");
    if (separator < 0) return false;
    const topic = subtitle.slice(separator + 3).trim().toLowerCase();
    const metadata = button.closest(".gco-rw-saved-choice")?.querySelector(".gco-rw-note")?.textContent || "";
    const storedTags = metadata.split(" · ")[0];
    if (topicTagMatches(storedTags, topic)) return false;

    event.preventDefault();
    event.stopPropagation();
    button.disabled = true;
    button.textContent = "Exact topic match required";
    const row = button.closest(".gco-rw-saved-choice");
    if (row && !row.querySelector(".gco-rw-topic-warning")) {
      const note = document.createElement("p");
      note.className = "gco-rw-note gco-rw-topic-warning";
      note.textContent = "This saved link is not tagged to this exact topic, so ONTRACK has not attached it. Use Add resource when you have a direct match.";
      row.appendChild(note);
    }
    return true;
  }

  function shouldInterceptAnchor(anchor) {
    if (!anchor) return false;
    if (anchor.hasAttribute("data-gco-external-choice") ||
        anchor.hasAttribute("data-gco-ignore-in-app-viewer") ||
        anchor.hasAttribute("download")) return false;
    return !anchor.matches?.(".gco-rw-fallback, .gco-rv-fallback");
  }

  function intercept(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (guardSavedAttachment(target, event)) return;
    const anchor = target.closest("a[href]");
    if (shouldInterceptAnchor(anchor)) {
      const url = safeExternalUrl(anchor.href);
      if (url) {
        event.preventDefault();
        event.stopPropagation();
        openInApp(anchor, url);
        return;
      }
      try {
        const internal = new URL(anchor.href, window.location.href);
        if (internal.origin === window.location.origin && anchor.target === "_blank" && !anchor.hasAttribute("download")) {
          anchor.removeAttribute("target");
        }
      } catch (_) { /* Leave non-page links untouched. */ }
    }
    const legacy = legacyButtonTarget(target);
    if (legacy) {
      event.preventDefault();
      event.stopPropagation();
      openInApp(legacy.link, legacy.url, legacy.supplied);
    }
  }

  function install() {
    if (document.documentElement.dataset.gcoInAppResourceViewer === "true") return;
    document.documentElement.dataset.gcoInAppResourceViewer = "true";
    // Window capture runs before older document-level resource handlers, so
    // there is a single viewer and no duplicate modal/tab opening.
    window.addEventListener("click", intercept, true);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") stopVisibleClock();
      else startVisibleClock();
    });
    window.addEventListener("pagehide", recordVisit);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
  else install();

  window.GCOInAppResourceViewer = Object.freeze({
    open(raw, title, context = {}) {
      const url = safeExternalUrl(raw);
      if (!url) return false;
      openInApp(null, url, { ...context, title: title || context.title });
      return true;
    },
    close() {
      const dialog = document.getElementById(VIEWER_ID);
      if (dialog?.open) dialog.close();
    }
  });

  if (window.__GCO_IN_APP_RESOURCE_VIEWER_TEST_MODE__ === true) {
    window.GCOInAppResourceViewerTest = Object.freeze({ safeExternalUrl, canonicalUrl, youtubeEmbedUrl, frameSandboxFor, topicTagMatches, shouldInterceptAnchor, resolveResourceContext });
  }
})();
