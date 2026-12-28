/* GCSE ONTRACK — transparent summary of in-app resource viewer use. */
(() => {
  "use strict";
  const KEY = "gcoResourceActivity_v1";
  const PANEL_ID = "gcoResourceActivityPanel";

  function readRows() {
    try {
      const rows = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(rows) ? rows.filter(row => row && row.event === "opened-in-ontrack") : [];
    } catch (_) { return []; }
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    if (total < 60) return `${total}s`;
    const minutes = Math.floor(total / 60);
    const remaining = total % 60;
    return remaining ? `${minutes}m ${remaining}s` : `${minutes}m`;
  }

  function make(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = String(value);
    return node;
  }

  function render() {
    const rows = readRows().sort((a, b) => String(b.closedAt || b.openedAt || "").localeCompare(String(a.closedAt || a.openedAt || "")));
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = make("section", "panel gco-resource-activity");
      panel.id = PANEL_ID;
      const anchor = document.querySelector(".progress-next");
      if (anchor?.parentNode) anchor.insertAdjacentElement("afterend", panel);
      else document.querySelector(".container")?.appendChild(panel);
    }
    panel.replaceChildren();
    const header = make("div", "gco-resource-activity-head");
    header.append(make("div", "", ""));
    const title = make("h2", "", "Resource activity");
    const subtitle = make("p", "", "Resources opened inside ONTRACK are recorded locally to help you find what you have used.");
    header.replaceChildren(title, subtitle);
    const totalVisible = rows.reduce((sum, row) => sum + Math.max(0, Number(row.visibleSeconds) || 0), 0);
    const stats = make("div", "gco-resource-activity-stats");
    const count = make("div", "gco-resource-activity-stat"); count.append(make("strong", "", rows.length), make("span", "", "Recorded opens"));
    const time = make("div", "gco-resource-activity-stat"); time.append(make("strong", "", formatTime(totalVisible)), make("span", "", "Viewer visible time"));
    stats.append(count, time);
    const note = make("p", "gco-resource-activity-note", "A viewer opening or visible time does not prove the page was read, the work was completed or the topic was understood. Use Learning Evidence and completed sessions for genuine progress evidence. The latest 300 viewer records are kept in this browser.");
    const recent = make("div", "gco-resource-activity-recent");
    recent.appendChild(make("h3", "", "Recently opened"));
    if (!rows.length) {
      recent.appendChild(make("p", "", "No in-app resource activity has been recorded yet. Open a topic resource from your timetable or Resource Centre to see it here."));
    } else {
      const list = make("ul", "gco-resource-activity-list");
      rows.slice(0, 5).forEach(row => {
        const item = make("li", "gco-resource-activity-item");
        const main = make("div", "gco-resource-activity-main");
        main.append(make("strong", "", row.title || "Learning resource"));
        main.append(make("span", "", [row.subject, row.topic].filter(Boolean).join(" · ") || "Topic not identified"));
        const detail = make("small", "", `Viewer visible ${formatTime(row.visibleSeconds)} · ${row.closedAt ? new Date(row.closedAt).toLocaleDateString() : "Date unavailable"}`);
        item.append(main, detail); list.appendChild(item);
      });
      recent.appendChild(list);
    }
    panel.append(header, stats, note, recent);
  }

  function install() {
    if (!document.querySelector("#progressPage") || document.getElementById(PANEL_ID)) return;
    render();
    window.addEventListener("storage", event => { if (!event.key || event.key === KEY) render(); });
    window.addEventListener("gco:resource-activity-updated", render);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
  else install();
})();
