/* GCSE ONTRACK — multi-subject automatic course planner
 * Replaces the previous Biology-only pilot.
 * The existing Phase 3 scheduler remains the single source of truth for
 * availability, time allocation, conflict checks and persistence.
 * Curriculum labels are syllabus-section checkpoints, not claims of complete
 * specification-subpoint coverage. See README for course mapping boundaries.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) {
    root.GCOCoursePlanner = api;
    if (root.document) api.install(root);
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const MODEL_KEY = "gcoStudyPlanner_v1";
  const PREF_PROPERTY = "autoCoursePlanner";
  const MAX_TOPIC_FIELD = 680;
  const HISTORY_OPTIONS = Object.freeze({
    period: [
      ["AA", "America, 1840–1895: Expansion and consolidation"],
      ["AB", "Germany, 1890–1945: Democracy and dictatorship"],
      ["AC", "Russia, 1894–1945: Tsardom and communism"],
      ["AD", "America, 1920–1973: Opportunity and inequality"]
    ],
    widerWorld: [
      ["BA", "Conflict and tension: The First World War, 1894–1918"],
      ["BB", "Conflict and tension: The inter-war years, 1918–1939"],
      ["BC", "Conflict and tension between East and West, 1945–1972"],
      ["BD", "Conflict and tension in Asia, 1950–1975"],
      ["BE", "Conflict and tension in the Gulf and Afghanistan, 1990–2009"]
    ],
    thematic: [
      ["AA", "Britain: Health and the people, c1000 to the present day"],
      ["AB", "Britain: Power and the people, c1170 to the present day"],
      ["AC", "Britain: Migration, empires and the people, c790 to the present day"]
    ],
    britishDepth: [
      ["BA", "Norman England, c1066–c1100"],
      ["BB", "Medieval England: the reign of Edward I, 1272–1307"],
      ["BC", "Elizabethan England, c1568–1603"],
      ["BD", "Restoration England, 1660–1685"]
    ]
  });
  const HISTORY_SUPPORTED_ROUTE = Object.freeze({ period: "AB", widerWorld: "BB", thematic: "AA", britishDepth: "BC" });
  const HISTORY_MODULES = Object.freeze([
    "Germany, 1890–1945: Democracy and dictatorship",
    "Conflict and tension: the inter-war years, 1918–1939",
    "Britain: Health and the people, c1000 to the present day",
    "Elizabethan England, c1568–1603"
  ]);
  const COMBINED_SCIENCE_TOPICS = Object.freeze({
    "8464": [
      "Biology — Cell biology: cell structure, transport and cell division",
      "Biology — Organisation: digestion, enzymes, the heart and plant systems",
      "Biology — Infection and response: pathogens, disease and defence",
      "Biology — Bioenergetics: photosynthesis, respiration and limiting factors",
      "Biology — Homeostasis and response: nervous and hormonal control",
      "Biology — Inheritance, variation and evolution",
      "Biology — Ecology: ecosystems, cycles and biodiversity",
      "Chemistry — Atomic structure and the periodic table",
      "Chemistry — Bonding, structure and properties of matter",
      "Chemistry — Quantitative chemistry: formulae, equations and moles",
      "Chemistry — Chemical changes: reactivity, acids and electrolysis",
      "Chemistry — Energy changes",
      "Chemistry — Rate and extent of chemical change",
      "Chemistry — Organic chemistry",
      "Chemistry — Chemical analysis",
      "Chemistry — Chemistry of the atmosphere",
      "Chemistry — Using resources",
      "Physics — Energy: stores, transfers, efficiency and resources",
      "Physics — Electricity: circuits, current, potential difference and resistance",
      "Physics — Particle model of matter",
      "Physics — Atomic structure and radiation",
      "Physics — Forces and motion",
      "Physics — Waves",
      "Physics — Magnetism and electromagnetism"
    ],
    "8465": [
      "4.1 Building blocks — atoms, cells and behaviour on a small scale",
      "4.2 Transport over larger distances — systems in animals and plants",
      "4.3 Interactions with the environment — organisms, health and environmental factors",
      "4.4 Explaining change — organisms, species and systems changing over time",
      "4.5 Building blocks for understanding — organising patterns, properties and analysis",
      "4.6 Interactions over small and large distances — forces and interactions in matter",
      "4.7 Movement and interactions — motion, direction and chemical changes",
      "4.8 Guiding Spaceship Earth towards a sustainable future — resources and sustainability",
      "4.9 Key ideas — connect evidence and concepts across the Synergy course"
    ]
  });

  const C = (subject, board, qualification, code, url, topics, options = {}) => ({
    subject, board, qualification, code, url, topics,
    tierRequired: Boolean(options.tierRequired),
    tierLabel: options.tierLabel || "Exam tier",
    setup: options.setup || null,
    note: options.note || "",
    granularity: options.granularity || "syllabus-section"
  });

  // Each course map is deliberately tied to the qualification code and
  // awarding organisation. A board name alone is not treated as a full course ID.
  const COURSES = Object.freeze({
    "Combined Science": C("Combined Science", "AQA", "GCSE Combined Science: Trilogy or Synergy", "8464 / 8465",
      "https://www.aqa.org.uk/subjects/science/gcse/science-8464/specification/specification-at-a-glance",
      [], { setup: "combinedScience", tierRequired: true, tierLabel: "Combined Science exam tier", note: "Select the exact AQA qualification (Trilogy 8464 or Synergy 8465) and your Foundation/Higher tier before using automatic topic checkpoints." }),

    "Biology": C("Biology", "AQA", "GCSE Biology", "8461",
      "https://www.aqa.org.uk/subjects/biology/gcse/biology-8461/specification/subject-content",
      [
        "Cell biology — cell structure, specialisation and transport",
        "Cell biology — cell division, chromosomes and stem cells",
        "Organisation — digestion, enzymes and the human digestive system",
        "Organisation — heart, blood vessels, blood and cardiovascular disease",
        "Organisation — plant tissues and organ systems",
        "Infection and response — pathogens, communicable disease and defence",
        "Infection and response — vaccination, antibiotics and drug development",
        "Infection and response — monoclonal antibodies and plant disease responses (Biology-only content)",
        "Bioenergetics — photosynthesis, rate and limiting factors",
        "Bioenergetics — aerobic and anaerobic respiration and metabolism",
        "Homeostasis and response — nervous system, brain and eye",
        "Homeostasis and response — hormones, blood glucose and feedback systems",
        "Homeostasis and response — reproduction, contraception and plant hormones",
        "Inheritance — sexual and asexual reproduction, meiosis and DNA",
        "Inheritance — genetic inheritance, variation and inherited disorders",
        "Evolution — natural selection, selective breeding and genetic engineering",
        "Evolution — cloning, speciation, fossils, extinction and classification",
        "Ecology — communities, abiotic and biotic factors and adaptations",
        "Ecology — ecosystems, material cycles and decomposition",
        "Ecology — biodiversity, human impacts and maintaining biodiversity",
        "Biology required practicals — microscopy, osmosis and antimicrobial substances",
        "Biology required practicals — food tests, amylase, photosynthesis, reaction time, plant growth and ecology sampling",
        "Biology key ideas — cells, inheritance, photosynthesis, respiration and recycling"
      ], { tierRequired: true, note: "Foundation/Higher-specific exclusions must be checked against the full AQA specification before fine-grained scheduling." }),

    "Chemistry": C("Chemistry", "AQA", "GCSE Chemistry", "8462",
      "https://www.aqa.org.uk/subjects/chemistry/gcse/chemistry-8462/specification/subject-content",
      [
        "Atomic structure and the periodic table — atoms, isotopes and electronic structure",
        "Atomic structure and the periodic table — periodic trends and group properties",
        "Bonding, structure and properties — ionic, covalent and metallic bonding",
        "Bonding, structure and properties — structure, properties and states of matter",
        "Quantitative chemistry — formulae, equations, relative masses and reacting masses",
        "Quantitative chemistry — moles, concentration and yield calculations",
        "Chemical changes — reactivity, acids, salts and electrolysis",
        "Energy changes — exothermic and endothermic reactions and reaction profiles",
        "Rate and extent of chemical change — rates, collision theory and equilibrium",
        "Organic chemistry — crude oil, hydrocarbons, alkanes, alkenes and polymers",
        "Chemical analysis — purity, formulations, chromatography and gas tests",
        "Chemistry of the atmosphere — composition, climate change and pollutants",
        "Using resources — life-cycle assessment, potable water and sustainable resources",
        "Chemistry required practicals — preparing salts, electrolysis and temperature changes",
        "Chemistry required practicals — rates, chromatography and identifying ions",
        "Chemistry key ideas — atomic structure, bonding, reactions, energy and resources"
      ], { tierRequired: true }),

    "Physics": C("Physics", "AQA", "GCSE Physics", "8463",
      "https://www.aqa.org.uk/subjects/physics/gcse/physics-8463/specification/subject-content",
      [
        "Energy — stores, transfers, conservation, efficiency and power",
        "Energy — energy resources and national electricity generation",
        "Electricity — current, potential difference, resistance and circuit rules",
        "Electricity — series and parallel circuits, mains electricity and power",
        "Particle model — density, states of matter, internal energy and changes of state",
        "Particle model — gas pressure, temperature and particle motion",
        "Atomic structure — atoms, isotopes, nuclear radiation and half-life",
        "Atomic structure — nuclear equations, contamination and uses of radiation",
        "Forces — scalar/vector quantities, motion, acceleration and Newton's laws",
        "Forces — momentum, stopping distances, terminal velocity and moments",
        "Waves — properties, reflection, refraction and wave calculations",
        "Waves — electromagnetic spectrum, sound and uses of waves",
        "Magnetism and electromagnetism — fields, motors, generators and transformers",
        "Space physics — the Solar System, stars, red-shift and the expanding Universe (Physics only)",
        "Physics required practicals — resistance, I–V characteristics, density and specific heat capacity",
        "Physics required practicals — force and extension, waves and radiation measurements",
        "Physics key ideas — energy, forces, fields, particles and wave models"
      ], { tierRequired: true }),

    "Maths": C("Maths", "Pearson Edexcel", "GCSE Mathematics (9–1)", "1MA1",
      "https://qualifications.pearson.com/en/qualifications/edexcel-gcses/mathematics-2015.html",
      [
        "Number — integers, decimals, fractions, factors, multiples and primes",
        "Number — powers, roots, standard form and laws of indices",
        "Number — rounding, bounds, estimation and accuracy",
        "Number — percentages, ratio links, money and compound measures",
        "Algebra — notation, substitution, simplifying and expanding expressions",
        "Algebra — factorising, solving equations and rearranging formulae",
        "Algebra — inequalities, sequences and nth-term rules",
        "Algebra — graphs, gradients, intercepts and simultaneous equations",
        "Algebra — quadratic expressions, equations and graphs",
        "Ratio, proportion and rates of change — ratio, sharing and best buys",
        "Ratio, proportion and rates of change — direct and inverse proportion",
        "Ratio, proportion and rates of change — rates, speed, density and pressure",
        "Geometry and measures — angles, polygons, constructions and loci",
        "Geometry and measures — perimeter, area, surface area and volume",
        "Geometry and measures — transformations, congruence and similarity",
        "Geometry and measures — Pythagoras, trigonometry and circle theorems",
        "Geometry and measures — vectors, bearings and plans/elevations",
        "Probability — sample spaces, combined events and tree diagrams",
        "Probability — mutually exclusive events, frequency and conditional probability",
        "Statistics — sampling, averages, spread and statistical diagrams",
        "Statistics — cumulative frequency, box plots, histograms and scatter graphs",
        "Mixed exam practice — multi-step problem solving and mathematical reasoning"
      ], { tierRequired: true, note: "These are curriculum strands and representative checkpoints. The planner must not label them as a complete Edexcel subtopic checklist." }),

    "English Language": C("English Language", "AQA", "GCSE English Language", "8700",
      "https://www.aqa.org.uk/subjects/english/gcse/english-8700/specification/subject-content",
      [
        "Paper 1 reading — retrieve explicit information and select precise evidence",
        "Paper 1 reading — make inferences and explain character, setting and viewpoint",
        "Paper 1 reading — analyse language choices and their effects",
        "Paper 1 reading — analyse structure and shifts in focus",
        "Paper 1 writing — plan and craft descriptive writing",
        "Paper 1 writing — plan and craft narrative writing",
        "Writing accuracy — sentence variety, vocabulary, punctuation and spelling",
        "Paper 2 reading — compare viewpoints across two linked texts",
        "Paper 2 reading — synthesise ideas and evaluate writers' perspectives",
        "Paper 2 writing — argue, persuade and present a clear viewpoint",
        "Non-fiction reading — tone, bias, purpose, audience and form",
        "Spoken Language — present clearly, respond to questions and use Standard English",
        "Timed exam practice — Paper 1 reading and writing",
        "Timed exam practice — Paper 2 reading and writing"
      ]),

    "English Literature": C("English Literature", "AQA", "GCSE English Literature", "8702",
      "https://www.aqa.org.uk/subjects/english/gcse/english-8702/specification/subject-content",
      [], { setup: "literatureTexts", note: "AQA requires a chosen Shakespeare text, 19th-century novel, modern text and poetry cluster. These must be confirmed before generating text-specific sessions." }),

    "History": C("History", "AQA", "GCSE History", "8145",
      "https://www.aqa.org.uk/subjects/history/gcse/history-8145/specification/subject-content",
      [
        "Germany 1890–1945 — Kaiser Wilhelm, industrialisation and growth of democracy",
        "Germany 1890–1945 — First World War, defeat, revolution and the Treaty of Versailles",
        "Germany 1890–1945 — Weimar problems, uprisings and recovery under Stresemann",
        "Germany 1890–1945 — Depression, Nazi support and collapse of democracy",
        "Germany 1890–1945 — establishment of dictatorship and consolidation of Nazi power",
        "Germany 1890–1945 — Nazi economic, social and racial policies; control and opposition",
        "Conflict and tension 1918–1939 — peacemaking, aims of leaders and Treaty of Versailles",
        "Conflict and tension 1918–1939 — League of Nations, successes, failures and diplomacy",
        "Conflict and tension 1918–1939 — Manchuria, Abyssinia and collapse of collective security",
        "Conflict and tension 1918–1939 — Hitler's foreign policy, appeasement and outbreak of war",
        "Britain: Health and the people — medieval medicine and public health",
        "Britain: Health and the people — Renaissance medicine, surgery and changing ideas",
        "Britain: Health and the people — medical revolution, germ theory and public health reform",
        "Britain: Health and the people — modern medicine, NHS and twentieth-century developments",
        "Elizabethan England — Elizabeth's court, government and Parliament",
        "Elizabethan England — religion, the religious settlement and Catholic threats",
        "Elizabethan England — society, poverty, exploration and the Elizabethan theatre",
        "Elizabethan England — conflict with Spain, the Armada and the historic environment",
        "History exam skills — source utility, provenance and inference",
        "History exam skills — interpretations, causation, consequence, change and significance",
        "History exam skills — structured explanation and supported judgement"
      ], { setup: "historyOptions", note: "AQA History requires one period study, one wider-world depth study, one thematic study and one British depth study. Select your school's four options below. Automatic checkpoints are currently mapped only for Germany 1890–1945, the inter-war years, Health and the people, and Elizabethan England; other routes remain available in manual topic mode." }),

    "Business": C("Business", "Pearson Edexcel", "GCSE Business", "1BS0",
      "https://qualifications.pearson.com/en/qualifications/edexcel-gcses/business-2017.html",
      [
        "Theme 1 — enterprise and entrepreneurship; risk, reward and business aims",
        "Theme 1 — spotting a business opportunity; customer needs and market research",
        "Theme 1 — market segmentation and the competitive environment",
        "Theme 1 — putting a business idea into practice; business plans and finance",
        "Theme 1 — making the business effective; ownership, location and marketing mix",
        "Theme 1 — understanding external influences; stakeholders, legislation and economy",
        "Theme 2 — business growth; methods, aims and changes in business size",
        "Theme 2 — making marketing decisions; product, price, promotion and place",
        "Theme 2 — making product and business operations decisions; quality and suppliers",
        "Theme 2 — making financial decisions; performance, statements and ratios",
        "Theme 2 — making human resource decisions; organisation, recruitment and training",
        "Business exam skills — calculations, data response and justified decisions"
      ]),

    "IT / Digital IT": C("IT / Digital IT", "Pearson BTEC", "BTEC Tech Award in Digital Information Technology (2022)", "603/7050/6",
      "https://qualifications.pearson.com/en/qualifications/btec-tech-awards/digital-information-technology-2022.html",
      [
        "Component 1 — user interface design principles and project planning techniques",
        "Component 1 — user needs, interface design, planning, development and review",
        "Component 2 — characteristics of data and information; data collection and quality",
        "Component 2 — data manipulation, analysis, presentation and dashboard creation",
        "Component 2 — interpreting data and drawing justified conclusions",
        "Component 3 — effective digital working practices and digital systems",
        "Component 3 — cyber security, threats, prevention and data protection",
        "Component 3 — legislation, ethical impacts and implications of digital systems",
        "BTEC assessment practice — apply knowledge to a vocational scenario and justify decisions"
      ], { setup: "btecDIT", note: "This pack is specifically Pearson BTEC Tech Award Digital Information Technology (2022), qualification 603/7050/6. Other BTEC IT qualifications need a separate course map." })
  });

  const LITERATURE_FIELDS = Object.freeze([
    ["shakespeare", "Shakespeare text", "Enter the play your class studies"],
    ["novel", "19th-century novel", "Enter the novel your class studies"],
    ["modern", "Modern text", "Enter the modern text your class studies"],
    ["poetry", "Poetry cluster", "Enter the name of your anthology cluster"]
  ]);

  function normalisePrefs(value) {
    const old = value && typeof value === "object" ? value : {};
    const tiers = { ...(old.tiers || {}) };
    if (!tiers.Biology && ["Foundation", "Higher"].includes(old.tier)) tiers.Biology = old.tier;
    return {
      version: 3,
      enabled: Boolean(old.enabled),
      tiers,
      combinedScienceVariant: ["8464", "8465"].includes(String(old.combinedScienceVariant || "")) ? String(old.combinedScienceVariant) : "",
      historyOptions: { ...(old.historyOptions || {}) },
      cursors: (() => {
        const source = old.cursors && typeof old.cursors === "object" ? old.cursors : {};
        const migrated = {};
        Object.entries(source).forEach(([key, value]) => {
          if (key === "Foundation" || key === "Higher") return;
          migrated[key] = value;
        });
        if (!migrated.Biology && (source.Foundation !== undefined || source.Higher !== undefined)) {
          migrated.Biology = {
            Foundation: Number(source.Foundation) || 0,
            Higher: Number(source.Higher) || 0
          };
        }
        return migrated;
      })(),
      literatureTexts: { ...(old.literatureTexts || {}) },
      itQualification: old.itQualification || "",
      updatedAt: old.updatedAt || ""
    };
  }

  function officialCourseUrl(subject, prefs = {}) {
    if (subject === "Combined Science" && prefs.combinedScienceVariant === "8465") {
      return "https://www.aqa.org.uk/subjects/science/gcse/science-8465/specification/specification-at-a-glance";
    }
    return COURSES[subject]?.url || "";
  }

  function buildTopicList(subject, prefs = {}) {
    const course = COURSES[subject];
    if (!course) return [];
    if (course.setup === "combinedScience") {
      return COMBINED_SCIENCE_TOPICS[prefs.combinedScienceVariant] || [];
    }
    if (course.setup === "historyOptions") {
      const selected = prefs.historyOptions || {};
      const complete = Object.keys(HISTORY_SUPPORTED_ROUTE).every(key => HISTORY_OPTIONS[key].some(([code]) => code === selected[key]));
      if (!complete) return [];
      const matchesMappedRoute = Object.entries(HISTORY_SUPPORTED_ROUTE).every(([key, code]) => selected[key] === code);
      return matchesMappedRoute ? course.topics : [];
    }
    if (course.setup === "literatureTexts") {
      const t = prefs.literatureTexts || {};
      if (!["shakespeare", "novel", "modern", "poetry"].every(key => String(t[key] || "").trim())) return [];
      const [sh, novel, modern, poetry] = [t.shakespeare, t.novel, t.modern, t.poetry].map(v => String(v).trim());
      return [
        `AQA Literature — ${sh}: plot, structure and dramatic methods`,
        `AQA Literature — ${sh}: characterisation, relationships and development`,
        `AQA Literature — ${sh}: themes, context and writer's intentions`,
        `AQA Literature — ${novel}: plot, narrative structure and setting`,
        `AQA Literature — ${novel}: characterisation, themes and context`,
        `AQA Literature — ${modern}: plot, structure and dramatic/prose methods`,
        `AQA Literature — ${modern}: characterisation, themes and writer's intentions`,
        `AQA Literature — ${poetry}: compare poems, methods and meanings`,
        "AQA Literature — unseen poetry: analyse language, form and structure",
        "AQA Literature — unseen poetry: compare interpretations using precise evidence",
        "AQA Literature — closed-book quotation retrieval and precise textual references",
        "AQA Literature — timed extract-based and whole-text essay practice"
      ];
    }
    // The legacy scheduler treats semicolons as list separators; prevent any
    // punctuation inside a label from silently creating extra topic records.
    return course.topics.map(topic => topic.replace(/;/g, ","));
  }

  function buildBatch(topics, startIndex = 0, maxChars = MAX_TOPIC_FIELD) {
    const list = Array.isArray(topics)
      ? topics.filter(v => typeof v === "string" && v.trim()).map(v => v.replace(/;/g, ","))
      : [];
    if (!list.length) return { start: 0, items: [], value: "" };
    const start = ((Math.floor(Number(startIndex) || 0) % list.length) + list.length) % list.length;
    const items = [];
    let value = "";
    for (let offset = 0; offset < list.length; offset += 1) {
      const item = list[(start + offset) % list.length];
      const candidate = value ? `${value}; ${item}` : item;
      if (candidate.length > maxChars) break;
      items.push(item);
      value = candidate;
    }
    return { start, items, value };
  }

  function validateCourseSelection(subjects, boardFor, prefs = {}) {
    if (!Array.isArray(subjects) || subjects.length === 0) return "Select at least one subject.";
    const seen = new Set();
    const selectedNames = new Set(subjects.map(subject => String(subject).toLowerCase()));
    if (selectedNames.has("combined science") && ["biology", "chemistry", "physics"].some(name => selectedNames.has(name))) {
      return "Choose either Combined Science or separate Biology, Chemistry and Physics for this automatic plan. Use the qualification your school entered you for.";
    }
    for (const subject of subjects) {
      if (seen.has(subject)) return `Remove the duplicate ${subject} selection.`;
      seen.add(subject);
      const course = COURSES[subject];
      if (!course) return `${subject} does not yet have a verified automatic course map. Use manual topics for this subject until its qualification is mapped.`;
      const board = typeof boardFor === "function" ? boardFor(subject) : boardFor?.[subject];
      if (board !== course.board) return `Choose ${course.board} for ${subject}. The automatic course map is ${course.qualification} (${course.code}).`;
      if (course.tierRequired && !["Foundation", "Higher"].includes(prefs.tiers?.[subject])) {
        return `Choose Foundation or Higher tier for ${subject}.`;
      }
      if (course.setup === "combinedScience" && !["8464", "8465"].includes(prefs.combinedScienceVariant)) {
        return "Choose whether your AQA Combined Science course is Trilogy (8464) or Synergy (8465).";
      }
      if (course.setup === "historyOptions") {
        const selected = prefs.historyOptions || {};
        const missing = Object.keys(HISTORY_SUPPORTED_ROUTE).filter(key => !HISTORY_OPTIONS[key].some(([code]) => code === selected[key]));
        if (missing.length) return "Choose one option in each of the four AQA History sections before generating the automatic plan.";
        const mapped = Object.entries(HISTORY_SUPPORTED_ROUTE).every(([key, code]) => selected[key] === code);
        if (!mapped) return "Your AQA History options are selected, but this automatic topic map currently covers Germany 1890–1945, the inter-war years, Health and the people, and Elizabethan England. Switch to manual topics for your selected route; no incorrect topics will be generated.";
      }
      if (course.setup === "literatureTexts") {
        const t = prefs.literatureTexts || {};
        const missing = ["shakespeare", "novel", "modern", "poetry"].filter(key => !String(t[key] || "").trim());
        if (missing.length) return "Complete the four AQA English Literature set-text selections before generating the automatic plan.";
      }
      if (course.setup === "btecDIT" && prefs.itQualification !== "603/7050/6") {
        return "Confirm that your IT course is Pearson BTEC Tech Award Digital Information Technology (2022), qualification 603/7050/6. If it is different, use manual topics until the correct course is mapped.";
      }
      const topics = buildTopicList(subject, prefs);
      if (!topics.length) return `The automatic curriculum map for ${subject} is not ready. No plan will be generated.`;
    }
    return "";
  }

  function getSelectedSubjects(doc) {
    return [...doc.querySelectorAll('#subjectChoices input[type="checkbox"]:checked')]
      .map(input => input.value.trim()).filter(Boolean);
  }

  function install(root) {
    const doc = root.document;
    if (!doc || !doc.getElementById("studyPlanForm") || doc.documentElement.dataset.gcoMultiCourseInstalled === "true") return;
    doc.documentElement.dataset.gcoMultiCourseInstalled = "true";

    let prefs = {};
    let enabled = false;
    const manualDrafts = new Map();
    const lastAutoValues = new Map();
    let pendingGeneration = null;
    let refreshQueued = false;

    function readModel() {
      try {
        const raw = root.localStorage.getItem(MODEL_KEY);
        const value = raw ? JSON.parse(raw) : {};
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
      } catch (_) { return {}; }
    }
    function loadPrefs() {
      const model = readModel();
      return normalisePrefs(model[PREF_PROPERTY]);
    }
    function savePrefs(next) {
      prefs = normalisePrefs(next);
      try {
        const model = readModel();
        model[PREF_PROPERTY] = prefs;
        root.localStorage.setItem(MODEL_KEY, JSON.stringify(model));
      } catch (error) {
        console.warn("GCSE ONTRACK: course-planner preferences could not be saved.", error);
      }
    }
    function topicField(subject) {
      return [...doc.querySelectorAll("[data-subject-topics]")].find(el => el.dataset.subjectTopics === subject) || null;
    }
    function boardField(subject) {
      return [...doc.querySelectorAll("[data-subject-board]")].find(el => el.dataset.subjectBoard === subject) || null;
    }
    function settingCard(subject) {
      const field = topicField(subject);
      return field?.closest(".subject-setting-card") || null;
    }
    function selectedTier(subject) { return prefs.tiers?.[subject] || ""; }
    function cursorFor(subject) {
      const value = prefs.cursors?.[subject];
      if (subject === "Biology" && value && typeof value === "object") {
        return Number(value[selectedTier(subject)]) || 0;
      }
      return Number(value) || 0;
    }

    function createPanel() {
      const form = doc.getElementById("studyPlanForm");
      if (!form || doc.getElementById("gcoAutoCoursePanel")) return;
      const anchor = form.querySelector(".planner-section-heading");
      const panel = doc.createElement("section");
      panel.id = "gcoAutoCoursePanel";
      panel.className = "gco-auto-course-panel gco-multi-course-panel";
      panel.setAttribute("aria-labelledby", "gcoAutoCourseHeading");
      const copy = doc.createElement("div");
      copy.className = "gco-auto-course-copy";
      const kicker = doc.createElement("span"); kicker.className = "gco-kicker"; kicker.textContent = "COURSE-AWARE PLANNING";
      const title = doc.createElement("h2"); title.id = "gcoAutoCourseHeading"; title.textContent = "Automatic course planning";
      const description = doc.createElement("p"); description.textContent = "Select your subjects and the correct qualifications. ONTRACK supplies curriculum checkpoints for every selected subject, then the existing scheduler places them into your available study time.";
      const scope = doc.createElement("p"); scope.className = "gco-auto-course-pilot"; scope.textContent = "Current mapped courses: AQA Combined Science (Trilogy or Synergy), separate AQA Biology/Chemistry/Physics, Edexcel Maths, AQA English Language/Literature and the listed AQA History route, Edexcel Business and Pearson BTEC Digital Information Technology.";
      copy.append(kicker, title, description, scope);
      const controls = doc.createElement("div"); controls.className = "gco-auto-course-controls";
      const manual = doc.createElement("button"); manual.type = "button"; manual.id = "gcoManualModeButton"; manual.className = "btn secondary small"; manual.textContent = "Enter my own topics";
      const automatic = doc.createElement("button"); automatic.type = "button"; automatic.id = "gcoAutomaticModeButton"; automatic.className = "btn small"; automatic.textContent = "Use automatic course plan";
      controls.append(manual, automatic);
      const status = doc.createElement("div"); status.id = "gcoAutoCourseStatus"; status.className = "gco-auto-course-status"; status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
      panel.append(copy, controls, status);
      if (anchor?.parentNode) anchor.parentNode.insertBefore(panel, anchor); else form.prepend(panel);
      manual.addEventListener("click", () => setMode(false));
      automatic.addEventListener("click", () => setMode(true));
    }

    function addCourseSpecificControls(subject) {
      const course = COURSES[subject];
      const card = settingCard(subject);
      if (!course || !card || card.querySelector(".gco-course-specific-controls")) return;
      const box = doc.createElement("div"); box.className = "gco-course-specific-controls";
      const heading = doc.createElement("strong"); heading.textContent = `${course.qualification} · ${course.code}`;
      box.appendChild(heading);
      if (course.setup === "combinedScience") {
        const label = doc.createElement("label"); label.textContent = "AQA Combined Science qualification";
        const select = doc.createElement("select");
        select.dataset.gcoCombinedScienceVariant = "true";
        select.innerHTML = '<option value="">Choose qualification</option><option value="8464">Combined Science: Trilogy · 8464</option><option value="8465">Combined Science: Synergy · 8465</option>';
        select.value = prefs.combinedScienceVariant || "";
        select.addEventListener("change", () => {
          savePrefs({ ...prefs, combinedScienceVariant: select.value, updatedAt: new Date().toISOString() });
          scheduleRefresh();
        });
        label.appendChild(select); box.appendChild(label);
      }
      if (course.setup === "historyOptions") {
        const fields = [
          ["period", "Paper 1 · Period study"],
          ["widerWorld", "Paper 1 · Wider-world depth study"],
          ["thematic", "Paper 2 · Thematic study"],
          ["britishDepth", "Paper 2 · British depth study"]
        ];
        fields.forEach(([key, labelText]) => {
          const label = doc.createElement("label"); label.textContent = labelText;
          const select = doc.createElement("select");
          select.dataset.gcoHistoryOption = key;
          const blank = doc.createElement("option"); blank.value = ""; blank.textContent = "Choose your school's option"; select.appendChild(blank);
          HISTORY_OPTIONS[key].forEach(([code, name]) => {
            const option = doc.createElement("option"); option.value = code; option.textContent = `${code} · ${name}`; select.appendChild(option);
          });
          select.value = prefs.historyOptions?.[key] || "";
          select.addEventListener("change", () => {
            savePrefs({ ...prefs, historyOptions: { ...prefs.historyOptions, [key]: select.value }, updatedAt: new Date().toISOString() });
            scheduleRefresh();
          });
          label.appendChild(select); box.appendChild(label);
        });
      }
      if (course.tierRequired) {
        const label = doc.createElement("label"); label.textContent = course.tierLabel;
        const select = doc.createElement("select"); select.dataset.gcoTierSubject = subject;
        select.innerHTML = '<option value="">Choose tier</option><option value="Foundation">Foundation</option><option value="Higher">Higher</option>';
        select.value = selectedTier(subject);
        select.addEventListener("change", () => {
          savePrefs({ ...prefs, tiers: { ...prefs.tiers, [subject]: select.value }, updatedAt: new Date().toISOString() });
          scheduleRefresh();
        });
        label.appendChild(select); box.appendChild(label);
      }
      if (course.setup === "literatureTexts") {
        LITERATURE_FIELDS.forEach(([key, labelText, placeholder]) => {
          const label = doc.createElement("label"); label.textContent = labelText;
          const input = doc.createElement("input"); input.type = "text"; input.maxLength = 90;
          input.placeholder = placeholder; input.dataset.gcoLiteratureKey = key;
          input.value = prefs.literatureTexts?.[key] || "";
          input.addEventListener("change", () => {
            const literatureTexts = { ...prefs.literatureTexts, [key]: input.value.trim() };
            savePrefs({ ...prefs, literatureTexts, updatedAt: new Date().toISOString() }); scheduleRefresh();
          });
          label.appendChild(input); box.appendChild(label);
        });
      }
      if (course.setup === "btecDIT") {
        const label = doc.createElement("label"); label.textContent = "Confirm your BTEC qualification";
        const select = doc.createElement("select"); select.dataset.gcoItQualification = "true";
        select.innerHTML = '<option value="">Choose qualification</option><option value="603/7050/6">Digital Information Technology (2022) · 603/7050/6</option><option value="other">Another BTEC IT qualification</option>';
        select.value = prefs.itQualification || "";
        select.addEventListener("change", () => { savePrefs({ ...prefs, itQualification: select.value, updatedAt: new Date().toISOString() }); scheduleRefresh(); });
        label.appendChild(select); box.appendChild(label);
      }
      if (course.note) { const note = doc.createElement("p"); note.className = "gco-course-note"; note.textContent = course.note; box.appendChild(note); }
      const topicLabel = [...card.querySelectorAll("label")].find(label => label.querySelector("[data-subject-topics]"));
      if (topicLabel) card.insertBefore(box, topicLabel); else card.appendChild(box);
    }

    function addAllCourseControls() {
      getSelectedSubjects(doc).forEach(addCourseSpecificControls);
    }

    function rememberManualDraft(field) {
      if (!field) return;
      const name = field.dataset.subjectTopics;
      if (field.readOnly && lastAutoValues.get(name) === field.value) return;
      if (!manualDrafts.has(name) || lastAutoValues.get(name) !== field.value) manualDrafts.set(name, field.value);
    }

    function clearAutoDisplay(subject) {
      const field = topicField(subject);
      if (!field) return;
      const label = field.closest("label");
      if (label) label.hidden = false;
      const last = lastAutoValues.get(subject);
      if (field.readOnly && field.value === last) field.value = manualDrafts.get(subject) ?? "";
      else if (last && field.value === last) field.value = manualDrafts.get(subject) ?? "";
      field.readOnly = false;
      settingCard(subject)?.querySelector(".gco-auto-topic-summary")?.remove();
      lastAutoValues.delete(subject);
    }

    function batchFor(subject) {
      const course = COURSES[subject];
      if (!course) return null;
      const topics = buildTopicList(subject, prefs);
      return buildBatch(topics, cursorFor(subject));
    }

    function applyAutoDisplay(subject, batch) {
      const field = topicField(subject); const card = settingCard(subject);
      if (!field || !card || !batch?.items.length) return;
      rememberManualDraft(field);
      field.value = batch.value; field.readOnly = true;
      const label = field.closest("label"); if (label) label.hidden = true;
      let summary = card.querySelector(".gco-auto-topic-summary");
      if (!summary) { summary = doc.createElement("div"); summary.className = "gco-auto-topic-summary"; }
      summary.replaceChildren();
      const title = doc.createElement("strong"); const course = COURSES[subject];
      const displayedCode = course.setup === "combinedScience" ? (prefs.combinedScienceVariant || "8464 / 8465") : course.code;
      title.textContent = `${course.qualification} (${displayedCode})`;
      const detail = doc.createElement("span"); detail.textContent = `${buildTopicList(subject, prefs).length} mapped syllabus checkpoints · ${batch.items.length} loaded into this plan.`;
      const link = doc.createElement("a"); link.href = officialCourseUrl(subject, prefs); link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "View official specification ↗";
      summary.append(title, detail, link);
      const controls = card.querySelector(".gco-course-specific-controls");
      if (controls) controls.insertAdjacentElement("afterend", summary); else card.insertBefore(summary, field.closest("label"));
      lastAutoValues.set(subject, batch.value);
    }

    function boardFor(subject) { return boardField(subject)?.value || ""; }

    function checkSelected() {
      const subjects = getSelectedSubjects(doc);
      const error = validateCourseSelection(subjects, boardFor, prefs);
      return { subjects, error };
    }

    function updateStatus() {
      const host = doc.getElementById("gcoAutoCourseStatus");
      if (!host) return;
      const { subjects, error } = checkSelected();
      host.classList.toggle("is-error", Boolean(error));
      host.classList.toggle("is-ready", !error && subjects.length > 0);
      if (!enabled) { host.textContent = "Manual topic entry is selected. Your current planning workflow is unchanged."; return; }
      if (!subjects.length) { host.textContent = "Select the subjects you study below. Course requirements will appear beside each selected subject."; return; }
      if (error) { host.textContent = error; return; }
      const total = subjects.reduce((sum, subject) => sum + buildTopicList(subject, prefs).length, 0);
      host.textContent = `Ready: ${subjects.length} subjects · ${total} curriculum checkpoints. The existing scheduler will distribute them across your available study windows.`;
    }

    function refresh() {
      if (!enabled) { updateStatus(); return; }
      addAllCourseControls();
      const subjects = getSelectedSubjects(doc);
      const error = validateCourseSelection(subjects, boardFor, prefs);
      subjects.forEach(subject => {
        const course = COURSES[subject];
        if (!course) return;
        const field = topicField(subject);
        if (!field) return;
        const canMapThisSubject = boardFor(subject) === course.board &&
          (!course.tierRequired || ["Foundation", "Higher"].includes(selectedTier(subject))) &&
          (course.setup !== "literatureTexts" || buildTopicList(subject, prefs).length > 0) &&
          (course.setup !== "btecDIT" || prefs.itQualification === "603/7050/6") &&
          (course.setup !== "combinedScience" || ["8464", "8465"].includes(prefs.combinedScienceVariant)) &&
          (course.setup !== "historyOptions" || buildTopicList(subject, prefs).length > 0);
        if (canMapThisSubject) {
          const batch = batchFor(subject);
          if (!(field.readOnly && lastAutoValues.get(subject) === field.value && batch?.value === field.value)) applyAutoDisplay(subject, batch);
        } else if (field.readOnly || lastAutoValues.has(subject)) clearAutoDisplay(subject);
      });
      updateStatus();
    }

    function scheduleRefresh() {
      if (refreshQueued) return;
      refreshQueued = true;
      root.setTimeout(() => { refreshQueued = false; refresh(); }, 0);
    }

    function setMode(value) {
      enabled = Boolean(value);
      savePrefs({ ...prefs, enabled, updatedAt: new Date().toISOString() });
      const panel = doc.getElementById("gcoAutoCoursePanel");
      const manual = doc.getElementById("gcoManualModeButton");
      const automatic = doc.getElementById("gcoAutomaticModeButton");
      panel?.classList.toggle("is-enabled", enabled);
      manual?.setAttribute("aria-pressed", String(!enabled)); automatic?.setAttribute("aria-pressed", String(enabled));
      manual?.classList.toggle("is-selected", !enabled); automatic?.classList.toggle("is-selected", enabled);
      if (enabled) refresh();
      else {
        getSelectedSubjects(doc).forEach(clearAutoDisplay);
        const message = doc.getElementById("planFormMessage"); if (message) { message.textContent = ""; message.classList.remove("is-error", "gco-auto-message"); }
        updateStatus();
      }
    }

    function readGeneratedModel() {
      try { return JSON.parse(root.localStorage.getItem(MODEL_KEY) || "null"); } catch (_) { return null; }
    }

    function primeSubmit(event) {
      if (!enabled) return;
      const { subjects, error } = checkSelected();
      if (error) {
        event.preventDefault(); event.stopImmediatePropagation();
        const msg = doc.getElementById("planFormMessage");
        if (msg) { msg.textContent = error; msg.classList.add("is-error", "gco-auto-message"); }
        updateStatus();
        return;
      }
      const batches = {};
      for (const subject of subjects) {
        const field = topicField(subject); const batch = batchFor(subject);
        if (!field || !batch?.value) {
          event.preventDefault(); event.stopImmediatePropagation();
          const msg = doc.getElementById("planFormMessage");
          if (msg) { msg.textContent = `The automatic topic list for ${subject} is not ready. No plan has been changed.`; msg.classList.add("is-error"); }
          return;
        }
        field.value = batch.value; field.readOnly = true; batches[subject] = batch;
      }
      const before = readGeneratedModel()?.planCreatedAt || "";
      pendingGeneration = { batches, before, subjects: subjects.slice() };
      root.setTimeout(() => {
        const after = readGeneratedModel();
        if (!after || !after.planCreatedAt || after.planCreatedAt === before || !Array.isArray(after.subjects)) return;
        const nextCursors = { ...prefs.cursors };
        pendingGeneration.subjects.forEach(subject => {
          const batch = pendingGeneration.batches[subject];
          const scheduledTopics = new Set((after.sessions || [])
            .filter(session => session.source === "generated" && session.subject === subject && session.kind !== "break")
            .map(session => session.topic));
          const consumed = batch.items.filter(topic => scheduledTopics.has(topic)).length;
          if (consumed > 0) {
            const next = (batch.start + consumed) % buildTopicList(subject, prefs).length;
            if (subject === "Biology") {
              const oldBio = nextCursors.Biology && typeof nextCursors.Biology === "object" ? nextCursors.Biology : {};
              nextCursors.Biology = { ...oldBio, [selectedTier(subject)]: next };
            } else {
              nextCursors[subject] = next;
            }
          }
        });
        savePrefs({ ...prefs, cursors: nextCursors, updatedAt: new Date().toISOString() });
        pendingGeneration = null;
      }, 0);
    }

    function installTimetableReferences() {
      const host = doc.getElementById("weeklySchedule");
      if (!host || host.dataset.gcoMultiCourseReferences === "true") return;
      const enhance = () => {
        let model;
        try { model = JSON.parse(root.localStorage.getItem(MODEL_KEY) || "null"); } catch (_) { return; }
        if (!model || !Array.isArray(model.sessions)) return;
        host.querySelectorAll(".timetable-session-card[data-session-id]").forEach(card => {
          if (card.querySelector(".gco-multi-course-reference")) return;
          const session = model.sessions.find(item => String(item.id) === String(card.dataset.sessionId));
          const course = session && COURSES[session.subject]; if (!session || !course) return;
          const line = doc.createElement("p"); line.className = "gco-auto-course-reference gco-multi-course-reference";
          const link = doc.createElement("a"); link.href = officialCourseUrl(session.subject, prefs); link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = `Official ${course.code} specification ↗`;
          line.appendChild(link); card.appendChild(line);
        });
      };
      const observer = new MutationObserver(enhance); observer.observe(host, { childList: true, subtree: true });
      host.dataset.gcoMultiCourseReferences = "true"; enhance();
    }

    prefs = loadPrefs(); enabled = Boolean(prefs.enabled);
    createPanel();
    const form = doc.getElementById("studyPlanForm");
    // Must intercept at window capture: Phase 3 stops immediate propagation
    // during document capture, before form-level listeners would be reached.
    root.addEventListener("submit", event => {
      if (event.target === form) primeSubmit(event);
    }, true);
    doc.getElementById("subjectChoices")?.addEventListener("change", scheduleRefresh);
    const settings = doc.getElementById("subjectSettings");
    settings?.addEventListener("change", scheduleRefresh);
    if (settings && typeof MutationObserver !== "undefined") {
      const observer = new MutationObserver(scheduleRefresh);
      observer.observe(settings, { childList: true, subtree: true });
    }
    setMode(enabled);
    installTimetableReferences();
    if (root.__GCO_MULTI_COURSE_TEST_MODE__ === true) {
      root.GCOCoursePlannerUI = Object.freeze({ refresh, setMode, checkSelected, getSelectedSubjects: () => getSelectedSubjects(doc) });
    }
  }

  return Object.freeze({
    courses: COURSES,
    literatureFields: LITERATURE_FIELDS,
    historyModules: HISTORY_MODULES,
    historyOptions: HISTORY_OPTIONS,
    combinedScienceTopics: COMBINED_SCIENCE_TOPICS,
    officialCourseUrl,
    normalisePrefs,
    buildTopicList,
    buildBatch,
    validateCourseSelection,
    install
  });
});
