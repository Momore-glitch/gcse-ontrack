/* GCSE ONTRACK — exact resource-to-session links from the Resource Centre. */
(() => {
  "use strict";
  const MODEL_KEY = "gcoStudyPlanner_v1";
  const RESOURCE_KEY = "resources";
  const host = document.getElementById("weeklySchedule");
  if (!host) return;
  const readModel = () => {
    try { const value = JSON.parse(localStorage.getItem(MODEL_KEY) || "null"); return value && Array.isArray(value.sessions) ? value : null; }
    catch (_) { return null; }
  };
  const readResources = () => {
    try {
      const value = typeof window.getCollection === "function" ? window.getCollection(RESOURCE_KEY) : JSON.parse(localStorage.getItem(RESOURCE_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (_) { return []; }
  };
  const writeResources = value => {
    if (typeof window.setCollection === "function") window.setCollection(RESOURCE_KEY, value);
    else localStorage.setItem(RESOURCE_KEY, JSON.stringify(value));
  };
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = String(text); return node; };
  const safeUrl = value => {
    try { const url = new URL(String(value || "").trim()); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : ""; }
    catch (_) { return ""; }
  };
  function renderCard(card, session) {
    if (!session || session.kind === "break") return;
    const rows = readResources().filter(item => item && !item.deleted && !item.archived && Array.isArray(item.linkedSessionIds) && item.linkedSessionIds.includes(String(session.id)));
    const signature = rows.map(item => `${item.id}:${item.lastEdited || item.created || 0}`).join("|");
    let panel = card.querySelector(".gco-rc-session-links");
    if (panel?.dataset.signature === signature) return;
    panel?.remove();
    if (!rows.length) return;
    panel = el("details", "gco-rc-session-links"); panel.dataset.signature = signature;
    const summary = el("summary", "", `Resource Centre links · ${rows.length}`);
    const list = el("div", "gco-rc-session-resource-list");
    rows.forEach(resource => {
      const row = el("article", "gco-rc-session-resource");
      const info = el("div", "gco-rc-session-resource-info");
      info.append(el("strong", "", resource.title || "Saved resource"), el("span", "", `${resource.resourceType || "Resource"}${resource.topic ? ` · ${resource.topic}` : ""}`));
      const actions = el("div", "gco-rc-session-resource-actions");
      const url = safeUrl(resource.url);
      if (url) {
        const link = el("a", "btn secondary small", "Open resource ↗"); link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer";
        link.addEventListener("click", () => {
          const latest = readResources(); const stored = latest.find(item => item && item.id === resource.id);
          if (!stored) return;
          stored.clicks = Math.max(0, Number(stored.clicks) || 0) + 1; stored.lastOpened = Date.now();
          try { writeResources(latest); } catch (error) { console.warn("Could not update resource open history.", error); }
        });
        actions.appendChild(link);
      } else actions.appendChild(el("span", "gco-rc-unavailable", "Link unavailable"));
      const unlink = el("button", "btn secondary small", "Unlink"); unlink.type = "button";
      unlink.addEventListener("click", () => {
        const all = readResources();
        const target = all.find(item => item && item.id === resource.id);
        if (!target) return;
        target.linkedSessionIds = target.linkedSessionIds.filter(id => id !== String(session.id));
        try { writeResources(all); panel.remove(); renderCard(card, session); }
        catch (error) { console.warn("Could not unlink resource from study session.", error); }
      });
      actions.appendChild(unlink); row.append(info, actions); list.appendChild(row);
    });
    panel.append(summary, list);
    const actions = card.querySelector(".session-actions");
    if (actions) actions.insertAdjacentElement("beforebegin", panel); else card.appendChild(panel);
  }
  function renderAll() {
    const model = readModel(); if (!model) return;
    host.querySelectorAll(".timetable-session-card[data-session-id]").forEach(card => {
      const session = model.sessions.find(item => String(item.id) === String(card.dataset.sessionId));
      if (session) renderCard(card, session);
    });
  }
  renderAll();
  if (window.MutationObserver) {
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; renderAll(); });
    });
    observer.observe(host, { childList: true, subtree: true });
  }
  window.GCOResourceSessionLinks = Object.freeze({ renderAll });
})();
