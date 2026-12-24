/* GCSE ONTRACK — shared feedback refinement helpers. Pure functions are testable in Node. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.GCOFeedbackRefinementCore = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const BLOCKED_DOMAINS = Object.freeze([
    "facebook.com", "instagram.com", "tiktok.com", "snapchat.com", "x.com", "twitter.com",
    "threads.net", "bsky.app", "tumblr.com", "reddit.com", "discord.com", "discord.gg", "pinterest.com",
    "netflix.com", "primevideo.com", "disneyplus.com", "twitch.tv", "roblox.com", "epicgames.com",
    "steampowered.com", "steamcommunity.com", "minecraft.net", "fortnite.com", "amazon.co.uk", "amazon.com",
    "ebay.co.uk", "ebay.com", "temu.com", "shein.com", "aliexpress.com", "bit.ly", "tinyurl.com",
    "t.co", "goo.gl", "linktr.ee", "tiny.cc", "t.ly", "rebrand.ly", "shorturl.at", "ow.ly", "buff.ly", "is.gd",
    "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "redtube.com", "youporn.com", "tube8.com", "spankbang.com", "onlyfans.com",
    "bet365.com", "pokerstars.com", "casino.com", "williamhill.com", "888casino.com", "draftkings.com"
  ]);
  const EDUCATION_DOMAINS = Object.freeze([
    "cognito.org", "cognitoedu.org", "senecalearning.com",
    "physicsandmathstutor.com", "savemyexams.com", "mathsgenie.co.uk", "drfrostmaths.com",
    "quizlet.com", "knowt.com", "ankiweb.net", "khanacademy.org", "oaknational.ac.uk",
    "educake.co.uk", "examqa.com", "corbettmaths.com", "isaacphysics.org", "freesciencelessons.co.uk",
    "primrosekitten.com", "tutor2u.net", "revisionworld.com", "gcsepod.com", "exampro.co.uk",
    "aqa.org.uk", "ocr.org.uk", "qualifications.pearson.com", "eduqas.co.uk",
    "wjec.co.uk", "physicsclassroom.com", "chemguide.co.uk",
    "desmos.com", "geogebra.org", "mathsbot.com", "physicsandmathstutor.co.uk"
  ]);
  // Topic-specific signals only. Broad subject names by themselves are not
  // enough to establish that an arbitrary external page is a useful resource.
  const SUBJECT_TERMS = Object.freeze([
    "digital it", "information technology", "religious studies", "macbeth",
    "elizabethan england", "germany 1890", "ionic bonding", "covalent bonding",
    "cell structure", "algebraic fractions", "circle theorems", "simultaneous equations",
    "quadratic equations", "trigonometry", "probability", "electricity", "forces and motion",
    "ecology", "photosynthesis", "osmosis", "rates of reaction", "electrolysis",
    "marketing mix", "market research", "tectonic hazards", "power and conflict"
  ]);

  function validDate(value) {
    const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.getFullYear() === Number(match[1]) && date.getMonth() === Number(match[2]) - 1 && date.getDate() === Number(match[3]) ? date : null;
  }
  function localISO(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function parseTimeMinutes(value) {
    const match = String(value || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return 0;
    return Math.max(0, Math.min(1439, Number(match[1]) * 60 + Number(match[2])));
  }
  function nextOccurrence(session, now = new Date()) {
    if (!session || session.kind === "break" || (session.status !== "planned" && session.status !== "missed")) return null;
    const start = Math.max(0, Math.min(1439, Number(session.startMinutes) || 0));
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let date = session.date ? validDate(session.date) : null;
    if (!date && session.status === "missed") {
      const stamp = session.statusChangedAt ? new Date(session.statusChangedAt) : null;
      const anchor = stamp && !Number.isNaN(stamp.getTime()) ? stamp : now;
      let daysAgo = (anchor.getDay() - DAYS.indexOf(session.day) + 7) % 7;
      if (daysAgo === 0 && start >= anchor.getHours() * 60 + anchor.getMinutes()) daysAgo = 7;
      date = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - daysAgo);
    }
    if (!date && session.status === "planned") {
      date = validDate(session.nextOccurrenceDate);
      if (!date) {
        const weekday = DAYS.indexOf(session.day);
        if (weekday < 0) return null;
        let offset = (weekday - now.getDay() + 7) % 7;
        if (offset === 0 && start < now.getHours() * 60 + now.getMinutes()) offset = 7;
        date = new Date(today);
        date.setDate(date.getDate() + offset);
      }
    }
    if (!date) return null;
    const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(start / 60), start % 60);
    const minutesUntil = Math.ceil((at.getTime() - now.getTime()) / 60000);
    const status = session.status === "missed" ? "missed" : (minutesUntil < 0 ? "overdue" : "planned");
    if (status === "missed" && minutesUntil > 0) return null;
    return { session, date, startMinutes: start, at, minutesUntil, status };
  }
  function pickHomepageAction(sessions, now = new Date(), handoverMinutes = 30) {
    const items = (Array.isArray(sessions) ? sessions : []).map(item => nextOccurrence(item, now)).filter(Boolean);
    const outstanding = items.filter(item => item.status !== "planned").sort((a, b) => a.at - b.at);
    const upcoming = items.filter(item => item.status === "planned").sort((a, b) => a.at - b.at);
    const next = upcoming[0] || null;
    const firstOutstanding = outstanding[0] || null;
    if (firstOutstanding && (!next || next.minutesUntil > handoverMinutes)) return { ...firstOutstanding, mode: "attention", outstanding, upcoming };
    if (next) return { ...next, mode: "upcoming", outstanding, upcoming };
    if (firstOutstanding) return { ...firstOutstanding, mode: "attention", outstanding, upcoming };
    return { candidate: null, mode: "empty", outstanding, upcoming };
  }

  function normalizedResourceUrl(value) {
    try {
      const url = new URL(String(value || "").trim());
      if (!/^https?:$/.test(url.protocol) || !url.hostname || url.username || url.password) return "";
      url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
      url.hash = "";
      [...url.searchParams.keys()].forEach(key => {
        if (/^(utm_.+|fbclid|gclid|dclid|mc_cid|mc_eid|igshid|ref_src|ref_url|_hsenc|_hsmi|mkt_tok|vero_id|si|feature|source|share|ref|_ga|trk|campaign)$/i.test(key)) url.searchParams.delete(key);
      });
      url.searchParams.sort();
      if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
      return url.href;
    } catch (_) { return ""; }
  }
  function hostnameOf(value) {
    try { return new URL(String(value)).hostname.toLowerCase().replace(/^www\./, ""); }
    catch (_) { return ""; }
  }
  function domainMatches(host, domain) { return host === domain || host.endsWith(`.${domain}`); }
  function isBlockedResource(value) {
    const host = hostnameOf(value);
    return Boolean(host && BLOCKED_DOMAINS.some(domain => domainMatches(host, domain)));
  }
  function isKnownEducationResource(value) {
    const host = hostnameOf(value);
    if (!host) return false;
    let pathname = "";
    try { pathname = new URL(String(value)).pathname.toLowerCase(); } catch (_) { return false; }
    // Large general-purpose portals only count when the URL points to their
    // recognisable education section, not unrelated news, shopping or services.
    if (domainMatches(host, "bbc.co.uk") || domainMatches(host, "bbc.com")) return /\/bitesize(?:\/|$)/.test(pathname);
    if (domainMatches(host, "gov.uk")) return /\/(education|schools|school|gcse|exams|qualifications|national-curriculum)(?:\/|$)/.test(pathname);
    return EDUCATION_DOMAINS.some(domain => domainMatches(host, domain));
  }
  function resourceRelevance(value, title = "", subject = "General", topic = "") {
    const url = normalizedResourceUrl(value);
    if (!url) return { ok: false, reason: "invalid-url", message: "Enter a valid http or https learning-resource link." };
    const host = hostnameOf(url);
    if (isBlockedResource(url)) return { ok: false, reason: "blocked-site", message: "This site is not suitable for the GCSE Resource Centre. Choose a direct learning resource instead." };
    const externalContext = `${url} ${title}`.toLowerCase();
    // Avoid accepting a random page merely because it contains broad words
    // such as "education", "school" or "learning". Use explicit study intent,
    // a curriculum reference or a topic-specific signal instead.
    const academicIntent = /\b(gcse|gcses|ks3|exam|exams|revision|specification|past paper|mark scheme|lesson|worksheet|practice questions|flashcards|study guide|tutorial|tutorials|revision quiz|exam questions|test yourself|curriculum|syllabus|textbook|course materials|learning resources|education resources)\b/i.test(externalContext);
    const topicSignal = SUBJECT_TERMS.some(term => externalContext.includes(term));
    const subjectSignal = /\b(math(?:s|ematics)?|english(?: language| literature)?|biology|chemistry|physics|history|business|geography|computer science|digital information technology|religious studies)\b/i.test(externalContext);
    if (isKnownEducationResource(url)) return { ok: true, reason: "known-education-domain", message: "Recognised learning or exam-resource provider." };
    // On an unrecognised domain, generic words such as "GCSE", "lesson" or
    // "worksheet" are not enough. Require a clear subject or topic signal too;
    // a manually selected category must not turn an unrelated page into a resource.
    if (academicIntent && (topicSignal || subjectSignal)) return { ok: true, reason: "academic-context", message: "The link or title indicates a subject-specific GCSE learning or exam resource." };
    return { ok: false, reason: "not-clearly-educational", message: `We could not identify ${host || "this site"} as a subject-specific GCSE learning resource from its link or title. Add a direct subject or topic lesson, revision page or practice resource instead.` };
  }

  function compactCourseTopic(raw, maxLength = 120) {
    const full = String(raw == null ? "" : raw).replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
    const safeLabel = full.replace(/;/g, ",");
    if (safeLabel.length <= maxLength) return { label: safeLabel, detail: full };
    const subjectMatch = safeLabel.match(/^((?:AQA\s+Literature|AQA\s+English\s+Literature|AQA\s+History|Combined Science|English Language|English Literature|Digital Information Technology|IT\s*\/\s*Digital IT|Biology|Chemistry|Physics|Maths|Mathematics|History|Business|Geography|Computer Science|Religious Studies))\s*[—–-]\s*(.+)$/i);
    const subject = subjectMatch && !/^AQA\s+/i.test(subjectMatch[1]) ? subjectMatch[1] : "";
    const body = subjectMatch ? subjectMatch[2] : safeLabel;
    let candidate = "";
    const practical = body.match(/^(Required practical\s*\d+\s*[—–:-]?\s*)(.*)$/i);
    if (practical) {
      const task = practical[2].split(/(?:;|\. |, including |, such as |, while |, then )/i)[0].trim();
      candidate = `${subject ? `${subject} — ` : ""}${practical[1].trim()}${task ? `: ${task}` : ""}`;
    } else {
      const meaningful = body.split(/(?:;|\. | — | – |, including |, such as |, while |, then )/i)
        .map(part => part.trim()).filter(part => part.length >= 4);
      const first = meaningful[0] || body;
      candidate = subject ? `${subject} — ${first}` : first;
    }
    if (candidate.length > maxLength) {
      const prefix = subject ? `${subject} — ` : "";
      const available = Math.max(12, maxLength - prefix.length - 1);
      const clipped = candidate.startsWith(prefix) ? candidate.slice(prefix.length) : candidate;
      const safe = clipped.slice(0, available);
      const boundary = safe.lastIndexOf(" ");
      candidate = `${prefix}${safe.slice(0, boundary > 18 ? boundary : safe.length).replace(/[,:;—–-]+$/, "").trim()}…`;
    }
    return { label: (candidate || safeLabel.slice(0, maxLength)).replace(/;/g, ","), detail: full };
  }


  function topicPickerDisplayState(mode, hasVerifiedMenu) {
    const specific = mode === "specific";
    const verified = hasVerifiedMenu === true;
    return Object.freeze({
      pickerVisible: specific,
      manualInputVisible: specific && !verified,
      requiresMenuSelection: specific && verified,
      manualFallback: specific && !verified
    });
  }

  function latestTopicEvidence(records) {
    const latest = new Map();
    (Array.isArray(records) ? records : []).forEach((record, index) => {
      if (!record || !["confident", "practice", "fundamentals"].includes(record.outcome)) return;
      const subject = String(record.subject || "").trim();
      const topic = String(record.topic || "").trim();
      if (!subject || !topic) return;
      const key = `${subject.toLowerCase()}|${topic.toLowerCase()}`;
      const rawStamp = record.updatedAt || record.createdAt || record.date || record.timestamp || "";
      let stamp = 0;
      if (typeof rawStamp === "number" && Number.isFinite(rawStamp)) stamp = rawStamp > 1e12 ? rawStamp : rawStamp * 1000;
      else if (rawStamp) stamp = Date.parse(rawStamp) || 0;
      // Keep input order as a deterministic fallback for old records without dates.
      const order = stamp || index + 1;
      const prior = latest.get(key);
      if (!prior || order >= prior.order) latest.set(key, { ...record, subject, topic, order });
    });
    return [...latest.values()].map(({ order, ...record }) => record);
  }

  function aggregateTopicEvidence(records) {
    const groups = new Map();
    (Array.isArray(records) ? records : []).forEach(record => {
      const subject = String(record?.subject || "").trim();
      const outcome = record?.outcome;
      if (!subject || !["confident", "practice", "fundamentals"].includes(outcome)) return;
      if (!groups.has(subject)) groups.set(subject, { subject, confident: 0, practice: 0, fundamentals: 0, total: 0 });
      const row = groups.get(subject); row[outcome] += 1; row.total += 1;
    });
    return [...groups.values()].sort((a, b) => a.subject.localeCompare(b.subject));
  }

  function practiceScoreBySubject(records) {
    const groups = new Map();
    (Array.isArray(records) ? records : []).forEach(record => {
      const subject = String(record?.subject || "").trim();
      const score = Number(record?.score), maximum = Number(record?.maxScore);
      if (!subject || !Number.isFinite(score) || !Number.isFinite(maximum) || maximum <= 0 || score < 0) return;
      if (!groups.has(subject)) groups.set(subject, { subject, score: 0, maximum: 0, topics: 0 });
      const row = groups.get(subject); row.score += Math.min(score, maximum); row.maximum += maximum; row.topics += 1;
    });
    return [...groups.values()].map(row => ({ ...row, percent: Math.round(row.score / row.maximum * 100) })).sort((a, b) => a.subject.localeCompare(b.subject));
  }

  function subjectColours(subjects) {
    const palette = ["#b58a2d", "#477b62", "#3d8290", "#7966a8", "#9a6251", "#536b83", "#927052", "#557d72", "#9a7a3e"];
    return (Array.isArray(subjects) ? subjects : []).map((item, index) => ({ ...item, colour: palette[index % palette.length] }));
  }

  return Object.freeze({
    validDate, localISO, parseTimeMinutes, nextOccurrence, pickHomepageAction,
    normalizedResourceUrl, hostnameOf, isBlockedResource, isKnownEducationResource,
    resourceRelevance, compactCourseTopic, latestTopicEvidence,
    aggregateTopicEvidence, practiceScoreBySubject, subjectColours, topicPickerDisplayState
  });
});
