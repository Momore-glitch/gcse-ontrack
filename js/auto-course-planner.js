/* GCSE ONTRACK — verified automatic curriculum planner
 * Pilot: AQA GCSE Biology (8461)
 *
 * The existing Phase 3 scheduler remains responsible for time allocation,
 * availability validation, overlap detection and saving sessions. This module
 * supplies qualification-aware curriculum checkpoints and validates the
 * automatic course selection BEFORE the scheduler's document-capture handler.
 */
(() => {
  "use strict";

  const MODEL_KEY = "gcoStudyPlanner_v1";
  const PREF_PROPERTY = "autoCoursePlanner";
  const LEGACY_PREF_KEY = "gcoAutoCoursePlanner_v1";
  const COURSE = {
    id: "aqa-gcse-biology-8461",
    subject: "Biology",
    examBoard: "AQA",
    qualification: "GCSE Biology",
    specificationCode: "8461",
    specificationUrl: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification",
    subjectContentUrl: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content",
    keyIdeasUrl: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/key-ideas",
    practicalUrl: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/practical-assessment",
    sections: [
      {
        code: "4.1", name: "Cell biology", paper: 1,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/cell-biology",
        topics: [
          ["4.1.1.1", "Eukaryotes and prokaryotes"],
          ["4.1.1.2", "Animal and plant cells"],
          ["4.1.1.3", "Cell specialisation"],
          ["4.1.1.4", "Cell differentiation"],
          ["4.1.1.5", "Microscopy"],
          ["4.1.1.6", "Culturing microorganisms", { biologyOnly: true, includesHigherTierDetail: true }],
          ["4.1.2.1", "Chromosomes"],
          ["4.1.2.2", "Mitosis and the cell cycle"],
          ["4.1.2.3", "Stem cells"],
          ["4.1.3.1", "Diffusion"],
          ["4.1.3.2", "Osmosis"],
          ["4.1.3.3", "Active transport"]
        ]
      },
      {
        code: "4.2", name: "Organisation", paper: 1,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/organisation",
        topics: [
          ["4.2.1", "Principles of organisation"],
          ["4.2.2.1", "The human digestive system"],
          ["4.2.2.2", "The heart and blood vessels"],
          ["4.2.2.3", "Blood"],
          ["4.2.2.4", "Coronary heart disease: a non-communicable disease"],
          ["4.2.2.5", "Health issues"],
          ["4.2.2.6", "The effect of lifestyle on some non-communicable diseases"],
          ["4.2.2.7", "Cancer"],
          ["4.2.3.1", "Plant tissues"],
          ["4.2.3.2", "Plant organ system"]
        ]
      },
      {
        code: "4.3", name: "Infection and response", paper: 1,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/infection-and-response",
        topics: [
          ["4.3.1.1", "Communicable (infectious) diseases"],
          ["4.3.1.2", "Viral diseases"],
          ["4.3.1.3", "Bacterial diseases"],
          ["4.3.1.4", "Fungal diseases"],
          ["4.3.1.5", "Protist diseases"],
          ["4.3.1.6", "Human defence systems"],
          ["4.3.1.7", "Vaccination"],
          ["4.3.1.8", "Antibiotics and painkillers"],
          ["4.3.1.9", "Discovery and development of drugs"],
          ["4.3.2.1", "Producing monoclonal antibodies", { biologyOnly: true, higherTierOnly: true }],
          ["4.3.2.2", "Uses of monoclonal antibodies", { biologyOnly: true, higherTierOnly: true }],
          ["4.3.3.1", "Detection and identification of plant diseases", { biologyOnly: true, includesHigherTierDetail: true }],
          ["4.3.3.2", "Plant defence responses", { biologyOnly: true }]
        ]
      },
      {
        code: "4.4", name: "Bioenergetics", paper: 1,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/bioenergetics",
        topics: [
          ["4.4.1.1", "Photosynthetic reaction"],
          ["4.4.1.2", "Rate of photosynthesis", { includesHigherTierDetail: true }],
          ["4.4.1.3", "Uses of glucose from photosynthesis"],
          ["4.4.2.1", "Aerobic and anaerobic respiration"],
          ["4.4.2.2", "Response to exercise", { includesHigherTierDetail: true }],
          ["4.4.2.3", "Metabolism"]
        ]
      },
      {
        code: "4.5", name: "Homeostasis and response", paper: 2,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/homeostasis-and-response",
        topics: [
          ["4.5.1", "Homeostasis"],
          ["4.5.2.1", "The nervous system: structure and function"],
          ["4.5.2.2", "The brain", { biologyOnly: true, includesHigherTierDetail: true }],
          ["4.5.2.3", "The eye", { biologyOnly: true }],
          ["4.5.2.4", "Control of body temperature", { biologyOnly: true, includesHigherTierDetail: true }],
          ["4.5.3.1", "Human endocrine system"],
          ["4.5.3.2", "Control of blood glucose concentration", { includesHigherTierDetail: true }],
          ["4.5.3.3", "Maintaining water and nitrogen balance in the body", { biologyOnly: true, includesHigherTierDetail: true }],
          ["4.5.3.4", "Hormones in human reproduction", { includesHigherTierDetail: true }],
          ["4.5.3.5", "Contraception"],
          ["4.5.3.6", "The use of hormones to treat infertility", { higherTierOnly: true }],
          ["4.5.3.7", "Feedback systems", { higherTierOnly: true }],
          ["4.5.4.1", "Control and coordination", { biologyOnly: true, includesHigherTierDetail: true }],
          ["4.5.4.2", "Use of plant hormones", { biologyOnly: true, higherTierOnly: true }]
        ]
      },
      {
        code: "4.6", name: "Inheritance, variation and evolution", paper: 2,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/inheritance-variation-and-evolution",
        topics: [
          ["4.6.1.1", "Sexual and asexual reproduction"],
          ["4.6.1.2", "Meiosis"],
          ["4.6.1.3", "Advantages and disadvantages of sexual and asexual reproduction", { biologyOnly: true }],
          ["4.6.1.4", "DNA and the genome"],
          ["4.6.1.5", "DNA structure", { biologyOnly: true, includesHigherTierDetail: true }],
          ["4.6.1.6", "Genetic inheritance", { includesHigherTierDetail: true }],
          ["4.6.1.7", "Inherited disorders"],
          ["4.6.1.8", "Sex determination"],
          ["4.6.2.1", "Variation"],
          ["4.6.2.2", "Evolution"],
          ["4.6.2.3", "Selective breeding"],
          ["4.6.2.4", "Genetic engineering", { includesHigherTierDetail: true }],
          ["4.6.2.5", "Cloning", { biologyOnly: true }],
          ["4.6.3.1", "Theory of evolution", { biologyOnly: true }],
          ["4.6.3.2", "Speciation", { biologyOnly: true }],
          ["4.6.3.3", "The understanding of genetics", { biologyOnly: true }],
          ["4.6.3.4", "Evidence for evolution"],
          ["4.6.3.5", "Fossils"],
          ["4.6.3.6", "Extinction"],
          ["4.6.3.7", "Resistant bacteria"],
          ["4.6.4", "Classification of living organisms"]
        ]
      },
      {
        code: "4.7", name: "Ecology", paper: 2,
        url: "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content/ecology",
        topics: [
          ["4.7.1.1", "Communities"],
          ["4.7.1.2", "Abiotic factors"],
          ["4.7.1.3", "Biotic factors"],
          ["4.7.1.4", "Adaptations"],
          ["4.7.2.1", "Levels of organisation"],
          ["4.7.2.2", "How materials are cycled"],
          ["4.7.2.3", "Decomposition", { biologyOnly: true }],
          ["4.7.2.4", "Impact of environmental change", { biologyOnly: true, higherTierOnly: true }],
          ["4.7.3.1", "Biodiversity"],
          ["4.7.3.2", "Waste management"],
          ["4.7.3.3", "Land use"],
          ["4.7.3.4", "Deforestation"],
          ["4.7.3.5", "Global warming"],
          ["4.7.3.6", "Maintaining biodiversity"],
          ["4.7.4.1", "Trophic levels", { biologyOnly: true }],
          ["4.7.4.2", "Pyramids of biomass", { biologyOnly: true }],
          ["4.7.4.3", "Transfer of biomass", { biologyOnly: true }],
          ["4.7.5.1", "Factors affecting food security", { biologyOnly: true }],
          ["4.7.5.2", "Farming techniques", { biologyOnly: true }],
          ["4.7.5.3", "Sustainable fisheries", { biologyOnly: true }],
          ["4.7.5.4", "Role of biotechnology", { biologyOnly: true }]
        ]
      }
    ],
    practicals: [
      { code: "RP1", title: "Use a light microscope to observe, draw and label plant and animal cells", section: "4.1", after: "4.1.1.2" },
      { code: "RP2", title: "Test antiseptic or antibiotic effects on bacterial growth using agar plates and inhibition zones", section: "4.1", after: "4.1.1.6" },
      { code: "RP3", title: "Investigate the effect of salt or sugar solution concentration on the mass of plant tissue", section: "4.1", after: "4.1.3.2" },
      { code: "RP4", title: "Use qualitative reagents to test for carbohydrates, lipids and proteins", section: "4.2", after: "4.2.2.1" },
      { code: "RP5", title: "Investigate the effect of pH on the rate of reaction of amylase enzyme", section: "4.2", after: "4.2.2.1" },
      { code: "RP6", title: "Investigate the effect of light intensity on the rate of photosynthesis", section: "4.4", after: "4.4.1.2" },
      { code: "RP7", title: "Plan and carry out an investigation into the effect of a factor on human reaction time", section: "4.5", after: "4.5.2.1" },
      { code: "RP8", title: "Investigate the effect of light or gravity on the growth of newly germinated seedlings", section: "4.5", after: "4.5.4.1" },
      { code: "RP9", title: "Measure the population size of a common species in a habitat using sampling techniques", section: "4.7", after: "4.7.2.1" },
      { code: "RP10", title: "Investigate the effect of temperature on the rate of decay of fresh milk by measuring pH change", section: "4.7", after: "4.7.2.3" }
    ],
    keyIdeas: [
      "Key ideas review — cells, mitosis and meiosis",
      "Key ideas review — variation and inheritance",
      "Key ideas review — photosynthesis and respiration",
      "Key ideas review — metabolism",
      "Key ideas review — recycling materials through ecosystems"
    ]
  };

  const sectionByCode = new Map(COURSE.sections.map(section => [section.code, section]));
  const practicalsAfter = new Map();
  COURSE.practicals.forEach(practical => {
    const list = practicalsAfter.get(practical.after) || [];
    list.push(practical);
    practicalsAfter.set(practical.after, list);
  });

  const topicEntries = [];
  COURSE.sections.forEach(section => {
    section.topics.forEach(([code, name, flags = {}]) => {
      topicEntries.push({
        code, name, title: name, section: section.code,
        sectionName: section.name, paper: section.paper,
        url: section.url, kind: "content", ...flags
      });
      (practicalsAfter.get(code) || []).forEach(practical => {
        topicEntries.push({
          code: practical.code, name: practical.title,
          title: `${practical.code} — ${practical.title}`,
          section: practical.section,
          sectionName: sectionByCode.get(practical.section).name,
          paper: sectionByCode.get(practical.section).paper,
          url: COURSE.practicalUrl, kind: "required-practical",
          practicalCode: practical.code,
          after: practical.after
        });
      });
    });
  });
  COURSE.keyIdeas.forEach(title => topicEntries.push({
    code: "4.8", name: title.replace(/^Key ideas review — /, ""), title,
    section: "4.8", sectionName: "Key ideas", paper: "Both",
    url: COURSE.keyIdeasUrl, kind: "review"
  }));

  const byTitle = new Map(topicEntries.map(item => [item.title.toLowerCase(), item]));
  const $ = id => document.getElementById(id);
  let prefs = readPrefs();
  let enabled = Boolean(prefs.enabled);
  let currentBatch = { start: 0, items: [], value: "" };
  const manualDrafts = new Map();

  function readModel() {
    try {
      const model = JSON.parse(window.localStorage?.getItem(MODEL_KEY) || "null");
      return model && typeof model === "object" && !Array.isArray(model) ? model : {};
    } catch { return {}; }
  }

  function readPrefs() {
    const model = readModel();
    if (model[PREF_PROPERTY] && typeof model[PREF_PROPERTY] === "object") return model[PREF_PROPERTY];
    // Migrate the previous pilot's standalone preference key into the
    // protected shared planner record. Keep the old key untouched as fallback.
    try {
      const legacy = JSON.parse(window.localStorage?.getItem(LEGACY_PREF_KEY) || "null");
      return legacy && typeof legacy === "object" ? legacy : {};
    } catch { return {}; }
  }

  function writePrefs(value) {
    prefs = value && typeof value === "object" ? value : {};
    try {
      const model = readModel();
      model[PREF_PROPERTY] = prefs;
      window.localStorage?.setItem(MODEL_KEY, JSON.stringify(model));
    } catch (error) {
      console.warn("GCSE ONTRACK: automatic-planner settings could not be saved with the study plan.", error);
    }
  }

  function selectedTier() {
    const control = $("gcoBiologyTier");
    // When the visible selector exists, its current value is authoritative.
    // In particular, an explicitly cleared selection must not silently fall
    // back to an older saved tier and pass validation.
    const value = control ? control.value : (prefs.tier || "");
    return value === "Foundation" || value === "Higher" ? value : "";
  }

  function cursorForTier(tier) {
    const stored = prefs.cursors && typeof prefs.cursors === "object" ? prefs.cursors[tier] : null;
    if (Number.isInteger(Number(stored)) && Number(stored) >= 0) return Number(stored);
    if (!prefs.cursors && prefs.tier === tier && Number.isInteger(Number(prefs.cursor))) return Number(prefs.cursor);
    return 0;
  }

  function eligibleTopicEntries(tier) {
    const safeTier = tier === "Foundation" ? "Foundation" : "Higher";
    return topicEntries.filter(item => !item.higherTierOnly || safeTier === "Higher");
  }

  // The legacy scheduler accepts a semicolon-separated topic list of no more
  // than 700 characters. Load a consecutive, tier-aware slice at a time.
  function buildTopicBatch(startIndex = 0, tier = "Higher") {
    const eligible = eligibleTopicEntries(tier);
    if (!eligible.length) return { start: 0, items: [], value: "" };
    const start = ((Math.max(0, Math.floor(Number(startIndex) || 0) % eligible.length)) + eligible.length) % eligible.length;
    const items = [];
    let value = "";
    for (let offset = 0; offset < eligible.length - start; offset += 1) {
      const item = eligible[start + offset];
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

  function validateCourseSelection(subjects, board, tier) {
    if (!Array.isArray(subjects) || subjects.length !== 1 || subjects[0] !== COURSE.subject) {
      return "This automatic pilot currently supports one course only: AQA GCSE Biology (8461). Select Biology only, or switch to manual topics for other subjects and combinations.";
    }
    if (board !== COURSE.examBoard) {
      return "Choose AQA as the Biology exam board. This course pack is specifically for AQA GCSE Biology (8461), not AQA Combined Science (8464).";
    }
    if (tier !== "Foundation" && tier !== "Higher") {
      return "Choose Foundation or Higher tier so ONTRACK includes the correct specification content.";
    }
    return "";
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
    paragraph.textContent = "Choose a supported subject, exam board and tier. ONTRACK supplies the course checkpoints, so you do not have to type topics yourself.";
    const pilot = document.createElement("p");
    pilot.className = "gco-auto-course-pilot";
    pilot.textContent = `Current pilot: AQA GCSE Biology (8461) · ${COURSE.sections.length} main subject areas · ${COURSE.practicals.length} required practicals.`;
    copy.append(kicker, heading, paragraph, pilot);

    const tierWrap = document.createElement("div");
    tierWrap.className = "gco-auto-tier-control";
    const tierLabel = document.createElement("label");
    tierLabel.htmlFor = "gcoBiologyTier";
    tierLabel.textContent = "Biology exam tier";
    const tierSelect = document.createElement("select");
    tierSelect.id = "gcoBiologyTier";
    tierSelect.innerHTML = '<option value="">Choose exam tier</option><option value="Foundation">Foundation</option><option value="Higher">Higher</option>';
    tierSelect.value = prefs.tier === "Foundation" || prefs.tier === "Higher" ? prefs.tier : "";
    tierLabel.appendChild(tierSelect);
    tierWrap.appendChild(tierLabel);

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
    autoButton.setAttribute("aria-pressed", "false");
    controls.append(manualButton, autoButton);

    const status = document.createElement("p");
    status.id = "gcoAutoCourseStatus";
    status.className = "gco-auto-course-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    panel.append(copy, tierWrap, controls, status);
    if (anchor) anchor.parentNode.insertBefore(panel, anchor);
    else form.prepend(panel);

    manualButton.addEventListener("click", () => setEnabled(false));
    autoButton.addEventListener("click", () => setEnabled(true));
    tierSelect.addEventListener("change", () => {
      writePrefs({ ...prefs, tier: tierSelect.value, updatedAt: new Date().toISOString() });
      refreshAutomaticFields();
    });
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

  function clearAutomaticTopicDisplay() {
    document.querySelectorAll("[data-subject-topics]").forEach(field => {
      const name = field.dataset.subjectTopics;
      const label = field.closest("label");
      if (label) label.hidden = false;
      if (field.readOnly && manualDrafts.has(name)) field.value = manualDrafts.get(name);
      field.readOnly = false;
      const card = field.closest(".subject-setting-card");
      card?.querySelector(".gco-auto-topic-summary")?.remove();
    });
  }

  function restoreManualFields() {
    clearAutomaticTopicDisplay();
    setFormMessage("");
    const status = $("gcoAutoCourseStatus");
    if (status) status.textContent = "Manual topic entry is selected. Your existing planning workflow remains unchanged.";
  }

  function applyAutomaticTopicDisplay(tier) {
    const field = findTopicField(COURSE.subject);
    if (!field) return;
    rememberManualDraft(field);
    currentBatch = buildTopicBatch(cursorForTier(tier), tier);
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
      title.textContent = `${COURSE.qualification} (${COURSE.specificationCode}) · ${tier} tier`;
      const detail = document.createElement("span");
      detail.textContent = `${eligibleTopicEntries(tier).length} course checkpoints are mapped. The next ${currentBatch.items.length} are loaded automatically, including required practicals and cross-topic review.`;
      const link = document.createElement("a");
      link.href = COURSE.specificationUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "View official AQA specification ↗";
      summary.append(title, detail, link);
    } else {
      const title = summary.querySelector("strong");
      const detail = summary.querySelector("span");
      if (title) title.textContent = `${COURSE.qualification} (${COURSE.specificationCode}) · ${tier} tier`;
      if (detail) detail.textContent = `${eligibleTopicEntries(tier).length} course checkpoints are mapped. The next ${currentBatch.items.length} are loaded automatically, including required practicals and cross-topic review.`;
    }
    const heading = card.querySelector("strong");
    if (heading && summary.parentNode !== card) heading.insertAdjacentElement("afterend", summary);
  }

  function updateAutomaticStatus() {
    const status = $("gcoAutoCourseStatus");
    if (!status || !enabled) return;
    const selected = selectedSubjectNames();
    const board = findBoardField(COURSE.subject)?.value || "";
    const tier = selectedTier();
    const error = validateCourseSelection(selected, board, tier);
    if (!selected.length) {
      status.textContent = "To use this pilot, select Biology below, choose AQA, then select the Foundation or Higher tier.";
      return;
    }
    if (selected.length !== 1 || selected[0] !== COURSE.subject) {
      status.textContent = "This automatic pilot currently supports AQA GCSE Biology (8461) only. For other subjects or multiple-subject plans, switch to manual topic entry while their verified course packs are developed.";
      return;
    }
    if (board !== COURSE.examBoard) {
      status.textContent = "Select AQA for Biology. This pilot is specifically mapped to AQA GCSE Biology (8461), not AQA Combined Science (8464).";
      return;
    }
    if (!tier) {
      status.textContent = "Choose Foundation or Higher tier. ONTRACK uses this to include the correct higher-tier-only course checkpoints.";
      return;
    }
    currentBatch = buildTopicBatch(cursorForTier(tier), tier);
    status.textContent = error || `Ready: AQA GCSE Biology (8461), ${tier} tier. ${eligibleTopicEntries(tier).length} mapped checkpoints are available, including all ${COURSE.practicals.length} required practicals. The next ${currentBatch.items.length} fit into this plan. Only official Higher-tier-only headings are excluded from Foundation plans.`;
  }

  function refreshAutomaticFields() {
    if (!enabled) return;
    const selected = selectedSubjectNames();
    const board = findBoardField(COURSE.subject)?.value || "";
    const tier = selectedTier();
    const supportedBase = selected.length === 1 && selected[0] === COURSE.subject && board === COURSE.examBoard;
    if (supportedBase && tier) {
      const field = findTopicField(COURSE.subject);
      const desiredBatch = buildTopicBatch(cursorForTier(tier), tier);
      const summary = field?.closest(".subject-setting-card")?.querySelector(".gco-auto-topic-summary");
      // The subject-settings MutationObserver also sees our summary node. Do
      // not remove/recreate it when the course/tier/batch has not changed.
      if (field?.readOnly && field.value === desiredBatch.value && summary) {
        updateAutomaticStatus();
        return;
      }
      clearAutomaticTopicDisplay();
      applyAutomaticTopicDisplay(tier);
    } else {
      const field = findTopicField(COURSE.subject);
      const summary = field?.closest(".subject-setting-card")?.querySelector(".gco-auto-topic-summary");
      if (field?.readOnly || summary) clearAutomaticTopicDisplay();
    }
    updateAutomaticStatus();
  }

  function validateAndPrime(event, form) {
    if (!enabled) return;
    const selected = selectedSubjectNames();
    const board = findBoardField(COURSE.subject)?.value || "";
    const tier = selectedTier();
    const error = validateCourseSelection(selected, board, tier);
    if (error) {
      event.preventDefault();
      event.stopImmediatePropagation();
      setFormMessage(error, true);
      updateAutomaticStatus();
      if (selected.length === 1 && selected[0] === COURSE.subject && board !== COURSE.examBoard) findBoardField(COURSE.subject)?.focus();
      else if (!tier) $("gcoBiologyTier")?.focus();
      return;
    }

    const field = findTopicField(COURSE.subject);
    if (!field) {
      event.preventDefault();
      event.stopImmediatePropagation();
      setFormMessage("The Biology topic field is not ready yet. Re-select Biology and try again. No plan has been changed.", true);
      return;
    }

    currentBatch = buildTopicBatch(cursorForTier(tier), tier);
    if (!currentBatch.items.length || !currentBatch.value) {
      event.preventDefault();
      event.stopImmediatePropagation();
      setFormMessage("The selected course tier has no available topic checkpoints. Refresh the page and try again.", true);
      return;
    }
    field.value = currentBatch.value;
    field.readOnly = true;

    const previousPlanCreatedAt = (() => {
      try { return readModel().planCreatedAt || ""; }
      catch { return ""; }
    })();
    const batchAtSubmit = currentBatch;
    const tierAtSubmit = tier;
    window.setTimeout(() => {
      try {
        const model = readModel();
        const saved = model.subjects?.find(item => item.name === COURSE.subject && item.examBoard === COURSE.examBoard);
        if (!model.planCreatedAt || model.planCreatedAt === previousPlanCreatedAt || !saved) return;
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
        const cursors = { ...(prefs.cursors || {}) };
        cursors[tierAtSubmit] = (batchAtSubmit.start + usedCount) % eligibleTopicEntries(tierAtSubmit).length;
        writePrefs({
          ...prefs,
          enabled: true,
          courseId: COURSE.id,
          tier: tierAtSubmit,
          cursors,
          lastGeneratedAt: model.planCreatedAt,
          updatedAt: new Date().toISOString()
        });
        const status = $("gcoAutoCourseStatus");
        if (status) status.textContent = `Plan saved. ${usedCount} consecutive course checkpoints were scheduled. The next automatic plan will continue from the next checkpoint.`;
      } catch (error) {
        console.warn("GCSE ONTRACK: could not confirm the generated course plan.", error);
      }
    }, 0);
  }

  function sourceForSession(session) {
    if (!session || session.subject !== COURSE.subject || session.examBoard !== COURSE.examBoard) return null;
    return byTitle.get(String(session.topic || "").toLowerCase()) || null;
  }

  function taskForEntry(entry) {
    if (entry.kind === "required-practical") {
      return "Practical review: state the aim, independent/dependent/control variables, measurements, how results are recorded or graphed, and one limitation or improvement. Actual laboratory work must follow your teacher's instructions and supervision.";
    }
    if (entry.kind === "review") {
      return "Cross-topic retrieval: explain the key idea from memory, connect it to at least one other course area, then answer a mixed-topic question and correct any gap.";
    }
    const byCode = {
      "4.1.1.5": "Compare light and electron microscopy, calculate magnification or image size, and interpret a labelled micrograph.",
      "4.1.3.1": "Explain particle movement and exchange-surface adaptations; use a diagram and apply surface-area-to-volume reasoning where required.",
      "4.1.3.2": "Draw and explain water movement across a partially permeable membrane, then interpret percentage change in plant-tissue mass.",
      "4.2.2.1": "Map the digestive pathway, explain enzyme-substrate action and connect digestion products to absorption and use.",
      "4.2.2.2": "Trace the double circulatory system and explain how heart, lung and blood-vessel structures support their functions.",
      "4.3.2.1": "Sequence the production of a hybridoma and explain why the resulting antibodies are specific. This checkpoint is Higher tier only.",
      "4.3.2.2": "Compare diagnostic, research and treatment uses of monoclonal antibodies, including limitations and ethical considerations. Higher tier only.",
      "4.3.3.1": "Create a plant-health identification table covering visible symptoms, possible causes and suitable identification methods. Check the Higher-tier detail for your tier.",
      "4.4.1.1": "Write the photosynthesis word equation from memory and explain why the reaction requires an energy input.",
      "4.4.1.2": "Explain how light intensity, carbon dioxide, temperature and chlorophyll affect the rate; interpret a limiting-factor graph.",
      "4.4.2.1": "Compare aerobic and anaerobic respiration by oxygen requirement, products and energy transfer; practise the required equations.",
      "4.5.2.1": "Trace a stimulus through receptor, coordination centre and effector; explain how the response is produced.",
      "4.5.3.2": "Explain insulin control of blood glucose and compare Type 1 and Type 2 diabetes. Check the additional Higher-tier content where applicable.",
      "4.5.3.4": "Build a clear sequence for the menstrual cycle hormones and identify the role of each hormone; include the Higher-tier interactions if applicable.",
      "4.6.1.6": "Define allele, genotype and phenotype, then complete and interpret a genetic cross. Include probability where required by your tier.",
      "4.6.2.2": "Explain natural selection as a linked sequence: variation, selection pressure, differential survival and inheritance across generations.",
      "4.6.2.4": "Explain the purpose, benefits and risks of genetic engineering. Include the process steps if you are studying Higher tier.",
      "4.7.2.1": "Interpret a food chain or ecosystem-sampling dataset and explain producer, consumer, predator and prey relationships.",
      "4.7.2.2": "Draw and annotate the carbon or water cycle, explaining how materials move between biotic and abiotic components.",
      "4.7.3.1": "Explain why biodiversity supports ecosystem stability and evaluate evidence about human impacts.",
      "4.7.4.2": "Construct a pyramid of biomass from supplied data and check that the scale and labels are accurate.",
      "4.7.4.3": "Calculate biomass-transfer efficiency and explain where biomass is lost between trophic levels.",
      "4.7.5.1": "Explain the biological and human factors that threaten reliable food supplies, using examples and data where available.",
      "4.7.5.2": "Compare intensive farming methods and explain how controlling movement, temperature and feed can improve food-production efficiency.",
      "4.7.5.3": "Explain why fish stocks need sustainable management and evaluate how net size and fishing quotas protect breeding populations.",
      "4.7.5.4": "Explain how microorganisms and biotechnology can contribute to food production, including mycoprotein, insulin and genetically modified crops."
    };
    if (byCode[entry.code]) return byCode[entry.code];
    const sectionTasks = {
      "4.1": "Retrieve the key cell structures or processes, produce a labelled diagram or comparison, then apply the idea to a short question.",
      "4.2": "Explain how a structure supports a function, trace the relevant body or plant process, then apply it to a data or exam-style question.",
      "4.3": "Identify the pathogen, defence or disease-control idea, compare the relevant mechanisms, and support the explanation with precise examples.",
      "4.4": "Retrieve the relevant equation or model, explain the energy transfer, and interpret a graph or practical result.",
      "4.5": "Identify the stimulus or condition, trace the control pathway or hormone response, and explain how the response restores or changes conditions.",
      "4.6": "Use a genetic diagram, evidence sequence or comparison to explain inheritance, variation or evolution; check terminology carefully.",
      "4.7": "Interpret an ecosystem diagram or dataset, explain the relationship between organisms and environmental factors, and evaluate an impact where relevant."
    };
    return sectionTasks[entry.section] || "Retrieve the main idea from memory, apply it to a new example, then answer and check one focused question.";
  }

  function addSpecificationReference(card, session) {
    if (card.querySelector(".gco-auto-course-reference")) return;
    const entry = sourceForSession(session);
    if (!entry) return;

    const task = document.createElement("p");
    task.className = "gco-auto-course-task";
    const taskLabel = document.createElement("strong");
    taskLabel.textContent = entry.kind === "required-practical" ? "Practical review: " : entry.kind === "review" ? "Cross-topic review: " : "Study output: ";
    const taskText = document.createElement("span");
    taskText.textContent = taskForEntry(entry);
    task.append(taskLabel, taskText);

    const row = document.createElement("p");
    row.className = "gco-auto-course-reference";
    const link = document.createElement("a");
    link.href = entry.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = entry.kind === "required-practical"
      ? `Official AQA required practical ${entry.code} ↗`
      : entry.kind === "review"
        ? `Official AQA specification · Key ideas 4.8 ↗`
        : `Official AQA specification · ${entry.code} ${entry.sectionName} ↗`;
    row.appendChild(link);
    if (entry.higherTierOnly) row.appendChild(document.createTextNode(" · Higher tier only"));
    if (entry.includesHigherTierDetail) row.appendChild(document.createTextNode(" · Includes additional Higher-tier detail"));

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
    const model = readModel();
    if (!Array.isArray(model.sessions)) return;
    if (!storedPrefs.lastGeneratedAt || storedPrefs.lastGeneratedAt !== model.planCreatedAt) return;
    host.querySelectorAll(".timetable-session-card").forEach(card => {
      const id = card.dataset.sessionId;
      const session = model.sessions.find(item => String(item.id) === String(id));
      if (session) addSpecificationReference(card, session);
    });
  }

  function installPlanner() {
    const form = $("studyPlanForm");
    if (!form || form.dataset.gcoAutoCourseBound === "true") return;
    ensurePanel();
    updateModeUI();
    if (enabled) refreshAutomaticFields();

    // IMPORTANT: window capture fires before Phase 3's document-capture submit
    // handler. That handler calls stopImmediatePropagation, so a form-level or
    // later document listener cannot reliably validate automatic selections.
    window.addEventListener("submit", event => {
      if (event.target !== form) return;
      validateAndPrime(event, form);
    }, true);
    form.dataset.gcoAutoCourseBound = "true";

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
    if (typeof MutationObserver !== "undefined" && host.dataset.gcoAutoCourseObserver !== "true") {
      const observer = new MutationObserver(() => enhanceTimetable());
      observer.observe(host, { childList: true, subtree: true });
      host.dataset.gcoAutoCourseObserver = "true";
    }
  }

  if (window.__GCO_AUTO_COURSE_TEST_MODE__ === true) {
    window.GCOAutoCoursePlannerTest = Object.freeze({
      course: COURSE,
      topicEntries: topicEntries.map(item => ({ ...item })),
      totalTopics: topicEntries.length,
      eligibleTopicEntries,
      buildTopicBatch,
      validateCourseSelection,
      selectedTier,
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
