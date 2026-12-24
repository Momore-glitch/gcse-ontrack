/* GCSE ONTRACK — deterministic, local-first Resource Centre classification. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.GCOResourceCentreCore = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const SUBJECTS = Object.freeze([
    "Maths", "English Language", "English Literature", "Biology", "Chemistry",
    "Physics", "Combined Science", "History", "Business", "IT / Digital IT",
    "Geography", "Computer Science", "Religious Studies", "General"
  ]);

  const TYPES = Object.freeze([
    "Video lesson", "Flashcards", "Practice questions", "Past paper",
    "Notes & guide", "Learning platform", "Website", "Other"
  ]);

  const SUBJECT_COLOURS = Object.freeze({
    "Maths": "#5876a6",
    "English Language": "#7966a8",
    "English Literature": "#8d648c",
    "Biology": "#477b62",
    "Chemistry": "#3d8290",
    "Physics": "#a56d3e",
    "Combined Science": "#3d7f78",
    "History": "#9a6251",
    "Business": "#9a7a3e",
    "IT / Digital IT": "#536b83",
    "Geography": "#557d72",
    "Computer Science": "#547e9c",
    "Religious Studies": "#927052",
    "General": "#777970"
  });

  const TYPE_COLOURS = Object.freeze({
    "Video lesson": "#52749a",
    "Flashcards": "#7966a8",
    "Practice questions": "#477b62",
    "Past paper": "#9a6251",
    "Notes & guide": "#927052",
    "Learning platform": "#597b79",
    "Website": "#777970",
    "Other": "#777970"
  });

  const GENERAL_PLATFORMS = Object.freeze([
    "cognito.org", "cognitoedu.org", "senecalearning.com", "bbc.co.uk",
    "bbc.com", "physicsandmathstutor.com", "savemyexams.com", "mathsgenie.co.uk",
    "drfrostmaths.com", "quizlet.com", "knowt.com", "ankiweb.net",
    "khanacademy.org", "oaknational.ac.uk"
  ]);

  const TOPIC_RULES = [
    ["Standard form", /\b(standard form|standard index form)\b/],
    ["Indices and powers", /\b(indices|index laws|laws of indices|negative indices|fractional indices|powers and roots)\b/],
    ["Fractions", /\b(fractions?|recurring decimals?)\b/],
    ["Bounds and accuracy", /\b(bounds|upper bound|lower bound|error intervals|limits of accuracy)\b/],
    ["Surds", /\b(surds?)\b/],
    ["Percentages", /\b(percentages?|percentage change|reverse percentages?|compound interest)\b/],
    ["Graphs", /\b(straight.line graphs?|quadratic graphs?|cubic graphs?|reciprocal graphs?|gradients?|intercepts?)\b/],
    ["Transformations", /\b(reflections?|rotations?|translations?|enlargements?|transformations?)\b/],
    ["Vectors", /\b(vectors?)\b/],
    ["Pythagoras", /\b(pythagoras|pythagorean theorem)\b/],
    ["Area and volume", /\b(surface area|volume of|area of a|circumference|perimeter)\b/],
    ["Statistics", /\b(statistics|cumulative frequency|box plots?|histograms?|sampling|averages|median|interquartile range)\b/],
    ["Sequences", /\b(sequences?|nth term|arithmetic sequence)\b/],
    ["Algebraic fractions", /\b(algebraic fractions?)\b/],
    ["Quadratic equations", /\b(quadratic(?:s| equations?)?)\b/],
    ["Simultaneous equations", /\b(simultaneous equations?)\b/],
    ["Inequalities", /\b(inequalities|inequality)\b/],
    ["Ratio and proportion", /\b(ratio|proportion|direct proportion|inverse proportion)\b/],
    ["Probability", /\b(probability|tree diagrams?)\b/],
    ["Trigonometry", /\b(trigonometry|trigonometric|sine rule|cosine rule)\b/],
    ["Circle theorems", /\b(circle theorems?|tangent)\b/],
    ["Cell structure", /\b(cell structure|animal cells?|plant cells?|microscope|eukaryotic|prokaryotic)\b/],
    ["Organisation", /\b(organisation|digestive system|enzymes?|heart|blood vessels|plant tissues|organ systems)\b/],
    ["Osmosis and transport", /\b(osmosis|diffusion|active transport)\b/],
    ["Cell division", /\b(mitosis|meiosis|cell division)\b/],
    ["Infection and response", /\b(infection|pathogen|vaccination|antibiotic|immune system)\b/],
    ["Bioenergetics", /\b(photosynthesis|respiration|bioenergetics|limiting factor)\b/],
    ["Homeostasis", /\b(homeostasis|nervous system|hormone|blood glucose|thermoregulation)\b/],
    ["Inheritance and variation", /\b(inheritance|genetic|genes?|alleles?|punnett|variation|evolution)\b/],
    ["Ecology", /\b(ecology|ecosystem|food chain|biodiversity|quadrats?|sampling)\b/],
    ["Atomic structure", /\b(atomic structure|isotopes?|electron shells?|protons?|neutrons?)\b/],
    ["Periodic table", /\b(periodic table|group 1|group 7|group 0|halogens?|alkali metals?)\b/],
    ["Bonding and structure", /\b(ionic bonding|covalent bonding|metallic bonding|bonding|giant structure)\b/],
    ["Quantitative chemistry", /\b(moles?|concentration|relative formula mass|atom economy)\b/],
    ["Rates of reaction", /\b(rates? of reaction|collision theory|catalyst)\b/],
    ["Chemical changes", /\b(acids?|neutralisation|electrolysis|reactivity series|salts?)\b/],
    ["Organic chemistry", /\b(organic chemistry|alkanes?|alkenes?|polymers?|crude oil)\b/],
    ["Chemical analysis", /\b(chromatography|gas tests?|flame tests?|chemical analysis|purity|formulations?)\b/],
    ["Chemistry of the atmosphere", /\b(atmosphere|greenhouse gases?|climate change|air pollution)\b/],
    ["Using resources", /\b(using resources|potable water|life cycle assessment|life-cycle assessment|sustainable resources)\b/],
    ["Energy changes", /\b(energy changes|exothermic|endothermic|reaction profile)\b/],
    ["Forces", /\b(forces?|newton.s laws?|momentum|resultant force|stopping distance)\b/],
    ["Energy", /\b(energy stores?|energy transfers?|efficiency|power|work done)\b/],
    ["Electricity", /\b(electricity|circuits?|current|potential difference|resistance|ohm.s law)\b/],
    ["Waves", /\b(waves?|frequency|wavelength|refraction|reflection|sound waves?|electromagnetic spectrum)\b/],
    ["Particle model", /\b(particle model|density|specific heat capacity|internal energy|gas pressure|changes of state)\b/],
    ["Space physics", /\b(space physics|solar system|life cycle of stars|red.shift|orbital motion)\b/],
    ["Magnetism and electromagnetism", /\b(magnetism|electromagnet|motor effect|generator effect|transformer)\b/],
    ["Atomic structure and radiation", /\b(radioactivity|nuclear|half.life|alpha particle|beta particle|gamma)\b/],
    ["Macbeth", /\b(macbeth|shakespeare)\b/],
    ["Romeo and Juliet", /\b(romeo and juliet)\b/],
    ["An Inspector Calls", /\b(an inspector calls|inspector calls|priestley)\b/],
    ["Blood Brothers", /\b(blood brothers|willy russell)\b/],
    ["A Christmas Carol", /\b(a christmas carol|scrooge|marley|stave [1-5])\b/],
    ["Jekyll and Hyde", /\b(jekyll and hyde|strange case of dr jekyll)\b/],
    ["Great Expectations", /\b(great expectations|pip|miss havisham)\b/],
    ["Power and Conflict poetry", /\b(power and conflict|ozymandias|exposure|remains|bayonet charge)\b/],
    ["Love and Relationships poetry", /\b(love and relationships|when we two parted|love.s philosophy|neutral tones)\b/],
    ["Language analysis", /\b(language analysis|paper 1 question 2|question 2|writer.s methods|language features)\b/],
    ["Creative writing", /\b(creative writing|descriptive writing|narrative writing|paper 1 question 5)\b/],
    ["Transactional writing", /\b(transactional writing|persuasive writing|article writing|speech writing|letter writing)\b/],
    ["Germany 1890–1945", /\b(germany|weimar|nazi|hitler|reichstag|hyperinflation|appeasement)\b/],
    ["Conflict and tension 1918–1939", /\b(conflict and tension|versailles|league of nations|munich|manchuria|abyssinia)\b/],
    ["Elizabethan England", /\b(elizabethan|spanish armada|kenilworth|elizabeth i|mary queen of scots)\b/],
    ["Health and the People", /\b(health and the people|black death|public health|penicillin|vaccination history|nhs|national health service)\b/],
    ["Norman England", /\b(normans?|norman england|1066|battle of hastings|harrying of the north)\b/],
    ["Market research", /\b(market research|primary research|secondary research|market mapping)\b/],
    ["Marketing", /\b(marketing|segmentation|promotion|marketing mix|4ps|market segmentation)\b/],
    ["Finance", /\b(cash flow|break.even|revenue|costs?|profit|budgets?|financial)\b/],
    ["Business operations", /\b(operations|production|quality assurance|customer service|stock control)\b/],
    ["Human resources", /\b(human resources|recruitment|training|motivation|organisational structure)\b/],
    ["Enterprise and business growth", /\b(enterprise|business growth|business aims|business objectives|sources of finance)\b/],
    ["User interfaces", /\b(user interfaces?|ui design|interface design|wireframes?|accessibility features)\b/],
    ["Data protection and cyber security", /\b(data protection|cyber security|cybersecurity|phishing|malware|encryption|gdpr)\b/],
    ["Digital systems", /\b(digital systems|data security|networks?|database|spreadsheet|digital information technology)\b/],
    ["Geographical hazards", /\b(tectonic hazards?|weather hazards?|earthquakes?|volcanoes?|tropical storms?)\b/],
    ["Urban issues", /\b(urban issues?|urbanisation|urban change|urban regeneration)\b/]
  ];

  const SUBJECT_RULES = [
    ["English Literature", /\b(english literature|macbeth|romeo and juliet|inspector calls|blood brothers|poetry anthology|power and conflict|love and relationships|jekyll|christmas carol|great expectations|frankenstein|sign of four|animal farm)\b/],
    ["English Language", /\b(english language|language paper|paper 1|paper 2|language analysis|creative writing|transactional writing|unseen text)\b/],
    ["Combined Science", /\b(combined science|trilogy|synergy|8464|8465)\b/],
    ["Biology", /\b(biology|cell biology|organisms|bioenergetics|homeostasis|inheritance|ecology|infection and response|osmosis|diffusion|mitosis|meiosis)\b/],
    ["Chemistry", /\b(chemistry|chemical changes|atomic structure|bonding|quantitative chemistry|organic chemistry|rates of reaction|ionic bonding|covalent bonding|electrolysis)\b/],
    ["Physics", /\b(physics|forces|energy|electricity|waves|magnetism|radioactivity|particle model|electromagnetic spectrum)\b/],
    ["Maths", /\b(maths|mathematics|algebra|sequences|quadratic|trigonometry|probability|geometry|ratio|statistics|standard form|surds|circle theorems?|simultaneous equations?|indices|bounds|percentages?)\b/],
    ["History", /\b(history|germany|german history|weimar|nazi|elizabethan|health and the people|conflict and tension|versailles|armada|norman england|battle of hastings|1066|william the conqueror)\b/],
    ["Business", /\b(business|marketing|cash flow|break.even|stakeholders|enterprise|operations|human resources)\b/],
    ["IT / Digital IT", /\b(digital it|digital information technology|information technology|data security|database|spreadsheet|cybersecurity|web design)\b/],
    ["Geography", /\b(geography|tectonic|weather hazards|rivers|coasts|urban issues|ecosystems|resource management)\b/],
    ["Computer Science", /\b(computer science|programming|algorithms|binary|networks|cyber security|data representation)\b/],
    ["Religious Studies", /\b(religious studies|christianity|islam|ethics|religion and life)\b/]
  ];

  function clean(value, limit = 240) {
    return String(value == null ? "" : value).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, limit);
  }

  function safeUrl(value) {
    const raw = clean(value, 2048);
    if (!raw) return "";
    try {
      const url = new URL(raw);
      if (url.protocol !== "https:" && url.protocol !== "http:") return "";
      if (!url.hostname || url.username || url.password) return "";
      return url.href;
    } catch (_) {
      return "";
    }
  }

  function hostOf(value) {
    try { return new URL(value).hostname.toLowerCase().replace(/^www\./, ""); }
    catch (_) { return ""; }
  }

  function domainMatches(host, domain) {
    return host === domain || host.endsWith(`.${domain}`);
  }

  function isGeneralPlatformHomepage(url) {
    let parsed;
    try { parsed = new URL(url); } catch (_) { return false; }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const rootPath = parsed.pathname === "/" || parsed.pathname === "";
    const simpleQuery = !parsed.search || parsed.search === "?";
    return rootPath && simpleQuery && GENERAL_PLATFORMS.some(domain => domainMatches(host, domain));
  }



  const BLOCKED_RESOURCE_DOMAINS = Object.freeze([
    "facebook.com", "instagram.com", "tiktok.com", "snapchat.com", "x.com", "twitter.com",
    "threads.net", "bsky.app", "tumblr.com", "reddit.com", "discord.com", "discord.gg",
    "pinterest.com", "netflix.com", "primevideo.com", "disneyplus.com", "twitch.tv",
    "roblox.com", "epicgames.com", "steampowered.com", "steamcommunity.com", "minecraft.net",
    "fortnite.com", "amazon.co.uk", "amazon.com", "ebay.co.uk", "ebay.com", "temu.com",
    "shein.com", "aliexpress.com", "bit.ly", "tinyurl.com", "t.co", "goo.gl", "linktr.ee",
    "tiny.cc", "t.ly", "rebrand.ly", "shorturl.at", "ow.ly", "buff.ly", "is.gd",
    "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "redtube.com", "youporn.com",
    "tube8.com", "spankbang.com", "onlyfans.com", "bet365.com", "pokerstars.com", "casino.com",
    "williamhill.com", "888casino.com", "draftkings.com"
  ]);
  const VERIFIED_RESOURCE_DOMAINS = Object.freeze([
    "cognito.org", "cognitoedu.org", "senecalearning.com", "physicsandmathstutor.com",
    "savemyexams.com", "mathsgenie.co.uk", "drfrostmaths.com", "quizlet.com", "knowt.com",
    "ankiweb.net", "khanacademy.org", "oaknational.ac.uk", "educake.co.uk", "examqa.com",
    "corbettmaths.com", "isaacphysics.org", "freesciencelessons.co.uk", "primrosekitten.com",
    "tutor2u.net", "revisionworld.com", "gcsepod.com", "exampro.co.uk", "aqa.org.uk",
    "ocr.org.uk", "qualifications.pearson.com", "eduqas.co.uk", "wjec.co.uk",
    "physicsclassroom.com", "chemguide.co.uk", "desmos.com", "geogebra.org", "mathsbot.com"
  ]);
  const ACADEMIC_RESOURCE_TERMS = Object.freeze([
    "gcse", "gcses", "ks3", "exam", "exams", "revision", "specification", "past paper",
    "mark scheme", "lesson", "worksheet", "practice questions", "flashcards", "study guide",
    "tutorial", "revision quiz", "exam questions", "test yourself", "curriculum", "syllabus",
    "textbook", "course materials", "learning resources", "education resources", "worked examples"
  ]);
  const TOPIC_RESOURCE_TERMS = Object.freeze([
    "macbeth", "ionic bonding", "covalent bonding", "cell structure", "algebraic fractions",
    "circle theorems", "simultaneous equations", "quadratic equations", "trigonometry",
    "probability", "electricity", "forces and motion", "photosynthesis", "osmosis",
    "rates of reaction", "electrolysis", "marketing mix", "market research", "germany 1890",
    "elizabethan england", "health and the people", "power and conflict", "digital information technology"
  ]);

  function normalizedResourceUrl(value) {
    try {
      const url = new URL(String(value || "").trim());
      if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) return "";
      url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
      url.hash = "";
      for (const key of [...url.searchParams.keys()]) {
        if (/^(utm_.+|fbclid|gclid|dclid|mc_cid|mc_eid|igshid|ref_src|ref_url|_hsenc|_hsmi|mkt_tok|vero_id|si|feature|source|share|ref|_ga|trk|campaign)$/i.test(key)) url.searchParams.delete(key);
      }
      url.searchParams.sort();
      if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
      return url.href;
    } catch (_) { return ""; }
  }

  function resourceRelevance(value, title = "") {
    const url = normalizedResourceUrl(value);
    if (!url) return { ok: false, reason: "invalid-url", message: "The imported link is not a valid web address." };
    const host = hostOf(url);
    const domainMatches = domain => host === domain || host.endsWith(`.${domain}`);
    if (BLOCKED_RESOURCE_DOMAINS.some(domainMatches)) {
      return { ok: false, reason: "blocked-site", message: "This website is not suitable for the GCSE Resource Centre." };
    }
    let parsed;
    try { parsed = new URL(url); } catch (_) { return { ok: false, reason: "invalid-url", message: "The imported link is not a valid web address." }; }
    const path = parsed.pathname.toLowerCase();
    const isBbc = domainMatches("bbc.co.uk") || domainMatches("bbc.com");
    const isBbcBitesize = isBbc && /\/bitesize(?:\/|$)/.test(path);
    if (isBbc && !isBbcBitesize) {
      return { ok: false, reason: "not-clearly-educational", message: "Only BBC Bitesize pages are accepted as GCSE learning resources." };
    }
    const isGovEducation = domainMatches("gov.uk") && /\/(education|schools|school|gcse|exams|qualifications|national-curriculum)(?:\/|$)/.test(path);
    if (domainMatches("gov.uk") && !isGovEducation) {
      return { ok: false, reason: "not-clearly-educational", message: "This GOV.UK page is not clearly a GCSE education resource." };
    }
    const generalHome = (path === "/" || path === "") && !parsed.search && GENERAL_PLATFORMS.some(domainMatches);
    if (generalHome || isBbcBitesize || isGovEducation || VERIFIED_RESOURCE_DOMAINS.some(domainMatches)) {
      return { ok: true, reason: "verified-education-provider", message: "Recognised learning or exam-resource provider." };
    }
    const context = `${url} ${clean(title, 180)}`.toLowerCase();
    const matchesTerm = term => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\s+/g, "\\s+")}\\b`, "i").test(context);
    if (ACADEMIC_RESOURCE_TERMS.some(matchesTerm) || TOPIC_RESOURCE_TERMS.some(matchesTerm)) {
      return { ok: true, reason: "academic-context", message: "The link or title contains clear GCSE learning or exam context." };
    }
    return { ok: false, reason: "not-clearly-educational", message: "The link does not clearly identify a GCSE learning resource. Import a direct lesson, topic page or practice resource instead." };
  }

  function prepareLibraryImport(incoming, existing, options = {}) {
    const sourceRows = Array.isArray(incoming) ? incoming : [];
    const currentRows = Array.isArray(existing) ? existing : [];
    const knownUrls = new Set(currentRows.map(item => normalizedResourceUrl(item?.url)).filter(Boolean));
    const knownIds = new Set(currentRows.map(item => String(item?.id || "")).filter(Boolean));
    const resources = [];
    const counts = { added: 0, duplicates: 0, irrelevant: 0, invalid: 0 };
    for (const raw of sourceRows) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) { counts.invalid += 1; continue; }
      const safe = safeUrl(raw.url);
      const canonical = normalizedResourceUrl(safe);
      if (!safe || !canonical) { counts.invalid += 1; continue; }
      if (knownUrls.has(canonical)) { counts.duplicates += 1; continue; }
      const normalized = normaliseResource({ ...raw, url: canonical });
      if (!normalized.title) { counts.invalid += 1; continue; }
      const relevance = resourceRelevance(canonical, normalized.title);
      if (!relevance.ok) { counts.irrelevant += 1; continue; }
      let id = typeof options.idFactory === "function" ? String(options.idFactory(raw, counts.added) || "") : "";
      if (!id || knownIds.has(id)) {
        const stem = `import_${Date.now().toString(36)}_${counts.added.toString(36)}`;
        id = stem;
        let suffix = 1;
        while (knownIds.has(id)) id = `${stem}_${suffix++}`;
      }
      normalized.id = id;
      normalized.url = canonical;
      resources.push(normalized);
      knownUrls.add(canonical);
      knownIds.add(id);
      counts.added += 1;
    }
    return { resources, counts };
  }

  function readableUrlText(url) {
    try {
      const parsed = new URL(url);
      const path = decodeURIComponent(parsed.pathname || "").replace(/\.html?$/i, "");
      return `${parsed.hostname} ${path} ${parsed.searchParams.toString()}`.replace(/[/?#=&_.+-]+/g, " ").replace(/\s+/g, " ").trim();
    } catch (_) { return ""; }
  }

  function guessTitle(url) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./i, "").split(".")[0];
      const segment = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).slice(-1)[0] || "");
      const human = segment.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
      const titleCase = value => value.replace(/\b[a-z]/g, character => character.toUpperCase());
      if (human && !/^(home|index|default)$/i.test(human)) return `${titleCase(human)} · ${host}`;
      return titleCase(host || "Saved resource");
    } catch (_) { return "Saved resource"; }
  }

  function classifyType(url, text) {
    const host = hostOf(url);
    let parsed;
    try { parsed = new URL(url); } catch (_) { parsed = null; }
    const haystack = `${text} ${readableUrlText(url)}`.toLowerCase();
    if (/\b(past paper|past papers|question paper|mark scheme|exam paper|topic questions|past paper questions)\b/.test(haystack)) {
      return "Past paper";
    }
    if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)vimeo\.com$/.test(host) ||
        /\b(video|watch|playlist|webinar|recording)\b/.test(haystack) ||
        /\/(?:watch|video|videos|embed|shorts)\b/i.test(parsed?.pathname || "")) {
      return "Video lesson";
    }
    if (/(^|\.)quizlet\.com$|(^|\.)knowt\.com$|(^|\.)ankiweb\.net$|(^|\.)cram\.com$/.test(host) ||
        /\b(flashcards?|study set|card deck)\b/.test(haystack)) {
      return "Flashcards";
    }
    if (/\b(practice questions?|exam questions?|quiz|quizzes|test yourself|question bank|worksheet|assessment)\b/.test(haystack)) {
      return "Practice questions";
    }
    if ((parsed && /\.pdf$/i.test(parsed.pathname)) || /\b(notes?|revision guide|study guide|lesson|revision lesson|topic guide|article|explainer|specification|workbook|handout)\b/.test(haystack)) {
      return "Notes & guide";
    }
    if (isGeneralPlatformHomepage(url) || GENERAL_PLATFORMS.some(domain => domainMatches(host, domain))) {
      return "Learning platform";
    }
    if (/\/(?:courses?|subjects?|gcse|learn|library|resources?)\/?$/i.test(parsed?.pathname || "")) {
      return "Learning platform";
    }
    return "Website";
  }

  function classifySubject(text) {
    const normalized = text.toLowerCase();
    for (const [subject, pattern] of SUBJECT_RULES) {
      if (pattern.test(normalized)) return subject;
    }
    return "General";
  }

  function classifyTopic(text, subject) {
    const normalized = text.toLowerCase();
    for (const [topic, pattern] of TOPIC_RULES) {
      if (pattern.test(normalized)) {
        const relevant = {
          "Maths": ["Standard form", "Indices and powers", "Fractions", "Bounds and accuracy", "Surds", "Percentages", "Graphs", "Transformations", "Vectors", "Pythagoras", "Area and volume", "Statistics", "Sequences", "Algebraic fractions", "Quadratic equations", "Simultaneous equations", "Inequalities", "Ratio and proportion", "Probability", "Trigonometry", "Circle theorems"],
          "Biology": ["Cell structure", "Organisation", "Osmosis and transport", "Cell division", "Infection and response", "Bioenergetics", "Homeostasis", "Inheritance and variation", "Ecology"],
          "Chemistry": ["Atomic structure", "Periodic table", "Bonding and structure", "Quantitative chemistry", "Rates of reaction", "Chemical changes", "Organic chemistry", "Chemical analysis", "Chemistry of the atmosphere", "Using resources", "Energy changes"],
          "Physics": ["Forces", "Energy", "Electricity", "Waves", "Particle model", "Space physics", "Magnetism and electromagnetism", "Atomic structure and radiation"],
          "Combined Science": ["Cell structure", "Organisation", "Osmosis and transport", "Cell division", "Infection and response", "Bioenergetics", "Homeostasis", "Inheritance and variation", "Ecology", "Atomic structure", "Periodic table", "Bonding and structure", "Quantitative chemistry", "Rates of reaction", "Chemical changes", "Organic chemistry", "Chemical analysis", "Chemistry of the atmosphere", "Using resources", "Energy changes", "Forces", "Energy", "Electricity", "Waves", "Particle model", "Magnetism and electromagnetism", "Atomic structure and radiation"],
          "English Language": ["Language analysis", "Creative writing", "Transactional writing"],
          "English Literature": ["Macbeth", "Romeo and Juliet", "An Inspector Calls", "Blood Brothers", "A Christmas Carol", "Jekyll and Hyde", "Great Expectations", "Power and Conflict poetry", "Love and Relationships poetry"],
          "History": ["Germany 1890–1945", "Conflict and tension 1918–1939", "Elizabethan England", "Health and the People", "Norman England"],
          "Business": ["Marketing", "Finance", "Business operations", "Human resources", "Enterprise and business growth", "Market research"],
          "IT / Digital IT": ["Digital systems", "User interfaces", "Data protection and cyber security"],
          "Geography": ["Geographical hazards", "Urban issues"]
        }[subject] || [];
        if (relevant.includes(topic)) return topic;
      }
    }
    return "";
  }

  function analyseResource(rawUrl, title = "") {
    const url = safeUrl(rawUrl);
    if (!url) {
      return { ok: false, url: "", title: "", subject: "General", topic: "", resourceType: "Website", confidence: "none", message: "Enter a valid web address to suggest categories." };
    }
    const text = `${clean(title, 180)} ${readableUrlText(url)}`.trim();
    const host = hostOf(url);
    const homepage = isGeneralPlatformHomepage(url);
    const resourceType = classifyType(url, text);
    if (homepage) {
      const suggestedTitle = clean(title, 140) || `${host.split(".")[0].replace(/\b\w/g, c => c.toUpperCase())} learning platform`;
      return {
        ok: true, url, title: suggestedTitle, subject: "General", topic: "",
        resourceType, confidence: "high",
        message: "This looks like a general learning-site homepage, so no specific subject or topic has been assigned."
      };
    }

    const subject = classifySubject(text);
    const topic = subject === "General" ? "" : classifyTopic(text, subject);
    const hasSpecificPath = (() => {
      try { return new URL(url).pathname.split("/").filter(Boolean).length > 0; }
      catch (_) { return false; }
    })();
    const confidence = subject !== "General" && topic ? "high" : subject !== "General" ? "medium" : "low";
    const suggestedTitle = clean(title, 140) || guessTitle(url);
    const message = confidence === "high"
      ? "Suggested subject and topic found from the link. Check the match before saving."
      : confidence === "medium"
        ? "A likely subject was found, but no reliable topic match. Add or correct the topic."
        : hasSpecificPath
          ? "The link does not identify a clear GCSE subject or topic. Choose the correct category, or keep it under General."
          : "This appears to be a general site link. No topic has been guessed.";
    return { ok: true, url, title: suggestedTitle, subject, topic, resourceType, confidence, message };
  }

  function normaliseResource(raw, options = {}) {
    const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const id = /^[A-Za-z0-9_-]{1,100}$/.test(String(source.id || ""))
      ? String(source.id)
      : (typeof options.idFactory === "function" ? options.idFactory() : `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
    const url = safeUrl(source.url);
    const inferred = url ? analyseResource(url, source.title || "") : null;
    const rawType = clean(source.resourceType || source.type || source.category, 50);
    const resourceType = TYPES.includes(rawType) ? rawType : (inferred?.resourceType || "Website");
    const rawSubject = clean(source.subject, 60);
    const subject = SUBJECTS.includes(rawSubject) ? rawSubject : (rawSubject || inferred?.subject || "General");
    const topic = clean(source.topic || source.tag, 120);
    const linkedSessionIds = Array.isArray(source.linkedSessionIds)
      ? [...new Set(source.linkedSessionIds.map(value => clean(value, 100)).filter(Boolean))].slice(0, 200)
      : [];
    const created = Number(source.created);
    const clicks = Number(source.clicks ?? source.opens);
    const rating = Number(source.rating);
    return {
      ...source,
      id,
      shortId: /^[A-Z0-9]{3,12}$/.test(String(source.shortId || "")) ? String(source.shortId) : Math.random().toString(36).slice(2, 8).toUpperCase(),
      title: clean(source.title, 140) || inferred?.title || "Saved resource",
      url,
      subject,
      relatedSubjects: Array.isArray(source.relatedSubjects) ? [...new Set(source.relatedSubjects.map(value => clean(value, 60)).filter(value => SUBJECTS.includes(value) && value !== subject))].slice(0, 20) : [],
      topic,
      tag: topic,
      resourceType,
      note: clean(source.note, 1200),
      priority: ["High", "Medium", "Low"].includes(source.priority) ? source.priority : "Medium",
      rating: Number.isFinite(rating) ? Math.max(1, Math.min(5, rating)) : 3,
      favourite: Boolean(source.favourite),
      pinned: Boolean(source.pinned),
      archived: Boolean(source.archived),
      deleted: Boolean(source.deleted),
      deletedDate: source.deletedDate || null,
      clicks: Number.isFinite(clicks) ? Math.max(0, clicks) : 0,
      created: Number.isFinite(created) && created > 0 ? created : Date.now(),
      lastEdited: source.lastEdited || null,
      lastOpened: source.lastOpened || null,
      linkedSessionIds
    };
  }

  function sessionLinkIds(session) {
    if (!session || typeof session !== "object") return [];
    return [...new Set([
      session.id,
      session.rescheduledFromId,
      ...(Array.isArray(session.rescheduledFromIds) ? session.rescheduledFromIds : [])
    ].map(value => clean(value, 100)).filter(Boolean))];
  }

  function linkedSessionsForResource(sessions, resource) {
    const linkedIds = new Set(Array.isArray(resource?.linkedSessionIds)
      ? resource.linkedSessionIds.map(value => clean(value, 100)).filter(Boolean) : []);
    const matches = (Array.isArray(sessions) ? sessions : []).filter(session =>
      session && session.kind !== "break" && sessionLinkIds(session).some(id => linkedIds.has(id))
    );
    return matches.filter(session => !(session.status === "missed" && matches.some(other =>
      other !== session && sessionLinkIds(other).includes(String(session.id || ""))
    )));
  }

  function setSessionAssociated(ids, session, linked) {
    const next = new Set(Array.isArray(ids) ? ids.map(value => clean(value, 100)).filter(Boolean) : []);
    const lineage = sessionLinkIds(session);
    if (linked) {
      if (session?.id) next.add(clean(session.id, 100));
    } else lineage.forEach(id => next.delete(id));
    return [...next];
  }

  function setSessionLinked(ids, sessionId, linked) {
    const next = new Set(Array.isArray(ids) ? ids.map(value => clean(value, 100)).filter(Boolean) : []);
    const id = clean(sessionId, 100);
    if (!id) return [...next];
    if (linked) next.add(id); else next.delete(id);
    return [...next];
  }

  return Object.freeze({
    SUBJECTS, TYPES, SUBJECT_COLOURS, TYPE_COLOURS, GENERAL_PLATFORMS,
    safeUrl, hostOf, isGeneralPlatformHomepage, classifyType, classifySubject,
    classifyTopic, analyseResource, normaliseResource, normalizedResourceUrl,
    resourceRelevance, prepareLibraryImport, setSessionLinked,
    sessionLinkIds, linkedSessionsForResource, setSessionAssociated, clean
  });
});
