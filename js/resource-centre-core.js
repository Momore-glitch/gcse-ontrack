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
    ["Osmosis and transport", /\b(osmosis|diffusion|active transport)\b/],
    ["Cell division", /\b(mitosis|meiosis|cell division)\b/],
    ["Infection and response", /\b(infection|pathogen|vaccination|antibiotic|immune system)\b/],
    ["Bioenergetics", /\b(photosynthesis|respiration|bioenergetics|limiting factor)\b/],
    ["Homeostasis", /\b(homeostasis|nervous system|hormone|blood glucose|thermoregulation)\b/],
    ["Inheritance and variation", /\b(inheritance|genetic|genes?|alleles?|punnett|variation|evolution)\b/],
    ["Ecology", /\b(ecology|ecosystem|food chain|biodiversity|quadrats?|sampling)\b/],
    ["Atomic structure", /\b(atomic structure|isotopes?|electron shells?|protons?|neutrons?)\b/],
    ["Bonding and structure", /\b(ionic bonding|covalent bonding|metallic bonding|bonding|giant structure)\b/],
    ["Quantitative chemistry", /\b(moles?|concentration|relative formula mass|atom economy)\b/],
    ["Rates of reaction", /\b(rates? of reaction|collision theory|catalyst)\b/],
    ["Chemical changes", /\b(acids?|neutralisation|electrolysis|reactivity series|salts?)\b/],
    ["Organic chemistry", /\b(organic chemistry|alkanes?|alkenes?|polymers?|crude oil)\b/],
    ["Energy changes", /\b(energy changes|exothermic|endothermic|reaction profile)\b/],
    ["Forces", /\b(forces?|newton.s laws?|momentum|resultant force|stopping distance)\b/],
    ["Energy", /\b(energy stores?|energy transfers?|efficiency|power|work done)\b/],
    ["Electricity", /\b(electricity|circuits?|current|potential difference|resistance|ohm.s law)\b/],
    ["Waves", /\b(waves?|frequency|wavelength|refraction|reflection|sound waves?|electromagnetic spectrum)\b/],
    ["Magnetism and electromagnetism", /\b(magnetism|electromagnet|motor effect|generator effect|transformer)\b/],
    ["Atomic structure and radiation", /\b(radioactivity|nuclear|half.life|alpha particle|beta particle|gamma)\b/],
    ["Macbeth", /\b(macbeth|shakespeare)\b/],
    ["Romeo and Juliet", /\b(romeo and juliet)\b/],
    ["An Inspector Calls", /\b(an inspector calls|inspector calls|priestley)\b/],
    ["Blood Brothers", /\b(blood brothers|willy russell)\b/],
    ["Power and Conflict poetry", /\b(power and conflict|ozymandias|exposure|remains|bayonet charge)\b/],
    ["Love and Relationships poetry", /\b(love and relationships|when we two parted|love.s philosophy|neutral tones)\b/],
    ["Language analysis", /\b(language analysis|paper 1 question 2|question 2|writer.s methods|language features)\b/],
    ["Creative writing", /\b(creative writing|descriptive writing|narrative writing|paper 1 question 5)\b/],
    ["Transactional writing", /\b(transactional writing|persuasive writing|article writing|speech writing|letter writing)\b/],
    ["Germany 1890–1945", /\b(germany|weimar|nazi|hitler|reichstag|hyperinflation|appeasement)\b/],
    ["Conflict and tension 1918–1939", /\b(conflict and tension|versailles|league of nations|munich|manchuria|abyssinia)\b/],
    ["Elizabethan England", /\b(elizabethan|spanish armada|kenilworth|elizabeth i|mary queen of scots)\b/],
    ["Health and the People", /\b(health and the people|black death|public health|penicillin|vaccination history)\b/],
    ["Marketing", /\b(marketing|market research|segmentation|promotion|marketing mix|4ps)\b/],
    ["Finance", /\b(cash flow|break.even|revenue|costs?|profit|budgets?|financial)\b/],
    ["Business operations", /\b(operations|production|quality assurance|customer service|stock control)\b/],
    ["Human resources", /\b(human resources|recruitment|training|motivation|organisational structure)\b/],
    ["Digital systems", /\b(digital systems|data security|cybersecurity|networks?|database|spreadsheet|digital information technology)\b/]
  ];

  const SUBJECT_RULES = [
    ["English Literature", /\b(english literature|macbeth|romeo and juliet|inspector calls|blood brothers|poetry anthology|power and conflict|love and relationships|jekyll|christmas carol|great expectations|frankenstein|sign of four|animal farm)\b/],
    ["English Language", /\b(english language|language paper|paper 1|paper 2|language analysis|creative writing|transactional writing|unseen text)\b/],
    ["Combined Science", /\b(combined science|trilogy|synergy|8464|8465)\b/],
    ["Biology", /\b(biology|cell biology|organisms|bioenergetics|homeostasis|inheritance|ecology|infection and response)\b/],
    ["Chemistry", /\b(chemistry|chemical changes|atomic structure|bonding|quantitative chemistry|organic chemistry|rates of reaction)\b/],
    ["Physics", /\b(physics|forces|energy|electricity|waves|magnetism|radioactivity|particle model)\b/],
    ["Maths", /\b(maths|mathematics|algebra|sequences|quadratic|trigonometry|probability|geometry|ratio|statistics)\b/],
    ["History", /\b(history|weimar|nazi|elizabethan|health and the people|conflict and tension|versailles|armada)\b/],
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
          "Maths": ["Sequences", "Algebraic fractions", "Quadratic equations", "Simultaneous equations", "Inequalities", "Ratio and proportion", "Probability", "Trigonometry", "Circle theorems"],
          "Biology": ["Cell structure", "Osmosis and transport", "Cell division", "Infection and response", "Bioenergetics", "Homeostasis", "Inheritance and variation", "Ecology"],
          "Chemistry": ["Atomic structure", "Bonding and structure", "Quantitative chemistry", "Rates of reaction", "Chemical changes", "Organic chemistry", "Energy changes"],
          "Physics": ["Forces", "Energy", "Electricity", "Waves", "Magnetism and electromagnetism", "Atomic structure and radiation"],
          "English Language": ["Language analysis", "Creative writing", "Transactional writing"],
          "English Literature": ["Macbeth", "Romeo and Juliet", "An Inspector Calls", "Blood Brothers", "Power and Conflict poetry", "Love and Relationships poetry"],
          "History": ["Germany 1890–1945", "Conflict and tension 1918–1939", "Elizabethan England", "Health and the People"],
          "Business": ["Marketing", "Finance", "Business operations", "Human resources"],
          "IT / Digital IT": ["Digital systems"]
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
    classifyTopic, analyseResource, normaliseResource, setSessionLinked,
    sessionLinkIds, linkedSessionsForResource, setSessionAssociated, clean
  });
});
