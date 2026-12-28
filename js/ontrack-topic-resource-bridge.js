/* GCSE ONTRACK — exposes existing checked topic packs to the calendar drawer.
 * It reads only the exact resource cards already curated for the same session;
 * it does not invent or substitute a broad search result.
 */
(() => {
  "use strict";

  const MODEL_KEY = "gcoStudyPlanner_v1";
  const RESOURCE_KEY = "resources";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clean = (value, max = 180) => String(value ?? "").trim().slice(0, max);
  const BROAD_RESOURCE_URLS = new Set([
    "https://sherpa-online.com/study/aqa/gcse/history/practice-questions"
  ]);

  function isBroadResourceUrl(value) {
    const url = normalisedUrl(value);
    return Boolean(url && BROAD_RESOURCE_URLS.has(url));
  }

  function normalisedUrl(value) {
    try {
      const url = new URL(String(value || "").trim());
      if (!["https:", "http:"].includes(url.protocol) || !url.hostname || url.username || url.password) return "";
      url.hash = "";
      url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
      ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid", "si", "feature"].forEach(key => url.searchParams.delete(key));
      if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
      return url.href;
    } catch (_) { return ""; }
  }

  function readModel() {
    try {
      const model = JSON.parse(localStorage.getItem(MODEL_KEY) || "null");
      return model && typeof model === "object" && !Array.isArray(model) ? model : {};
    } catch (_) { return {}; }
  }

  function readResources() {
    try {
      const rows = typeof window.getCollection === "function"
        ? window.getCollection(RESOURCE_KEY)
        : JSON.parse(localStorage.getItem(RESOURCE_KEY) || "[]");
      return Array.isArray(rows) ? rows : null;
    } catch (_) { return null; }
  }

  function writeResources(rows) {
    if (typeof window.setCollection === "function") window.setCollection(RESOURCE_KEY, rows);
    else localStorage.setItem(RESOURCE_KEY, JSON.stringify(rows));
  }

  function sessionForCard(card, model) {
    const id = String(card.dataset.sessionId || "");
    const sessions = Array.isArray(model.sessions) ? model.sessions : [];
    const subjects = Array.isArray(model.subjects) ? model.subjects : [];
    if (id) {
      const exact = sessions.find(item => item && String(item.id || "") === id);
      if (exact) {
        const subject = subjects.find(item => item && item.name === exact.subject);
        return { ...exact, examBoard: exact.examBoard || subject?.examBoard || "" };
      }
    }
    const heading = $(":scope > h3", card)?.textContent || "";
    const split = heading.indexOf(" — ");
    if (split < 1) return null;
    const subject = heading.slice(0, split).trim();
    const topic = heading.slice(split + 3).trim();
    const matches = sessions.filter(item => item &&
      String(item.subject || "").toLowerCase() === subject.toLowerCase() &&
      String(item.topic || "").toLowerCase() === topic.toLowerCase());
    const selected = matches[0] || {};
    const subjectRecord = subjects.find(item => item && String(item.name || "").toLowerCase() === subject.toLowerCase());
    return { ...selected, subject, topic, examBoard: selected.examBoard || subjectRecord?.examBoard || "" };
  }

  function sessionMatches(candidate, requested) {
    if (!candidate || !requested) return false;
    const same = (a, b) => clean(a, 140).toLowerCase() === clean(b, 140).toLowerCase();
    if (!same(candidate.subject, requested.subject) || !same(candidate.topic, requested.topic)) return false;
    const board = clean(requested.examBoard || "", 60);
    return !board || !candidate.examBoard || same(candidate.examBoard, board);
  }

  function findSessionCard(session) {
    const model = readModel();
    const cards = $$("#weeklySchedule .timetable-session-card");
    return cards.find(card => {
      const candidate = sessionForCard(card, model);
      return sessionMatches(candidate, session) &&
        card.querySelector(".gco-topic-resource-panel, .topic-guide-resources");
    }) || null;
  }

  function getForSession(session) {
    const card = findSessionCard(session);
    if (!card) return { items: [], mapped: false };
    const panel = $(".gco-topic-resource-panel, .topic-guide-resources", card);
    if (!panel) return { items: [], mapped: false };
    const items = $$(".gco-topic-resource-item, .topic-guide-resource-card", panel).map(row => {
      const link = $("a.session-resource-link", row);
      const url = normalisedUrl(link?.href);
      if (!url || isBroadResourceUrl(url)) return null;
      const role = clean($(".resource-role, .topic-guide-resource-role", row)?.textContent || "Topic resource", 80);
      const description = clean($("p", row)?.textContent || "", 420);
      return {
        title: clean(link.textContent || "Topic learning resource", 180),
        url,
        role,
        description,
        match: `${clean(session.subject, 60)} · ${clean(session.topic, 140)}`,
        subject: clean(session.subject, 60),
        topic: clean(session.topic, 140),
        examBoard: clean(session.examBoard || "", 60)
      };
    }).filter(Boolean).slice(0, 3);
    return { items, mapped: items.length > 0, matchCount: items.length };
  }

  function addSessionLineage(session) {
    return [...new Set([
      session?.id,
      session?.rescheduledFromId,
      ...(Array.isArray(session?.rescheduledFromIds) ? session.rescheduledFromIds : [])
    ].map(value => String(value || "").trim()).filter(Boolean))];
  }

  function addTag(existing, topic) {
    const tags = String(existing.tag || existing.topic || "").split(";").map(value => value.trim()).filter(Boolean);
    if (topic && !tags.some(value => value.toLowerCase() === topic.toLowerCase())) tags.push(topic);
    return tags.join("; ").slice(0, 180);
  }

  function saveToLibrary(item, session, button) {
    const url = normalisedUrl(item?.url);
    if (!url || !session?.subject || !session?.topic) {
      if (button) button.textContent = "Could not save — resource details unavailable";
      return false;
    }
    const rows = readResources();
    if (!rows) {
      if (button) button.textContent = "Resource Library could not be read safely";
      return false;
    }
    const existing = rows.find(row => row && normalisedUrl(row.url) === url);
    if (existing) {
      if (existing.deleted || existing.archived) {
        if (button) button.textContent = "Existing copy is archived — restore it first";
        return false;
      }
      const oldSubject = clean(existing.subject || "", 60).toLowerCase();
      const newSubject = clean(session.subject, 60).toLowerCase();
      if (oldSubject && oldSubject !== "general" && oldSubject !== newSubject) {
        if (button) button.textContent = "Already saved under a different subject — check it first";
        return false;
      }
      existing.subject = existing.subject && existing.subject !== "General" ? existing.subject : clean(session.subject, 60);
      existing.topic = clean(existing.topic || session.topic, 140);
      existing.tag = addTag(existing, session.topic);
      existing.linkedSessionIds = [...new Set([...(Array.isArray(existing.linkedSessionIds) ? existing.linkedSessionIds : []), ...addSessionLineage(session)])];
      existing.lastEdited = Date.now();
      try { writeResources(rows); }
      catch (_) { if (button) button.textContent = "Could not save the session link — try again"; return false; }
      if (button) { button.textContent = "✓ Already saved · linked to this session"; button.disabled = true; }
      window.dispatchEvent(new CustomEvent("gco:resource-updated"));
      return true;
    }

    const role = clean(item.role || "Learning resource", 80);
    const resourceType = /video/i.test(role) ? "Video lesson" : /past.paper/i.test(role) ? "Past paper" : /practice/i.test(role) ? "Practice questions" : "Learning resource";
    const record = {
      id: typeof window.uid === "function" ? window.uid("res") : `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      shortId: Math.random().toString(36).slice(2, 8).toUpperCase(),
      title: clean(item.title || `${session.subject}: ${session.topic}`, 140),
      url,
      subject: clean(session.subject, 60),
      topic: clean(session.topic, 140),
      tag: clean(session.topic, 140),
      resourceType,
      note: `Checked topic match for ${clean(session.subject, 60)} · ${clean(session.topic, 140)}. ${clean(item.description || "", 850)}`.slice(0, 1200),
      priority: "Medium", rating: 3, favourite: false, pinned: false,
      archived: false, deleted: false, deletedDate: null, clicks: 0,
      created: Date.now(), lastEdited: null, lastOpened: null,
      linkedSessionIds: addSessionLineage(session)
    };
    try { writeResources([record, ...rows]); }
    catch (_) { if (button) button.textContent = "Could not save the resource — existing records were kept"; return false; }
    if (button) { button.textContent = "✓ Saved and linked to this session"; button.disabled = true; }
    window.dispatchEvent(new CustomEvent("gco:resource-updated"));
    return true;
  }

  window.GCOTopicResourceCatalog = Object.freeze({ getForSession, saveToLibrary });
  if (window.__GCO_TOPIC_RESOURCE_BRIDGE_TEST_MODE__ === true) {
    window.GCOTopicResourceCatalogTest = Object.freeze({ normalisedUrl, sessionMatches, addSessionLineage, isBroadResourceUrl });
  }
})();
