/* GCSE ONTRACK — Automatic curriculum planner (AQA GCSE Biology 8461 pilot)
 *
 * Adds an opt-in automatic course-content mode to the existing Study Planner.
 * The existing scheduler remains the single source of truth for availability,
 * session lengths, allocation and conflict checks. This module supplies the
 * approved course topic sequence; it does not replace or migrate saved data.
 */
(() => {
  "use strict";

  const PREF_KEY = "gcoAutoCoursePlanner_v1";
  const COURSE = {
    id: "aqa-gcse-biology-8461",
    subject: "Biology",
    examBoard: "AQA",
    qualification: "GCSE Biology",
    specificationCode: "8461",
    specificationUrl: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification",
    practicalUrl: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/practical-assessment",
    sections: [
      {
        code: "4.1", name: "Cell biology", paper: 1,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/cell-biology",
        topics: [
          ["4.1.1.1", "Eukaryotes and prokaryotes"],
          ["4.1.1.2", "Animal and plant cell structures"],
          ["4.1.1.3", "Cell specialisation"],
          ["4.1.1.4", "Cell differentiation"],
          ["4.1.1.5", "Microscopy and magnification"],
          ["4.1.1.6", "Culturing microorganisms and aseptic technique"],
          ["4.1.2.1", "Chromosomes and genes"],
          ["4.1.2.2", "Mitosis and the cell cycle"],
          ["4.1.2.3", "Stem cells"],
          ["4.1.3.1", "Diffusion and exchange surfaces"],
          ["4.1.3.2", "Osmosis"],
          ["4.1.3.3", "Active transport"]
        ]
      },
      {
        code: "4.2", name: "Organisation", paper: 1,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/organisation",
        topics: [
          ["4.2.1", "Principles of organisation"],
          ["4.2.2.1", "The human digestive system and enzymes"],
          ["4.2.2.2", "The heart, lungs and blood vessels"],
          ["4.2.2.3", "Blood and its components"],
          ["4.2.2.4", "Coronary heart disease and treatments"],
          ["4.2.2.5", "Health and disease"],
          ["4.2.2.6", "Lifestyle risk factors and non-communicable disease"],
          ["4.2.2.7", "Cancer"],
          ["4.2.3.1", "Plant tissues and leaf structure"],
          ["4.2.3.2", "Plant transport systems: transpiration and translocation"]
        ]
      },
      {
        code: "4.3", name: "Infection and response", paper: 1,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/infection-and-response",
        topics: [
          ["4.3.1", "Communicable diseases and pathogens"],
          ["", "Viral diseases"],
          ["", "Bacterial diseases"],
          ["", "Fungal diseases"],
          ["", "Protist diseases"],
          ["", "Human defence systems and immunity"],
          ["", "Vaccination and immunity"],
          ["", "Antibiotics and painkillers"],
          ["", "Discovery and development of drugs"]
        ]
      },
      {
        code: "4.4", name: "Bioenergetics", paper: 1,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/bioenergetics",
        topics: [
          ["", "Photosynthetic reaction"],
          ["", "Rate of photosynthesis and limiting factors"],
          ["", "Uses of glucose from photosynthesis"],
          ["", "Aerobic and anaerobic respiration"],
          ["", "Response to exercise and oxygen debt"],
          ["", "Metabolism"]
        ]
      },
      {
        code: "4.5", name: "Homeostasis and response", paper: 2,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/homeostasis-and-response",
        topics: [
          ["", "Homeostasis and control systems"],
          ["", "The nervous system and reflex actions"],
          ["", "The brain and its functions (Biology only)"],
          ["", "The eye and vision (Biology only)"],
          ["", "Control of body temperature (Biology only)"],
          ["", "Hormonal coordination"],
          ["", "Control of blood glucose"],
          ["", "Maintaining water and nitrogen balance"],
          ["", "Hormones in human reproduction"],
          ["", "Contraception and fertility treatments"],
          ["", "Plant hormones and responses"]
        ]
      },
      {
        code: "4.6", name: "Inheritance, variation and evolution", paper: 2,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/inheritance-variation-and-evolution",
        topics: [
          ["", "Sexual and asexual reproduction"],
          ["", "Meiosis and genetic variation"],
          ["", "Advantages and disadvantages of reproductive methods"],
          ["", "DNA, genes and the genome"],
          ["", "DNA structure and protein synthesis"],
          ["", "Genetic inheritance and genetic diagrams"],
          ["", "Inherited disorders and sex determination"],
          ["", "Variation and evolution by natural selection"],
          ["", "Selective breeding"],
          ["", "Genetic engineering and cloning"]
        ]
      },
      {
        code: "4.7", name: "Ecology", paper: 2,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/ecology",
        topics: [
          ["", "Communities and interdependence"],
          ["", "Abiotic factors"],
          ["", "Biotic factors"],
          ["", "Adaptations and competition"],
          ["", "Levels of organisation and food chains"],
          ["", "The carbon and water cycles"],
          ["", "Decomposition and rate of decay"],
          ["", "Biodiversity and human impacts"],
          ["", "Waste management, land use and deforestation"],
          ["", "Global warming and sustainability"]
        ]
      }
    ],
    practicals: [
      { code: "RP1", title: "Use a light microscope to observe, draw and label plant and animal cells", section: "4.1" },
      { code: "RP2", title: "Investigate the effect of antiseptics or antibiotics on bacterial growth", section: "4.1" },
      { code: "RP3", title: "Investigate the effect of salt or sugar solution concentration on plant tissue mass", section: "4.1" },
      { code: "RP4", title: "Use qualitative reagents to test for carbohydrates, lipids and proteins", section: "4.2" },
      { code: "RP5", title: "Investigate the effect of pH on the rate of amylase activity", section: "4.2" },
      { code: "RP6", title: "Investigate the effect of light intensity on the rate of photosynthesis", section: "4.4" },
      { code: "RP7", title: "Investigate the effect of a factor on human reaction time", section: "4.5" },
      { code: "RP8", title: "Investigate the effect of light or gravity on the growth of seedlings", section: "4.5" },
      { code: "RP9", title: "Use sampling to investigate the distribution of a species in a habitat", section: "4.7" },
      { code: "RP10", title: "Investigate the effect of temperature on the rate of decay of milk", section: "4.7" }
    ]
  };

  const topicEntries = [];
  COURSE.sections.forEach(section => {
    section.topics.forEach(([code, name]) => topicEntries.push({
      code, name, title: name, section: section.code,
      sectionName: section.name, paper: section.paper, url: section.url, kind: "content"
    }));
  });
  COURSE.practicals.forEach(practical => {
    const section = COURSE.sections.find(item => item.code === practical.section);
    topicEntries.push({
      code: practical.code, name: practical.title, title: `${practical.code} — ${practical.title}`,
      section: practical.section, sectionName: section.name, paper: section.paper,
      url: COURSE.practicalUrl, kind: "required-practical"
    });
  });
  topicEntries.push({
    code: "4.8", name: "Key ideas and cross-topic connections",
    title: "4.8 Key ideas and cross-topic connections", section: "4.8",
    sectionName: "Key ideas", paper: "Both",
    url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/key-ideas",
    kind: "review"
  });

  const totalTopics = topicEntries.length;
  const byTitle = new Map(topicEntries.map(item => [item.title.toLowerCase(), item]));
  const $ = id => document.getElementById(id);
  const escapeText = value => String(value ?? "");
  let prefs = readPrefs();
  let enabled = Boolean(prefs.enabled);
  let currentBatch = buildTopicBatch(Number(prefs.cursor) || 0);
  const manualDrafts = new Map();

  function readPrefs() {
    try {
      const value = JSON.parse(window.localStorage?.getItem(PREF_KEY) || "null");
      return value && typeof value === "object" ? value : {};
    } catch { return {}; }
  }

  function writePrefs(value) {
    prefs = value && typeof value === "object" ? value : {};
    try { window.localStorage?.setItem(PREF_KEY, JSON.stringify(prefs)); }
    catch (error) { console.warn("GCSE ONTRACK: automatic planner preference could not be saved.", error); }
  }

  // The core planner deliberately limits manually typed topic focus to 700
  // characters. Load a safe-sized consecutive slice of the full course at a
  // time, then advance the saved course cursor only after sessions are saved.
  function buildTopicBatch(startIndex = 0) {
    const start = ((Math.max(0, Math.floor(Number(startIndex) || 0)) % totalTopics) + totalTopics) % totalTopics;
    const items = [];
    let value = "";
    // Do not wrap inside one batch. The final batch may be shorter; the next
    // successfully generated plan then starts a fresh course cycle at index 0.
    for (let offset = 0; offset < totalTopics - start; offset += 1) {
      const item = topicEntries[start + offset];
      const candidate = value ? `${value}; ${item.title}` : item.title;
      if (candidate.length > 680) break;
      items.push(item);
      value = candidate;
    }
    return { start, items, value };
  }

  function selectedSubjectNames() {
    return [...document.querySelectorAll('#subjectChoices input[type="checkbox"]:checked')]
      .map(input => input.value.trim()).filter(Boolean);
  }

  function findTopicField(name) {
    return [...document.querySelectorAll("[data-subject-topics]")]
      .find(field => field.dataset.subjectTopics === name) || null;
  }

  function findBoardField(name) {
    return [...document.querySelectorAll("[data-subject-board]")]
      .find(field => field.dataset.subjectBoard === name) || null;
  }

  function setFormMessage(message, isError = false) {
    const host = $("planFormMessage");
    if (!host) return;
    host.textContent = message;
    host.classList.toggle("is-error", Boolean(isError));
    host.classList.toggle("gco-auto-message", enabled);
  }

  function ensurePanel() {
    const form = $("studyPlanForm");
    if (!form || $("gcoAutoCoursePanel")) return;
    const anchor = form.querySelector(".planner-section-heading");
    const panel = document.createElement("section");
    panel.id = "gcoAutoCoursePanel";
    panel.className = "gco-auto-course-panel";
    panel.setAttribute("aria-labelledby", "gcoAutoCourseHeading");

    const copy = document.createElement("div");
    copy.className = "gco-auto-course-copy";
    const kicker = document.createElement("span");
    kicker.className = "gco-kicker";
    kicker.textContent = "LESS MANUAL SETUP";
    const heading = document.createElement("h2");
    heading.id = "gcoAutoCourseHeading";
    heading.textContent = "Automatic course planning";
    const paragraph = document.createElement("p");
    paragraph.textContent = "Choose your subject and exam board. ONTRACK can supply the course topics for you, so you do not have to type them in.";
    const pilot = document.createElement("p");
    pilot.className = "gco-auto-course-pilot";
    pilot.textContent = `Current pilot: AQA GCSE Biology (8461) · ${COURSE.sections.length} specification sections · ${COURSE.practicals.length} required practicals.`;
    copy.append(kicker, heading, paragraph, pilot);

    const controls = document.createElement("div");
    controls.className = "gco-auto-course-controls";
    const manualButton = document.createElement("button");
    manualButton.type = "button";
    manualButton.id = "gcoManualModeButton";
    manualButton.className = "btn secondary small";
    manualButton.textContent = "Enter my own topics";
    manualButton.setAttribute("aria-pressed", "false");
    const autoButton = document.createElement("button");
    autoButton.type = "button";
    autoButton.id = "gcoAutomaticModeButton";
    autoButton.className = "btn small";
    autoButton.textContent = "Use automatic course plan";
    autoButton.setAttribute("aria-pressed", "true");
    controls.append(manualButton, autoButton);

    const status = document.createElement("p");
    status.id = "gcoAutoCourseStatus";
    status.className = "gco-auto-course-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    panel.append(copy, controls, status);
    if (anchor) anchor.parentNode.insertBefore(panel, anchor);
    else form.prepend(panel);

    manualButton.addEventListener("click", () => setEnabled(false));
    autoButton.addEventListener("click", () => setEnabled(true));
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    writePrefs({ ...prefs, enabled, courseId: enabled ? COURSE.id : "", updatedAt: new Date().toISOString() });
    updateModeUI();
    if (enabled) refreshAutomaticFields();
    else restoreManualFields();
  }

  function updateModeUI() {
    const panel = $("gcoAutoCoursePanel");
    const manual = $("gcoManualModeButton");
    const automatic = $("gcoAutomaticModeButton");
    if (panel) panel.classList.toggle("is-enabled", enabled);
    if (manual) {
      manual.setAttribute("aria-pressed", String(!enabled));
      manual.classList.toggle("is-selected", !enabled);
    }
    if (automatic) {
      automatic.setAttribute("aria-pressed", String(enabled));
      automatic.classList.toggle("is-selected", enabled);
    }
    if (!enabled) {
      const status = $("gcoAutoCourseStatus");
      if (status) status.textContent = "Manual topic entry is selected. Your existing planning workflow remains unchanged.";
    }
  }

  function rememberManualDraft(field) {
    if (!field || field.readOnly) return;
    manualDrafts.set(field.dataset.subjectTopics, field.value);
  }

  function restoreManualFields() {
    document.querySelectorAll("[data-subject-topics]").forEach(field => {
      const name = field.dataset.subjectTopics;
      const label = field.closest("label");
      if (label) label.hidden = false;
      field.readOnly = false;
      if (manualDrafts.has(name)) field.value = manualDrafts.get(name);
      const note = field.parentElement?.querySelector(".gco-auto-topic-note");
      note?.remove();
      const card = field.closest(".subject-setting-card");
      card?.querySelector(".gco-auto-topic-summary")?.remove();
    });
    setFormMessage("");
    const status = $("gcoAutoCourseStatus");
    if (status) status.textContent = "Manual topic entry is selected. Your existing planning workflow remains unchanged.";
  }

  function applyAutomaticTopicDisplay() {
    const field = findTopicField(COURSE.subject);
    if (!field) return;
    rememberManualDraft(field);
    currentBatch = buildTopicBatch(Number(prefs.cursor) || 0);
    field.value = currentBatch.value;
    field.readOnly = true;
    const label = field.closest("label");
    if (label) label.hidden = true;
    const card = field.closest(".subject-setting-card");
    if (!card) return;
    let summary = card.querySelector(".gco-auto-topic-summary");
    if (!summary) {
      summary = document.createElement("div");
      summary.className = "gco-auto-topic-summary";
      const title = document.createElement("strong");
      title.textContent = `${COURSE.qualification} (${COURSE.specificationCode})`;
      const detail = document.createElement("span");
      detail.textContent = `${totalTopics} course checkpoints are sequenced. The next ${currentBatch.items.length} are loaded automatically; no topic typing required.`;
      const link = document.createElement("a");
      link.href = COURSE.specificationUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "View official AQA specification ↗";
      summary.append(title, detail, link);
    }
    const heading = card.querySelector("strong");
    if (heading && summary.parentNode !== card) heading.insertAdjacentElement("afterend", summary);
  }

  function updateAutomaticStatus() {
    const status = $("gcoAutoCourseStatus");
    if (!status || !enabled) return;
    const selected = selectedSubjectNames();
    if (!selected.length) {
      status.textContent = "To use this pilot, select Biology below, then choose AQA as its exam board.";
      return;
    }
    if (selected.length !== 1 || selected[0] !== COURSE.subject) {
      status.textContent = "This automatic pilot currently supports one course: Biology with AQA GCSE Biology (8461). For other or multiple subjects, switch to manual topics until their course packs are added.";
      return;
    }
    const board = findBoardField(COURSE.subject);
    if (!board || board.value !== COURSE.examBoard) {
      status.textContent = "Select AQA as the exam board in the Biology settings. This pilot is specifically mapped to GCSE Biology (8461), not AQA Combined Science (8464).";
      return;
    }
    currentBatch = buildTopicBatch(Number(prefs.cursor) || 0);
    status.textContent = `Ready: AQA GCSE Biology (8461). The course contains ${totalTopics} sequenced checkpoints, including all ${COURSE.practicals.length} required practicals. The next ${currentBatch.items.length} are loaded into this plan.`;
  }

  function refreshAutomaticFields() {
    if (!enabled) return;
    const selected = selectedSubjectNames();
    if (selected.length === 1 && selected[0] === COURSE.subject) applyAutomaticTopicDisplay();
    updateAutomaticStatus();
  }

  function validateAndPrime(event) {
    if (!enabled) return;
    const selected = selectedSubjectNames();
    if (selected.length !== 1 || selected[0] !== COURSE.subject) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const msg = "Automatic planning pilot: select Biology only. Other subjects and multi-subject automatic plans will be added after their course data has been verified. You can use manual topics in the meantime.";
      setFormMessage(msg, true);
      updateAutomaticStatus();
      return;
    }
    const board = findBoardField(COURSE.subject);
    if (!board || board.value !== COURSE.examBoard) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const msg = "Automatic planning pilot: choose AQA for Biology. This course pack is for AQA GCSE Biology (8461), not Combined Science.";
      setFormMessage(msg, true);
      updateAutomaticStatus();
      board?.focus();
      return;
    }
    const field = findTopicField(COURSE.subject);
    if (!field) {
      event.preventDefault();
      event.stopImmediatePropagation();
      setFormMessage("The Biology topic field is not ready yet. Re-select Biology and try again.", true);
      return;
    }
    currentBatch = buildTopicBatch(Number(prefs.cursor) || 0);
    field.value = currentBatch.value;
    field.readOnly = true;
    const previousPlanCreatedAt = (() => {
      try { return JSON.parse(window.localStorage.getItem("gcoStudyPlanner_v1") || "null")?.planCreatedAt || ""; }
      catch { return ""; }
    })();
    const batchAtSubmit = currentBatch;
    window.setTimeout(() => {
      try {
        const model = JSON.parse(window.localStorage.getItem("gcoStudyPlanner_v1") || "null");
        const saved = model?.subjects?.find(item => item.name === COURSE.subject && item.examBoard === COURSE.examBoard);
        if (!model?.planCreatedAt || model.planCreatedAt === previousPlanCreatedAt || !saved) return;
        const batchTitles = new Set(batchAtSubmit.items.map(item => item.title));
        const usedTitles = new Set((model.sessions || [])
          .filter(item => item.source === "generated" && item.subject === COURSE.subject && batchTitles.has(item.topic))
          .map(item => item.topic));
        let usedCount = 0;
        for (const item of batchAtSubmit.items) {
          if (!usedTitles.has(item.title)) break;
          usedCount += 1;
        }
        if (!usedCount || saved.topics?.length !== batchAtSubmit.items.length) return;
        const nextCursor = (batchAtSubmit.start + usedCount) % totalTopics;
        writePrefs({ enabled: true, courseId: COURSE.id, cursor: nextCursor, planCreatedAt: model.planCreatedAt, updatedAt: new Date().toISOString() });
        const status = $("gcoAutoCourseStatus");
        if (status) status.textContent = `Plan saved. ${usedCount} course checkpoint${usedCount === 1 ? "" : "s"} scheduled. The next automatic plan will continue from the next checkpoint.`;
      } catch (error) {
        console.warn("GCSE ONTRACK: could not confirm the generated course plan.", error);
      }
    }, 0);
  }

  function sourceForSession(session, model) {
    if (!session || session.subject !== COURSE.subject || session.examBoard !== COURSE.examBoard) return null;
    const entry = byTitle.get(String(session.topic || "").toLowerCase());
    if (!entry) return null;
    return entry;
  }

  function addSpecificationReference(card, session, model) {
    if (card.querySelector(".gco-auto-course-reference")) return;
    const entry = sourceForSession(session, model);
    if (!entry) return;
    const taskBySection = {
      "4.1": "Create a labelled diagram or comparison, then explain how each structure or process supports cell function.",
      "4.2": "Explain how structure supports function. Use a labelled diagram, process sequence or applied example.",
      "4.3": "Compare the cause, spread and response for the disease or defence mechanism in this checkpoint.",
      "4.4": "Use the relevant equation or model, explain the energy transfer, and interpret one graph or limiting factor.",
      "4.5": "Trace the control pathway or hormonal response, then explain how it restores the required conditions.",
      "4.6": "Use a genetic diagram, evidence table or comparison to justify the inheritance or evolution explanation.",
      "4.7": "Interpret an ecosystem diagram or dataset, then explain how a change in one factor affects the system.",
      "4.8": "Connect two areas of the course and answer one mixed-topic retrieval question."
    };
    const task = document.createElement("p");
    task.className = "gco-auto-course-task";
    const taskLabel = document.createElement("strong");
    taskLabel.textContent = entry.kind === "required-practical" ? "Practical evidence: " : "Suggested study output: ";
    const taskText = document.createElement("span");
    taskText.textContent = entry.kind === "required-practical"
      ? "State the aim, variables, measurements, how results are presented and one limitation. Follow your teacher's instructions for any practical work."
      : (taskBySection[entry.section] || "Retrieve the key idea, apply it to an example and check your answer.");
    task.append(taskLabel, taskText);

    const row = document.createElement("p");
    row.className = "gco-auto-course-reference";
    const link = document.createElement("a");
    link.href = entry.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = entry.kind === "required-practical"
      ? `Official AQA required practical (${entry.code}) ↗`
      : `Official AQA ${entry.section} specification: ${entry.sectionName} ↗`;
    row.appendChild(link);
    const heading = card.querySelector("h3");
    if (heading) {
      heading.insertAdjacentElement("afterend", task);
      task.insertAdjacentElement("afterend", row);
    } else {
      card.append(task, row);
    }
  }

  function enhanceTimetable() {
    const host = $("weeklySchedule");
    if (!host) return;
    const storedPrefs = readPrefs();
    if (storedPrefs.courseId !== COURSE.id || !storedPrefs.enabled) return;
    let model;
    try { model = JSON.parse(window.localStorage.getItem("gcoStudyPlanner_v1") || "null"); }
    catch { return; }
    if (!model || !Array.isArray(model.sessions)) return;
    if (!storedPrefs.planCreatedAt || storedPrefs.planCreatedAt !== model.planCreatedAt) return;
    host.querySelectorAll(".timetable-session-card").forEach(card => {
      const id = card.dataset.sessionId;
      const session = model.sessions.find(item => String(item.id) === String(id));
      if (session) addSpecificationReference(card, session, model);
    });
  }

  function installPlanner() {
    const form = $("studyPlanForm");
    if (!form) return;
    ensurePanel();
    updateModeUI();
    if (enabled) refreshAutomaticFields();
    form.addEventListener("submit", validateAndPrime, true);
    const choices = $("subjectChoices");
    choices?.addEventListener("change", () => window.setTimeout(refreshAutomaticFields, 0));
    const settings = $("subjectSettings");
    settings?.addEventListener("change", refreshAutomaticFields);
    if (settings && typeof MutationObserver !== "undefined") {
      const observer = new MutationObserver(() => {
        if (enabled) window.setTimeout(refreshAutomaticFields, 0);
      });
      observer.observe(settings, { childList: true, subtree: true });
    }
    updateAutomaticStatus();
  }

  function installTimetable() {
    const host = $("weeklySchedule");
    if (!host) return;
    enhanceTimetable();
    if (typeof MutationObserver !== "undefined") {
      const observer = new MutationObserver(() => enhanceTimetable());
      observer.observe(host, { childList: true, subtree: true });
    }
  }

  // Small public test surface; normal users do not see or interact with it.
  if (window.__GCO_AUTO_COURSE_TEST_MODE__ === true) {
    window.GCOAutoCoursePlannerTest = Object.freeze({
      course: COURSE,
      topicEntries: topicEntries.map(item => ({ ...item })),
      totalTopics,
      buildTopicBatch,
      findTopic: title => byTitle.get(String(title || "").toLowerCase()) || null
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    installPlanner();
    installTimetable();
  }, { once: true });
  if (document.readyState !== "loading") {
    installPlanner();
    installTimetable();
  }
})();
