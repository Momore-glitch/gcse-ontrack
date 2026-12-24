/* GCSE ONTRACK — polished, connected Resource Centre. */
(() => {
  "use strict";

  const Core = window.GCOResourceCentreCore;
  if (!Core) return;

  const RESOURCE_KEY = "resources";
  const MODEL_KEY = "gcoStudyPlanner_v1";
  const $ = id => document.getElementById(id);
  const state = { resources: [], view: "active", search: "", subject: "all", type: "all", priority: "all", dialog: null, loadError: false };

  const el = (tag, cls = "", value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = String(value);
    return node;
  };
  const action = (label, cls, handler) => {
    const node = el("button", cls || "rc-button rc-button-quiet", label);
    node.type = "button";
    node.addEventListener("click", handler);
    return node;
  };
  const readResources = () => {
    try {
      const raw = localStorage.getItem(RESOURCE_KEY);
      // A present but unreadable/wrong-shaped library must never be displayed as
      // an empty library that a later save could appear to replace.
      const data = raw !== null
        ? JSON.parse(raw)
        : typeof window.getCollection === "function" ? window.getCollection(RESOURCE_KEY) : [];
      if (!Array.isArray(data)) throw new Error("The saved Resource Centre data is not a valid resource list.");
      state.loadError = false;
      return data.map(item => Core.normaliseResource(item));
    } catch (error) {
      state.loadError = true;
      console.warn("GCSE ONTRACK could not read saved resources.", error);
      return [];
    }
  };
  const saveResources = rows => {
    if (state.loadError) {
      showNotice("The saved Resource Centre could not be read safely. Changes are disabled so existing data is not overwritten. Use your full workspace backup or the last valid recovery copy before trying again.", true);
      return false;
    }
    try {
      if (typeof window.setCollection === "function") window.setCollection(RESOURCE_KEY, rows);
      else localStorage.setItem(RESOURCE_KEY, JSON.stringify(rows));
      state.resources = rows.map(item => Core.normaliseResource(item));
      render();
      return true;
    } catch (error) {
      console.error("GCSE ONTRACK could not save the Resource Centre.", error);
      showNotice("Your browser could not save this change. Your previous resource library has been kept.", true);
      return false;
    }
  };
  const readModel = () => {
    try {
      const value = JSON.parse(localStorage.getItem(MODEL_KEY) || "null");
      return value && typeof value === "object" && !Array.isArray(value) && Array.isArray(value.sessions)
        ? value : { subjects: [], sessions: [] };
    } catch (_) { return { subjects: [], sessions: [] }; }
  };
  const formatDate = value => {
    if (!value) return "Date not set";
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };
  const formatSession = session => {
    const start = Math.max(0, Number(session.startMinutes) || 0);
    const time = `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`;
    const when = session.date ? formatDate(session.date) : `Every ${session.day || "week"}`;
    return `${when} · ${time}`;
  };
  const activeRows = () => state.resources.filter(item => !item.deleted && !item.archived);
  const viewRows = () => state.resources.filter(item => state.view === "archive"
    ? item.archived && !item.deleted
    : state.view === "bin" ? item.deleted : !item.archived && !item.deleted);

  function showNotice(message, isError = false) {
    const host = $("rcStatus");
    if (!host) return;
    host.textContent = message;
    host.classList.toggle("is-error", Boolean(isError));
  }

  function badge(label, className, colour) {
    const node = el("span", className, label);
    if (colour) node.style.setProperty("--rc-badge-colour", colour);
    return node;
  }

  function currentLinkedSessions(resource) {
    const model = readModel();
    return Core.linkedSessionsForResource(model.sessions, resource);
  }

  function updateSummary() {
    const active = activeRows();
    const linked = active.filter(item => item.linkedSessionIds?.length).length;
    const favourites = active.filter(item => item.favourite).length;
    $("rcActiveCount").textContent = String(active.length);
    $("rcLinkedCount").textContent = String(linked);
    $("rcFavouriteCount").textContent = String(favourites);
    $("rcArchiveCount").textContent = String(state.resources.filter(item => item.archived && !item.deleted).length);
    $("rcBinCount").textContent = String(state.resources.filter(item => item.deleted).length);
  }

  function matchesFilters(item) {
    if (state.subject !== "all" && item.subject !== state.subject && !(item.relatedSubjects || []).includes(state.subject)) return false;
    if (state.type !== "all" && item.resourceType !== state.type) return false;
    if (state.priority !== "all" && item.priority !== state.priority) return false;
    if (state.search) {
      const query = state.search.toLowerCase();
      const haystack = [
        item.title, item.url, item.subject, item.topic, item.resourceType,
        item.priority, item.note, ...(item.relatedSubjects || [])
      ].join(" ").toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  }

  function cardFor(item) {
    const card = el("article", "rc-resource-card");
    card.dataset.resourceId = item.id;

    const top = el("div", "rc-resource-top");
    const categories = el("div", "rc-resource-categories");
    categories.append(
      badge(item.subject, "rc-subject-badge", Core.SUBJECT_COLOURS[item.subject] || Core.SUBJECT_COLOURS.General),
      badge(item.resourceType, "rc-type-badge", Core.TYPE_COLOURS[item.resourceType] || Core.TYPE_COLOURS.Other)
    );
    top.appendChild(categories);
    const menu = el("div", "rc-resource-menu");
    if (item.pinned) menu.appendChild(badge("Pinned", "rc-small-badge"));
    if (item.favourite) menu.appendChild(badge("Favourite", "rc-small-badge"));
    top.appendChild(menu);
    card.appendChild(top);

    const title = el("h2", "rc-resource-title", item.title);
    card.appendChild(title);

    const meta = el("p", "rc-resource-meta", [
      item.topic || "General resource",
      item.priority ? `${item.priority} priority` : "",
      `${item.rating}/5 usefulness`
    ].filter(Boolean).join(" · "));
    card.appendChild(meta);

    if (item.note) card.appendChild(el("p", "rc-resource-note", item.note));
    const host = Core.hostOf(item.url);
    if (host) card.appendChild(el("p", "rc-resource-host", host));

    const linked = currentLinkedSessions(item);
    const linkedWrap = el("div", "rc-linked-summary");
    if (linked.length) {
      const label = el("strong", "", `${linked.length} linked session${linked.length === 1 ? "" : "s"}`);
      linkedWrap.appendChild(label);
      const names = linked.slice(0, 2).map(session => `${session.subject} · ${session.topic || "Study session"}`).join(" / ");
      linkedWrap.appendChild(el("span", "", names + (linked.length > 2 ? ` +${linked.length - 2} more` : "")));
    } else {
      linkedWrap.appendChild(el("span", "rc-unlinked", "Not linked to a session yet"));
    }
    card.appendChild(linkedWrap);

    const footer = el("div", "rc-resource-actions");
    if (item.url) {
      const open = el("a", "rc-button rc-button-primary", "Open resource ↗");
      open.href = item.url;
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      open.addEventListener("click", () => trackOpen(item.id));
      footer.appendChild(open);
    } else {
      footer.appendChild(el("span", "rc-link-unavailable", "Link unavailable — edit this saved record"));
    }
    footer.appendChild(action(linked.length ? "Manage sessions" : "Link to session", "rc-button rc-button-quiet", () => openLinkDialog(item)));
    footer.appendChild(action("Edit", "rc-button rc-button-quiet", () => openResourceDialog(item)));
    footer.appendChild(action(item.favourite ? "Remove favourite" : "Favourite", "rc-button rc-button-quiet", () => toggleFavourite(item.id)));
    footer.appendChild(action(state.view === "archive" ? "Restore" : state.view === "bin" ? "Restore" : "Archive", "rc-button rc-button-quiet", () => state.view === "bin" ? restoreResource(item.id) : state.view === "archive" ? restoreResource(item.id) : archiveResource(item.id)));
    if (state.view === "bin") footer.appendChild(action("Delete permanently", "rc-button rc-button-danger", () => deleteForever(item.id)));
    else if (state.view === "active") footer.appendChild(action("Delete", "rc-button rc-button-quiet", () => moveToBin(item.id)));
    card.appendChild(footer);
    return card;
  }

  function render() {
    const grid = $("rcResourceGrid");
    if (!grid) return;
    updateSummary();
    const rows = viewRows().filter(matchesFilters).sort((a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      Number(b.favourite) - Number(a.favourite) ||
      Number(b.lastEdited || b.created || 0) - Number(a.lastEdited || a.created || 0)
    );
    grid.replaceChildren();
    rows.forEach(item => grid.appendChild(cardFor(item)));

    const totalInView = viewRows().length;
    $("rcResultSummary").textContent = state.search || state.subject !== "all" || state.type !== "all" || state.priority !== "all"
      ? `Showing ${rows.length} of ${totalInView} resources`
      : `${totalInView} resource${totalInView === 1 ? "" : "s"}`;

    const empty = $("rcEmptyState");
    if (empty) {
      empty.hidden = rows.length > 0;
      const heading = empty.querySelector("h2");
      const message = empty.querySelector("p");
      if (state.loadError) {
        if (heading) heading.textContent = "Your library needs recovery";
        if (message) message.textContent = "ONTRACK could not safely read the saved resource records. No records have been replaced. Changes are disabled until the saved data can be recovered.";
      } else {
        if (heading) heading.textContent = state.search || state.subject !== "all" || state.type !== "all" || state.priority !== "all"
          ? "No matching resources" : state.view === "archive" ? "Your archive is empty" : state.view === "bin" ? "Your recycle bin is empty" : "Start building your library";
        if (message) message.textContent = state.search || state.subject !== "all" || state.type !== "all" || state.priority !== "all"
          ? "Try changing the search or filters." : state.view === "archive" ? "Resources you archive will appear here." : state.view === "bin" ? "Deleted resources stay here until you remove them permanently." : "Add a resource link. ONTRACK will suggest its subject, topic and type, then let you check the details.";
      }
    }
    document.querySelectorAll("[data-rc-view]").forEach(button => {
      const active = button.dataset.rcView === state.view;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function trackOpen(id) {
    const item = state.resources.find(record => record.id === id);
    if (!item) return;
    item.clicks = Math.max(0, Number(item.clicks) || 0) + 1;
    item.lastOpened = Date.now();
    try { window.setCollection(RESOURCE_KEY, state.resources); } catch (error) {
      console.warn("Resource open count could not be saved.", error);
    }
  }

  function updateResource(id, transform) {
    const rows = state.resources.map(item => ({ ...item, linkedSessionIds: [...(item.linkedSessionIds || [])] }));
    const item = rows.find(record => record.id === id);
    if (!item) return;
    transform(item);
    item.lastEdited = Date.now();
    saveResources(rows);
  }
  function toggleFavourite(id) { updateResource(id, item => { item.favourite = !item.favourite; }); }
  function archiveResource(id) {
    updateResource(id, item => { item.archived = true; });
    showNotice("Resource archived. You can restore it from the Archive.");
  }
  function restoreResource(id) {
    state.view = "active";
    updateResource(id, item => { item.archived = false; item.deleted = false; item.deletedDate = null; });
    showNotice("Resource restored to your active library.");
  }
  function moveToBin(id) {
    updateResource(id, item => { item.deleted = true; item.deletedDate = Date.now(); });
    showNotice("Resource moved to the Recycle Bin.");
  }
  function deleteForever(id) {
    const item = state.resources.find(record => record.id === id);
    if (!item || !window.confirm(`Permanently delete “${item.title}”? This cannot be undone.`)) return;
    saveResources(state.resources.filter(record => record.id !== id));
    showNotice("Resource permanently deleted.");
  }

  function removeOldDialog() {
    if (state.dialog?.open) state.dialog.close();
    state.dialog?.remove();
    state.dialog = null;
  }
  function makeDialog(title, subtitle) {
    removeOldDialog();
    const dialog = el("dialog", "rc-dialog");
    const shell = el("div", "rc-dialog-shell");
    const header = el("header", "rc-dialog-header");
    const copy = el("div", "");
    copy.append(el("span", "rc-kicker", "GCSE ONTRACK RESOURCE CENTRE"), el("h2", "", title), el("p", "", subtitle));
    const close = action("×", "rc-dialog-close", removeOldDialog);
    close.setAttribute("aria-label", "Close dialog");
    header.append(copy, close);
    const body = el("div", "rc-dialog-body");
    const footer = el("footer", "rc-dialog-footer");
    shell.append(header, body, footer);
    dialog.appendChild(shell);
    dialog.addEventListener("click", event => { if (event.target === dialog) removeOldDialog(); });
    dialog.addEventListener("close", () => { if (state.dialog === dialog) state.dialog = null; });
    $("rcDialogHost").appendChild(dialog);
    state.dialog = dialog;
    dialog.showModal();
    return { dialog, body, footer };
  }
  function field(labelText, input, hint = "") {
    const wrap = el("label", "rc-field");
    wrap.append(el("span", "rc-field-label", labelText), input);
    if (hint) wrap.appendChild(el("small", "rc-field-hint", hint));
    return wrap;
  }
  function textInput(value = "", placeholder = "", type = "text") {
    const input = document.createElement("input");
    input.type = type;
    input.value = value;
    input.placeholder = placeholder;
    return input;
  }
  function selectInput(options, value) {
    const input = document.createElement("select");
    options.forEach(([label, optionValue]) => {
      const option = el("option", "", label);
      option.value = optionValue;
      input.appendChild(option);
    });
    input.value = value;
    return input;
  }
  function selectOptions(items, includeGeneral = false) {
    return items.filter(item => includeGeneral || item !== "General").map(item => [item, item]);
  }

  function openResourceDialog(existing = null) {
    const isEditing = Boolean(existing);
    const { body, footer } = makeDialog(
      isEditing ? "Edit resource" : "Add a resource",
      isEditing ? "Update its categories, usefulness and priority. Existing session links are kept." : "Paste a link and ONTRACK will suggest the best subject, topic and resource type."
    );
    const form = document.createElement("form");
    form.className = "rc-form";
    form.noValidate = true;

    const url = textInput(existing?.url || "", "https://…", "url");
    url.autocomplete = "url";
    url.required = true;
    const title = textInput(existing?.title || "", "Optional — ONTRACK can create a title from the link");
    title.maxLength = 140;
    const type = selectInput(selectOptions(Core.TYPES, true), existing?.resourceType || "Website");
    const subject = selectInput(selectOptions(Core.SUBJECTS, true), existing?.subject || "General");
    const topic = textInput(existing?.topic || existing?.tag || "", "e.g. Cell structure");
    topic.maxLength = 120;
    const priority = selectInput([["High", "High"], ["Medium", "Medium"], ["Low", "Low"]], existing?.priority || "Medium");
    const rating = selectInput([["1 — Not useful yet", "1"], ["2 — Limited", "2"], ["3 — Useful", "3"], ["4 — Very useful", "4"], ["5 — Excellent", "5"]], String(existing?.rating || 3));
    const note = document.createElement("textarea");
    note.rows = 3;
    note.maxLength = 1200;
    note.placeholder = "Optional note — where to start, which section to use, or why you saved it.";
    note.value = existing?.note || "";

    const suggestion = el("div", "rc-categorisation-preview");
    suggestion.setAttribute("aria-live", "polite");
    const suggestionTitle = el("strong", "", "Category suggestions");
    const suggestionText = el("p", "", "Paste a link to suggest a subject, topic and resource type.");
    suggestion.append(suggestionTitle, suggestionText);

    const controls = { title, type, subject, topic };
    const manuallyEdited = { title: isEditing, type: isEditing, subject: isEditing, topic: isEditing };
    const setByUser = key => { manuallyEdited[key] = true; };
    [["type", type], ["subject", subject], ["topic", topic], ["title", title]].forEach(([key, input]) => {
      input.addEventListener(key === "topic" || key === "title" ? "input" : "change", () => setByUser(key));
    });

    function applySuggestions() {
      const analysis = Core.analyseResource(url.value, manuallyEdited.title ? title.value : "");
      if (!analysis.ok) {
        suggestionText.textContent = analysis.message;
        suggestion.classList.add("is-muted");
        return;
      }
      if (!manuallyEdited.title) title.value = analysis.title;
      if (!manuallyEdited.type) type.value = analysis.resourceType;
      if (!manuallyEdited.subject) subject.value = analysis.subject;
      if (!manuallyEdited.topic) topic.value = analysis.topic;
      const typeText = manuallyEdited.type ? type.value : analysis.resourceType;
      const subjectText = manuallyEdited.subject ? subject.value : analysis.subject;
      const topicText = manuallyEdited.topic ? topic.value : analysis.topic;
      suggestionText.textContent = `${analysis.message} Current suggestion: ${subjectText}${topicText ? ` · ${topicText}` : ""} · ${typeText}.`;
      suggestion.classList.toggle("is-muted", analysis.confidence === "none");
      suggestion.classList.toggle("is-general", analysis.subject === "General" && !topicText);
      suggestion.dataset.confidence = analysis.confidence;
    }
    url.addEventListener("input", applySuggestions);
    title.addEventListener("input", () => {
      if (!manuallyEdited.subject || !manuallyEdited.topic || !manuallyEdited.type) applySuggestions();
    });

    const row = el("div", "rc-form-grid");
    row.append(field("Resource title", title), field("Resource link", url));
    const categorisation = el("div", "rc-form-grid");
    categorisation.append(
      field("Subject", subject),
      field("Topic", topic, "Leave blank for a general platform or site homepage."),
      field("Resource type", type),
      field("Priority", priority),
      field("Usefulness rating", rating)
    );
    form.append(row, suggestion, categorisation, field("Notes", note));
    body.appendChild(form);

    const message = el("p", "rc-dialog-message");
    message.setAttribute("role", "status");
    footer.append(message);

    const save = action(isEditing ? "Save changes" : "Save resource", "rc-button rc-button-primary", () => {
      const safe = Core.safeUrl(url.value);
      if (!safe) { message.textContent = "Enter a valid http or https web address."; message.classList.add("is-error"); url.focus(); return; }
      const analysis = Core.analyseResource(safe, title.value);
      const cleanTitle = String(title.value || analysis.title).trim().slice(0, 140);
      if (!cleanTitle) { message.textContent = "Enter a title or allow ONTRACK to create one from the link."; title.focus(); return; }
      const topicValue = String(topic.value || "").trim().slice(0, 120);
      if (topicValue && subject.value === "General") {
        message.textContent = "Choose a subject before assigning a specific topic, or leave the topic blank for a general resource.";
        subject.focus(); return;
      }
      const duplicate = state.resources.find(item => item.url === safe && item.id !== existing?.id && !item.deleted);
      if (duplicate) {
        message.textContent = "That link is already saved. Edit the existing resource instead.";
        message.classList.add("is-error");
        return;
      }

      const record = Core.normaliseResource({
        ...(existing || {}),
        id: existing?.id || (typeof window.uid === "function" ? window.uid("res") : `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`),
        title: cleanTitle,
        url: safe,
        subject: subject.value,
        topic: topicValue,
        tag: topicValue,
        resourceType: type.value,
        priority: priority.value,
        rating: Number(rating.value),
        note: note.value,
        created: existing?.created || Date.now(),
        linkedSessionIds: existing?.linkedSessionIds || [],
        favourite: existing?.favourite || false,
        pinned: existing?.pinned || false,
        archived: false,
        deleted: false
      });
      const rows = [...state.resources];
      if (existing) {
        const index = rows.findIndex(item => item.id === existing.id);
        if (index >= 0) rows[index] = record;
      } else rows.unshift(record);
      if (saveResources(rows)) {
        removeOldDialog();
        state.view = "active";
        render();
        const visible = matchesFilters(record);
        showNotice(existing
          ? (visible ? "Resource updated. Its links to timetable sessions have been kept." : "Resource updated. Your current filters hide it; adjust the filters to view it.")
          : (visible ? "Resource saved to your library." : "Resource saved. Your current filters hide it; adjust the filters to view it."));
      }
    });
    const cancel = action("Cancel", "rc-button rc-button-quiet", removeOldDialog);
    footer.append(save, cancel);

    if (!isEditing) applySuggestions();
  }

  function openLinkDialog(resource) {
    const model = readModel();
    const sessions = model.sessions
      .filter(session => session && session.kind !== "break" && session.subject && session.topic && session.status !== "missed")
      .sort((a, b) => {
        const aPlanned = a.status === "planned" ? 0 : 1;
        const bPlanned = b.status === "planned" ? 0 : 1;
        return aPlanned - bPlanned ||
          String(a.date || a.nextOccurrenceDate || "9999").localeCompare(String(b.date || b.nextOccurrenceDate || "9999")) ||
          (Number(a.startMinutes) || 0) - (Number(b.startMinutes) || 0);
      });
    const { body, footer } = makeDialog("Link to study sessions", `Choose the sessions where “${resource.title}” should appear.`);
    if (!sessions.length) {
      body.append(
        el("p", "rc-dialog-empty", "There are no eligible study sessions to link yet."),
        el("p", "rc-field-hint", "Create a study session in Planner or Timetable first. Your resource will stay saved in the library.")
      );
    } else {
      const search = textInput("", "Search by subject or topic");
      search.type = "search";
      body.appendChild(field("Find a session", search));
      const list = el("div", "rc-session-choice-list");
      body.appendChild(list);
      const selected = new Set(resource.linkedSessionIds || []);
      const summary = el("p", "rc-dialog-message", "0 sessions selected.");
      summary.setAttribute("aria-live", "polite");
      function updateSummary() {
        const count = sessions.filter(session => Core.sessionLinkIds(session).some(id => selected.has(id))).length;
        summary.textContent = `${count} session${count === 1 ? "" : "s"} selected.`;
      }
      function renderChoices() {
        list.replaceChildren();
        const query = search.value.trim().toLowerCase();
        const visible = sessions.filter(session => `${session.subject} ${session.topic}`.toLowerCase().includes(query));
        if (!visible.length) list.appendChild(el("p", "rc-dialog-empty", "No sessions match that search."));
        visible.forEach(session => {
          const label = el("label", "rc-session-choice");
          const checkbox = document.createElement("input");
          checkbox.type = "checkbox";
          checkbox.checked = Core.sessionLinkIds(session).some(id => selected.has(id));
          checkbox.addEventListener("change", () => {
            const updated = Core.setSessionAssociated([...selected], session, checkbox.checked);
            selected.clear();
            updated.forEach(id => selected.add(id));
            updateSummary();
          });
          const info = el("span", "rc-session-choice-info");
          info.append(el("strong", "", `${session.subject} · ${session.topic}`), el("small", "", `${formatSession(session)} · ${Number(session.durationMinutes) || 25} min · ${session.status === "completed" ? "Completed record" : "Planned"}`));
          label.append(checkbox, info);
          list.appendChild(label);
        });
      }
      search.addEventListener("input", renderChoices);
      renderChoices();
      updateSummary();
      body.appendChild(summary);
      const save = action("Save session links", "rc-button rc-button-primary", () => {
        updateResource(resource.id, item => { item.linkedSessionIds = [...selected]; });
        removeOldDialog();
        showNotice("Resource links updated. They will appear in the selected timetable sessions.");
      });
      footer.append(save);
    }
    footer.appendChild(action("Close", "rc-button rc-button-quiet", removeOldDialog));
  }

  function clearFilters() {
    state.search = "";
    state.subject = "all";
    state.type = "all";
    state.priority = "all";
    $("rcSearch").value = "";
    $("rcSubjectFilter").value = "all";
    $("rcTypeFilter").value = "all";
    $("rcPriorityFilter").value = "all";
    render();
  }

  function exportLibrary() {
    const bundle = {
      product: "GCSE ONTRACK",
      backupType: "resource-library",
      version: 2,
      exportedAt: new Date().toISOString(),
      resources: state.resources
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `gcse-ontrack-resource-library-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showNotice("Resource-library backup exported.");
  }

  async function importLibrary(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return showNotice("That backup is larger than 2 MB.", true);
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = Array.isArray(parsed) ? parsed : parsed.resources;
      if (!Array.isArray(incoming) || incoming.length > 500) throw new Error("Choose a valid GCSE ONTRACK resource-library backup.");
      const prepared = Core.prepareLibraryImport(incoming, state.resources, {
        idFactory: () => typeof window.uid === "function" ? window.uid("res") : `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
      });
      const { resources, counts } = prepared;
      if (!counts.added) {
        const reasons = [];
        if (counts.duplicates) reasons.push(`${counts.duplicates} duplicate`);
        if (counts.irrelevant) reasons.push(`${counts.irrelevant} unrelated or unsuitable`);
        if (counts.invalid) reasons.push(`${counts.invalid} invalid`);
        showNotice(`Nothing new was imported${reasons.length ? `: ${reasons.join(", ")}` : ". Existing resources were left unchanged."}.`);
        return;
      }
      if (saveResources([...state.resources, ...resources])) {
        const skipped = [];
        if (counts.duplicates) skipped.push(`${counts.duplicates} duplicate`);
        if (counts.irrelevant) skipped.push(`${counts.irrelevant} unrelated or unsuitable`);
        if (counts.invalid) skipped.push(`${counts.invalid} invalid`);
        showNotice(`Imported ${counts.added} resource${counts.added === 1 ? "" : "s"}${skipped.length ? `; skipped ${skipped.join(", ")}` : ""}. Existing links and records were kept.`);
      }
    } catch (error) {
      showNotice(error.message || "The backup could not be imported.", true);
    } finally {
      $("rcImportFile").value = "";
    }
  }

  function start() {
    if (!$("resourceCentreApp")) return;
    state.resources = readResources();
    if (state.loadError) {
      ["rcAddResourceButton", "rcEmptyAddButton", "rcImportButton", "rcExportButton"].forEach(id => {
        const control = $(id);
        if (control) control.disabled = true;
      });
      showNotice("The saved Resource Centre data could not be read. ONTRACK has opened this page in protected, read-only mode; no resource records have been overwritten.", true);
    }

    $("rcAddResourceButton").addEventListener("click", () => { if (!state.loadError) openResourceDialog(); });
    $("rcEmptyAddButton")?.addEventListener("click", () => openResourceDialog());
    $("rcSearch").addEventListener("input", event => { state.search = event.target.value.trim(); render(); });
    $("rcSubjectFilter").addEventListener("change", event => { state.subject = event.target.value; render(); });
    $("rcTypeFilter").addEventListener("change", event => { state.type = event.target.value; render(); });
    $("rcPriorityFilter").addEventListener("change", event => { state.priority = event.target.value; render(); });
    $("rcResetFilters").addEventListener("click", clearFilters);
    $("rcExportButton").addEventListener("click", exportLibrary);
    $("rcImportButton").addEventListener("click", () => $("rcImportFile").click());
    $("rcImportFile").addEventListener("change", event => importLibrary(event.target.files?.[0]));
    document.querySelectorAll("[data-rc-view]").forEach(button => {
      button.addEventListener("click", () => { state.view = button.dataset.rcView; clearFilters(); });
    });
    render();
  }

  document.addEventListener("DOMContentLoaded", start, { once: true });
  if (document.readyState !== "loading") start();

  if (window.__GCO_RESOURCE_CENTRE_TEST_MODE__ === true) {
    window.GCOResourceCentreTest = Object.freeze({ readResources, saveResources, formatSession, matchesFilters });
  }
})();
