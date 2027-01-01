/* GCSE ONTRACK — coordinated four-page release.
 * One additive layer for the Home handover, date-based Planner, safe session
 * history, full-day calendar support and evidence-led Progress presentation.
 * Existing localStorage keys and records remain the source of truth.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.GCOCoordinatedRelease = api;
  if (root && root.document) {
    const start = () => api.install(root);
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const MODEL_KEY = "gcoStudyPlanner_v1";
  const EVIDENCE_KEY = "gcoLearningEvidence_v1";
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const WEEKLY_SUBJECT_ROTATION = Object.freeze({
    Mon: ["Maths"], Tue: ["Biology", "Chemistry", "Physics", "Combined Science"],
    Wed: ["English Language", "English Literature"], Thu: ["History"],
    Fri: ["Business"], Sat: ["IT / Digital IT"], Sun: []
  });
  const SUBJECTS = [
    "Maths", "English Language", "English Literature", "Biology", "Chemistry",
    "Physics", "Combined Science", "History", "Business", "IT / Digital IT",
    "Geography", "Computer Science", "Religious Studies"
  ];
  const BOARDS = ["AQA", "Pearson Edexcel", "OCR", "Eduqas", "WJEC", "CCEA", "Pearson BTEC"];
  // Only expose AQA's published historic-environment sites. AQA's Autumn
  // 2026 History update has now announced the 2029 sites as well as 2027/28.
  const HISTORY_SITES = Object.freeze({
    "2027": { BA: "The Battle of Hastings", BB: "The Battle of Stirling Bridge", BC: "The Spanish Armada", BD: "The Dutch Raid on the Medway, June 1667" },
    "2028": { BA: "The White Tower", BB: "Acton Burnell Castle", BC: "Kenilworth Castle", BD: "St Paul's Cathedral" },
    "2029": { BA: "Castle Acre Priory", BB: "London around the time of Edward I", BC: "Burghley's Almshouses", BD: "Drury Lane Theatre" }
  });
  const HISTORY_PERIODS = Object.freeze({
    BA: "Norman England, c1066–c1100",
    BB: "Medieval England during the reign of Edward I, 1272–1307",
    BC: "Elizabethan England, c1568–1603",
    BD: "Restoration England, 1660–1685"
  });
  const SHAKESPEARE = ["Macbeth", "Romeo and Juliet", "The Tempest", "The Merchant of Venice", "Much Ado About Nothing", "Julius Caesar"];
  const NOVELS = ["The Strange Case of Dr Jekyll and Mr Hyde", "A Christmas Carol", "Great Expectations", "Jane Eyre", "Frankenstein", "Pride and Prejudice", "The Sign of Four"];
  const MODERN_TEXTS = ["An Inspector Calls", "Blood Brothers", "DNA", "A Taste of Honey", "Princess & The Hustler", "Leave Taking", "Lord of the Flies", "Telling Tales", "Animal Farm", "Anita and Me", "Pigeon English", "My Name Is Leon"];
  const POETRY_CLUSTERS = ["Love and Relationships", "Power and Conflict", "Worlds and Lives"];
  const BIOLOGY_REQUIRED_PRACTICALS = [
    "Required practical 1 — observe, draw and label plant and animal cells using a light microscope; include a magnification scale",
    "Required practical 2 — Biology only: investigate how antiseptics or antibiotics affect bacterial growth using agar plates and zones of inhibition",
    "Required practical 3 — investigate how salt or sugar solution concentration affects the mass of plant tissue",
    "Required practical 4 — use qualitative reagents to test for carbohydrates, lipids and proteins, including Benedict’s, iodine and Biuret tests",
    "Required practical 5 — investigate how pH affects the rate of the amylase enzyme reaction",
    "Required practical 6 — investigate how light intensity affects the rate of photosynthesis using an aquatic organism such as pondweed",
    "Required practical 7 — investigate how a chosen factor affects human reaction time",
    "Required practical 8 — Biology only: investigate how light or gravity affects newly germinated seedling growth; record lengths and labelled drawings",
    "Required practical 9 — measure the population size of a common species in a habitat and use sampling to investigate how a factor affects its distribution",
    "Required practical 10 — Biology only: investigate how temperature affects the rate of fresh-milk decay by measuring pH change"
  ];
  const CHEMISTRY_REQUIRED_PRACTICALS = [
    "Required practical 1 — prepare a pure, dry sample of a soluble salt from an insoluble oxide or carbonate",
    "Required practical 2 — Chemistry only: determine reacting volumes of a strong acid and strong alkali by titration; concentration calculations are Higher tier",
    "Required practical 3 — investigate what happens when aqueous solutions are electrolysed using inert electrodes",
    "Required practical 4 — investigate variables affecting temperature changes in reacting solutions",
    "Required practical 5 — investigate how concentration affects reaction rate using gas-volume and colour/turbidity methods",
    "Required practical 6 — use paper chromatography to separate coloured substances and calculate Rf values",
    "Required practical 7 — use chemical tests to identify ions in unknown single ionic compounds",
    "Required practical 8 — analyse and purify water samples from different sources, including pH, dissolved solids and distillation"
  ];
  const PHYSICS_REQUIRED_PRACTICALS = [
    "Required practical 1 — determine the specific heat capacity of one or more materials",
    "Required practical 2 — physics only: investigate how effective different materials are as thermal insulators",
    "Required practical 3 — use circuit diagrams to investigate factors affecting resistance, including wire length and series/parallel resistors",
    "Required practical 4 — investigate I–V characteristics of a filament lamp, diode and resistor at constant temperature",
    "Required practical 5 — determine the density of regular and irregular solids and liquids using measurements and displacement",
    "Required practical 6 — investigate the relationship between force and extension for a spring",
    "Required practical 7 — investigate how force affects acceleration at constant mass and how mass affects acceleration at constant force",
    "Required practical 8 — observe waves in a ripple tank and solid to assess apparatus for measuring frequency, wavelength and speed",
    "Required practical 9 — physics only: investigate reflection of light from different surfaces and refraction through different substances",
    "Required practical 10 — investigate how infrared radiation absorbed or emitted depends on the nature of a surface"
  ];
  const COMBINED_SCIENCE_REQUIRED_PRACTICALS = Object.freeze([
    "Required practical 1 — measure the density of regular and irregular solids and liquids using dimensions and displacement",
    "Required practical 2 — determine the specific heat capacity of one or more materials",
    "Required practical 3 — use a light microscope to observe, draw and label plant and animal cells, including a magnification scale",
    "Required practical 4 — investigate how different salt or sugar solution concentrations affect the mass of plant tissue",
    "Required practical 5 — investigate waves in a ripple tank and solid to measure frequency, wavelength and speed",
    "Required practical 6 — investigate how the nature of a surface affects infrared radiation absorbed or emitted",
    "Required practical 7 — use qualitative reagents to test for carbohydrates, lipids and proteins, including Benedict's, iodine and Biuret tests",
    "Required practical 8 — investigate how a chosen factor affects human reaction time",
    "Required practical 9 — use paper chromatography to separate coloured substances and calculate Rf values",
    "Required practical 10 — investigate how light intensity affects photosynthesis using an aquatic organism such as pondweed",
    "Required practical 11 — analyse and purify water samples from different sources, including pH, dissolved solids and distillation",
    "Required practical 12 — measure a species population in a habitat and use sampling to investigate distribution",
    "Required practical 13 — investigate the relationship between force and extension for a spring",
    "Required practical 14 — investigate the effects of changing force and mass on an object's acceleration",
    "Required practical 15 — investigate I–V characteristics of a filament lamp, diode and resistor at constant temperature",
    "Required practical 16 — investigate resistance factors, including wire length at constant temperature and resistors in series and parallel",
    "Required practical 17 — prepare a pure, dry sample of a soluble salt from an insoluble oxide or carbonate",
    "Required practical 18 — investigate variables affecting temperature changes in reactions in solution",
    "Required practical 19 — investigate how concentration affects reaction rates using gas volume and colour or turbidity methods",
    "Required practical 20 — investigate how pH affects the rate of the amylase enzyme reaction",
    "Required practical 21 — investigate electrolysis of aqueous solutions using inert electrodes"
  ]);
  // AQA Combined Science Trilogy (8464) and Synergy (8465) assess the same
  // practical activities but list them in different specification orders.
  // The array above follows Synergy; this index map produces the Trilogy order.
  const TRILOGY_PRACTICAL_ORDER = Object.freeze([2, 3, 6, 19, 9, 7, 11, 16, 20, 17, 18, 8, 10, 1, 15, 14, 0, 12, 13, 4, 5]);
  const COMBINED_SCIENCE_TRILOGY_REQUIRED_PRACTICALS = Object.freeze(
    TRILOGY_PRACTICAL_ORDER.map((index, position) => COMBINED_SCIENCE_REQUIRED_PRACTICALS[index].replace(/^Required practical \d+/, `Required practical ${position + 1}`))
  );

  const clean = (value, max = 180) => String(value == null ? "" : value).trim().slice(0, max);
  const pad = value => String(value).padStart(2, "0");
  const localISO = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const parseDate = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
    const [year, month, day] = String(value).split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  };
  const dateDay = value => { const date = parseDate(value); return date ? DAYS[date.getDay()] : ""; };
  function examDateForPurpose(purpose, value, today = localISO()) {
    if (purpose !== "exam") return "";
    const examDate = String(value || "").trim();
    if (!parseDate(examDate)) throw new Error("Choose a valid exam date before generating exam preparation.");
    if (examDate <= today) throw new Error("Choose an exam date after today to build a schedule before the exam.");
    return examDate;
  }
  const timeToMinutes = value => {
    const match = String(value || "").match(/^(\d{2}):(\d{2})$/);
    if (!match) return null;
    const hours = Number(match[1]), minutes = Number(match[2]);
    return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : null;
  };
  const minutesToTime = value => `${pad(Math.floor(value / 60))}:${pad(value % 60)}`;
  const makeId = (prefix = "session") => `${prefix}_${(typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`).replace(/-/g, "")}`;

  function setTextIfChanged(node, value) {
    if (!node || node.textContent === String(value)) return false;
    node.textContent = String(value);
    return true;
  }
  function markRequestedSessionHandled(card) {
    if (!card || !card.dataset || card.dataset.gcoRequestedSessionHandled === "true") return false;
    card.dataset.gcoRequestedSessionHandled = "true";
    return true;
  }

  function safeParse(raw) {
    if (raw == null || raw === "") return null;
    try { return JSON.parse(raw); } catch (_) { return null; }
  }
  function validModel(model) {
    return Boolean(model && typeof model === "object" && !Array.isArray(model) &&
      Array.isArray(model.sessions) && (model.subjects === undefined || Array.isArray(model.subjects)));
  }
  function readModel(storage = typeof localStorage !== "undefined" ? localStorage : null) {
    if (!storage) return null;
    const raw = storage.getItem(MODEL_KEY);
    if (raw == null) return { version: 2, subjects: [], sessions: [] };
    const parsed = safeParse(raw);
    return validModel(parsed) ? { ...parsed, subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [] } : null;
  }
  function writeModel(model, storage = typeof localStorage !== "undefined" ? localStorage : null) {
    if (!storage || !validModel(model)) return false;
    try { model.updatedAt = new Date().toISOString(); storage.setItem(MODEL_KEY, JSON.stringify(model)); return true; }
    catch (_) { return false; }
  }

  // The legacy auto-course script can write its preference property before
  // study-planner.js persists its first complete model. Recover that narrowly
  // identifiable first-run shape without overwriting other malformed or
  // unfamiliar data, and carry forward the same legacy plan/timetable sources
  // that the original planner migration reads.
  function bootstrapAutoCourseOnlyModel(storage, idFactory = makeId, now = new Date()) {
    if (!storage) return null;
    const raw = storage.getItem(MODEL_KEY);
    if (raw == null) return null;
    const stored = safeParse(raw);
    if (!stored || typeof stored !== "object" || Array.isArray(stored) || validModel(stored)) return null;
    const keys = Object.keys(stored);
    if (!Object.prototype.hasOwnProperty.call(stored, "autoCoursePlanner") ||
        keys.some(key => !["autoCoursePlanner", "updatedAt"].includes(key)) ||
        !stored.autoCoursePlanner || typeof stored.autoCoursePlanner !== "object" || Array.isArray(stored.autoCoursePlanner)) return null;

    const parseCollection = key => {
      const value = safeParse(storage.getItem(key));
      if (Array.isArray(value)) return value;
      return value && typeof value === "object" ? [value] : [];
    };
    const oldPlan = parseCollection("revisionPlan")[0] || {};
    const subjects = (Array.isArray(oldPlan.subjects) ? oldPlan.subjects : [])
      .map(name => clean(name, 60)).filter(Boolean)
      .map(name => ({ id: idFactory("subject"), name, topics: [], targetGrade: "", weeklyMinutes: null, examBoard: "" }));
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const availability = {};
    days.forEach(day => {
      const first = day === "Sat" || day === "Sun" ? "10:00" : "16:00";
      const second = day === "Sat" || day === "Sun" ? "14:00" : "19:00";
      availability[day] = { windows: [{ minutes: 0, start: first }, { minutes: 0, start: second }] };
    });
    const legacySchedule = safeParse(storage.getItem("ontrack_timetable_final"));
    const sessions = [];
    if (legacySchedule && typeof legacySchedule === "object" && !Array.isArray(legacySchedule)) {
      Object.entries(legacySchedule).forEach(([key, tasks]) => {
        const match = key.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)_(\d{2}:\d{2})$/);
        if (!match || !Array.isArray(tasks)) return;
        const startMinutes = timeToMinutes(match[2]);
        if (startMinutes === null) return;
        tasks.forEach(task => {
          const title = clean(task, 160);
          if (!title) return;
          const parts = title.split(/\s+[—–-]\s+/, 2);
          const hasSubject = parts.length === 2;
          sessions.push({
            id: idFactory("legacy"), day: match[1], date: "", startMinutes, durationMinutes: 60,
            kind: "study", subject: hasSubject ? clean(parts[0], 60) : "Imported timetable task",
            topic: hasSubject ? clean(parts[1], 120) : title, title, status: "planned", source: "legacy",
            legacyDurationEstimated: true, steps: [], createdAt: now.toISOString()
          });
        });
      });
    }
    const model = {
      ...stored,
      version: 2,
      mode: oldPlan.examDate ? "exam" : "weekly",
      examDate: clean(oldPlan.examDate, 10),
      subjects,
      sessionLength: 25,
      breakMinutes: 5,
      availability,
      sessions,
      legacyPlan: Object.keys(oldPlan).length ? oldPlan : null,
      updatedAt: now.toISOString()
    };
    try { storage.setItem(MODEL_KEY, JSON.stringify(model)); }
    catch (_) { return null; }
    return model;
  }

  function overlaps(aStart, aDuration, bStart, bDuration) {
    return aStart < bStart + bDuration && aStart + aDuration > bStart;
  }
  function findConflict(sessions, slot, exceptId = "") {
    return (Array.isArray(sessions) ? sessions : []).find(session => {
      if (!session || String(session.id) === String(exceptId)) return false;
      const sameOccurrence = session.date
        ? session.date === slot.date
        : session.day === slot.day && (!session.nextOccurrenceDate || slot.date >= session.nextOccurrenceDate);
      if (!sameOccurrence) return false;
      return overlaps(slot.startMinutes, slot.durationMinutes, Number(session.startMinutes) || 0, Number(session.durationMinutes) || 25);
    }) || null;
  }
  function validateSlots(slots, now = new Date()) {
    if (!Array.isArray(slots) || !slots.length) throw new Error("Add at least one study date and time.");
    const normalised = slots.map((slot, index) => {
      const date = String(slot.date || "");
      const parsed = parseDate(date);
      const startMinutes = timeToMinutes(slot.start);
      const durationMinutes = Number(slot.duration ?? slot.durationMinutes);
      if (!parsed) throw new Error(`Study slot ${index + 1}: choose a valid date.`);
      if (date < localISO(now)) throw new Error(`Study slot ${index + 1}: choose today or a future date.`);
      if (startMinutes === null) throw new Error(`Study slot ${index + 1}: choose a valid start time.`);
      if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 180 || durationMinutes % 5 !== 0) {
        throw new Error(`Study slot ${index + 1}: duration must be 5–180 minutes in five-minute steps.`);
      }
      if (startMinutes + durationMinutes > 1440) throw new Error(`Study slot ${index + 1}: a session cannot run past midnight.`);
      if (date === localISO(now) && startMinutes < now.getHours() * 60 + now.getMinutes()) {
        throw new Error(`Study slot ${index + 1}: that start time has already passed today.`);
      }
      return { date, day: dateDay(date), startMinutes, durationMinutes, start: slot.start || minutesToTime(startMinutes) };
    }).sort((a, b) => a.date.localeCompare(b.date) || a.startMinutes - b.startMinutes);
    for (let index = 1; index < normalised.length; index += 1) {
      const previous = normalised[index - 1], current = normalised[index];
      if (previous.date === current.date && overlaps(previous.startMinutes, previous.durationMinutes, current.startMinutes, current.durationMinutes)) {
        throw new Error(`Your selected slots overlap on ${current.date}: ${minutesToTime(previous.startMinutes)}–${minutesToTime(previous.startMinutes + previous.durationMinutes)} conflicts with ${minutesToTime(current.startMinutes)}–${minutesToTime(current.startMinutes + current.durationMinutes)}.`);
      }
    }
    return normalised;
  }
  function allocateMinutes(total, weights) {
    const count = weights.length;
    if (total < count) return Array.from({ length: count }, (_, index) => index < total ? 1 : 0);
    const raw = weights.map(weight => Math.max(1, Math.floor(total * weight)));
    let difference = total - raw.reduce((sum, value) => sum + value, 0);
    let index = 0;
    while (difference > 0) { raw[index++ % count] += 1; difference -= 1; }
    while (difference < 0) {
      const target = raw.findIndex(value => value > 1);
      if (target < 0) break;
      raw[target] -= 1; difference += 1;
    }
    return raw;
  }
  function sessionSteps(duration, topic, sessionType = "retrieval") {
    const total = Math.max(5, Number(duration) || 25);
    const focus = clean(topic, 110);
    const type = ["fundamentals", "guided-application", "exam-practice"].includes(sessionType) ? sessionType : "retrieval";
    const threeStepTasks = {
      fundamentals: [
        `Identify the definition, prerequisite or method you need for ${focus}.`,
        `Rebuild the idea from one clear explanation and a worked example.`,
        "Try a short scaffolded question, then correct the missing step."
      ],
      "guided-application": [
        `Recall the key idea or method for ${focus} without notes.`,
        `Follow a worked example, explaining why each step is used.`,
        "Complete a similar question independently, then mark and correct it."
      ],
      "exam-practice": [
        `Recall the facts, formulae or argument structure relevant to ${focus}.`,
        `Plan an answer to an exam-style question, using its command word and marks.`,
        "Complete or check the timed answer, mark it and identify one lost-mark reason."
      ],
      retrieval: [
        `Retrieve the key knowledge for ${focus} without notes.`,
        `Explain the main idea or method for ${focus} from memory.`,
        "Check the explanation, correct gaps and record what needs another look."
      ]
    };
    const fourStepTasks = {
      fundamentals: [
        `Identify the prerequisite knowledge or definition you need for ${focus}.`,
        `Relearn the core idea using a clear explanation and one worked example.`,
        `Complete scaffolded questions on ${focus}, then attempt one without prompts.`,
        "Mark each attempt, write the missing step and record the correction to revisit."
      ],
      "guided-application": [
        `Retrieve the key idea or method for ${focus} without notes.`,
        `Study a worked example and explain why each step or method is appropriate.`,
        `Complete independent exam-style questions or a practical task on ${focus}.`,
        "Mark the work, correct errors and record any remaining misconception."
      ],
      "exam-practice": [
        `Recall the facts, formulae or argument structure relevant to ${focus}.`,
        `Read the command word and marks; plan a focused response to ${focus}.`,
        `Complete a timed exam-style question on ${focus} without notes.`,
        "Mark against the mark scheme, identify lost marks and redo the weakest part."
      ],
      retrieval: [
        `Retrieve the key knowledge for ${focus} without notes.`,
        `Review only the gaps and explain the essential ideas for ${focus}.`,
        `Apply the knowledge to exam-style questions or a practical task on ${focus}.`,
        "Mark the work, correct errors and record the next improvement."
      ]
    };
    if (total < 15) {
      const parts = allocateMinutes(total, [0.2, 0.5, 0.3]);
      return threeStepTasks[type].map((task, index) => `${parts[index]} min — ${task}`);
    }
    if (total < 25) {
      const parts = allocateMinutes(total, [0.2, 0.5, 0.3]);
      return threeStepTasks[type].map((task, index) => `${parts[index]} min — ${task}`);
    }
    const parts = allocateMinutes(total, [0.18, 0.27, 0.35, 0.2]);
    return fourStepTasks[type].map((task, index) => `${parts[index]} min — ${task}`);
  }

  function evidencePriority(records, subject, topics, today = localISO()) {
    const relevant = (Array.isArray(records) ? records : []).filter(item =>
      item && String(item.subject || "").toLowerCase() === String(subject).toLowerCase() &&
      topics.some(topic => String(item.topic || "").toLowerCase() === String(topic).toLowerCase())
    ).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    if (!relevant.length) return 0;
    const latest = relevant[0];
    let score = latest.outcome === "fundamentals" ? 7 : latest.outcome === "practice" ? 4 : 1;
    if (latest.nextReview && latest.nextReview <= today) score += 2;
    const scored = relevant.filter(item => item.score !== null && item.score !== undefined && item.score !== "" && item.maxScore !== null && item.maxScore !== undefined && item.maxScore !== "" && Number.isFinite(Number(item.score)) && Number.isFinite(Number(item.maxScore)) && Number(item.maxScore) > 0 && Number(item.score) >= 0 && Number(item.score) <= Number(item.maxScore)).slice(0, 3);
    if (scored.length >= 2) {
      const average = scored.reduce((sum, item) => sum + Number(item.score) / Number(item.maxScore) * 100, 0) / scored.length;
      if (average < 50) score += 3;
      else if (average < 75) score += 2;
    } else if (scored.length === 1) score += 1;
    return score;
  }

  function rankTopicsByEvidence(records, subject, topics, today = localISO(), activity = []) {
    return topics.map((topic, index) => {
      const relevant = (Array.isArray(records) ? records : []).filter(item => item &&
        String(item.subject || "").toLowerCase() === String(subject).toLowerCase() &&
        String(item.topic || "").toLowerCase() === String(topic).toLowerCase())
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      let priority = 0;
      if (relevant.length) {
        const latest = relevant[0];
        priority = latest.outcome === "fundamentals" ? 7 : latest.outcome === "practice" ? 4 : 1;
        if (latest.nextReview && latest.nextReview <= today) priority += 2;
        const scored = relevant.filter(item => item.score !== null && item.score !== undefined && item.score !== "" &&
          item.maxScore !== null && item.maxScore !== undefined && item.maxScore !== "" &&
          Number.isFinite(Number(item.score)) && Number.isFinite(Number(item.maxScore)) &&
          Number(item.maxScore) > 0 && Number(item.score) >= 0 && Number(item.score) <= Number(item.maxScore)).slice(0, 3);
        if (scored.length) {
          const average = scored.reduce((sum, item) => sum + Number(item.score) / Number(item.maxScore) * 100, 0) / scored.length;
          // Repeated mark evidence carries more weight than a subjective label.
          if (average < 50) priority += 5;
          else if (average < 75) priority += 3;
          else priority += 1;
        }
      }
      // Actual focus activity influences rotation, but never outranks a recorded
      // fundamentals gap, a due review or repeated weak practice evidence.
      const dates = (Array.isArray(activity) ? activity : []).filter(item => item &&
        String(item.subject || "").toLowerCase() === String(subject).toLowerCase() &&
        String(item.topic || "").toLowerCase() === String(topic).toLowerCase())
        .flatMap(item => Object.entries(item.dailySeconds || {}).filter(([, seconds]) => Number(seconds) > 0).map(([date]) => date))
        .filter(date => parseDate(date));
      if (dates.length) {
        const latestDate = dates.sort().at(-1);
        const daysSince = Math.max(0, Math.floor((parseDate(today) - parseDate(latestDate)) / 86400000));
        priority += daysSince <= 2 ? -3 : daysSince <= 6 ? -1 : daysSince <= 13 ? 1 : 2;
      }
      return { topic, index, priority };
    }).sort((a, b) => b.priority - a.priority || a.index - b.index).map(item => item.topic);
  }

  function weeklySubjectForSlot(day, subjects, cursors = {}) {
    const courseByName = new Map((Array.isArray(subjects) ? subjects : [])
      .filter(item => item && item.name)
      .map(item => [String(item.name).toLowerCase(), item]));
    const choices = WEEKLY_SUBJECT_ROTATION[day] || [];
    if (!choices.length) throw new Error("Sunday is your rest day. Leave it free, or turn off the weekly subject rotation to plan a one-off session.");
    const matches = choices.map(name => courseByName.get(name.toLowerCase())).filter(Boolean);
    if (!matches.length) {
      const dayName = ({Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday"})[day] || day;
      throw new Error(`${dayName} is reserved for ${choices.join(" / ")} in your weekly rotation. Select a matching course or turn off the rotation for this plan.`);
    }
    if (day === "Tue" && matches.length > 1) {
      const sequence = ["Biology", "Chemistry", "Physics"].map(name => courseByName.get(name.toLowerCase())).filter(Boolean);
      if (sequence.length) {
        const index = Math.max(0, Number(cursors.__weeklyScienceIndex) || 0);
        cursors.__weeklyScienceIndex = index + 1;
        return sequence[index % sequence.length];
      }
    }
    if (day === "Wed" && matches.length > 1) {
      const index = Math.max(0, Number(cursors.__weeklyEnglishIndex) || 0);
      cursors.__weeklyEnglishIndex = index + 1;
      return matches[index % matches.length];
    }
    return matches[0];
  }

  function parseSpecificTopicEntries(value, subjectName = "Subject") {
    const rawTopics = String(value == null ? "" : value)
      .split(/[;\n]+/)
      .map(item => item.replace(/[\r\n]+/g, " ").trim())
      .filter(Boolean);
    if (!rawTopics.length) throw new Error(`${subjectName}: add at least one specific topic.`);
    const invalid = rawTopics.find(item => item.length < 2 || item.length > 120 || /[<>\u0000-\u001f]/.test(item));
    if (invalid) throw new Error(`${subjectName}: topics must be 2–120 characters and cannot contain markup or control characters. Long entries are not shortened automatically.`);
    const normalized = rawTopics.map(item => item.toLocaleLowerCase());
    if (new Set(normalized).size !== rawTopics.length) throw new Error(`${subjectName}: remove duplicate topics.`);
    return rawTopics;
  }

  function compactCourseTopicEntries(rawTopics, maxLength = 120) {
    let core = typeof window !== "undefined" ? window.GCOFeedbackRefinementCore : null;
    if (!core && typeof require === "function") {
      try { core = require("./ontrack-feedback-refinement-core.js"); } catch (_) { core = null; }
    }
    const counts = new Map();
    return (Array.isArray(rawTopics) ? rawTopics : []).map(raw => {
      const full = String(raw == null ? "" : raw).replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
      const baseEntry = core?.compactCourseTopic ? core.compactCourseTopic(full, maxLength) : {
        label: full.length <= maxLength ? full : `${full.slice(0, Math.max(1, maxLength - 1)).replace(/\s+\S*$/, "").replace(/[,:;—–-]+$/, "").trim()}…`,
        detail: full
      };
      const base = String(baseEntry.label || "").replace(/;/g, ",").trim();
      const key = base.toLocaleLowerCase();
      const count = (counts.get(key) || 0) + 1;
      counts.set(key, count);
      if (count === 1) return { label: base, detail: baseEntry.detail || full };
      const suffix = ` · ${count}`;
      return { label: `${base.slice(0, Math.max(1, maxLength - suffix.length))}${suffix}`, detail: baseEntry.detail || full };
    }).filter(item => item.label.length >= 2 && item.label.length <= maxLength);
  }

  function historyEnvironmentTopics(year, site) {
    const options = HISTORY_SITES[String(year)];
    if (!options || !site) return [];
    const selected = Object.entries(options).find(([, value]) => value === site);
    if (!selected) return [];
    const [depthOption] = selected;
    const period = HISTORY_PERIODS[depthOption];
    const prefix = `AQA History historic environment ${year} — ${site}`;
    return [
      `${prefix}: locate the site and explain its geographical setting and relationship to its surroundings`,
      `${prefix}: explain the site's original purpose, function and how its use developed during ${period}`,
      `${prefix}: identify key structural features and explain what they reveal about ${period}`,
      `${prefix}: identify people connected with the site, including designers, originators and occupants`,
      `${prefix}: analyse design features and what they reveal about the culture, values, beliefs and fashions of ${period}`,
      `${prefix}: connect the site to important events and developments in ${period}`,
      `${prefix}: explain how the site represents ${period} and what changed or stayed the same over time`,
      `${prefix}: practise a supported judgement using change, continuity, causation or consequence`
    ];
  }

  function requiredPracticalsFor(subject, board, prefs = {}) {
    if (board !== "AQA") return [];
    if (subject === "Biology") return BIOLOGY_REQUIRED_PRACTICALS;
    if (subject === "Chemistry") return CHEMISTRY_REQUIRED_PRACTICALS;
    if (subject === "Physics") return PHYSICS_REQUIRED_PRACTICALS;
    if (subject === "Combined Science" && String(prefs.combinedScienceVariant || "") === "8464") return COMBINED_SCIENCE_TRILOGY_REQUIRED_PRACTICALS;
    if (subject === "Combined Science" && String(prefs.combinedScienceVariant || "") === "8465") return COMBINED_SCIENCE_REQUIRED_PRACTICALS;
    return [];
  }

  function preparePlanSessions(options = {}) {
    const now = options.now instanceof Date ? options.now : new Date();
    const slots = validateSlots(options.slots, now);
    const subjects = (Array.isArray(options.subjects) ? options.subjects : []).filter(subject =>
      subject && clean(subject.name, 60) && Array.isArray(subject.topics) && subject.topics.length
    );
    if (!subjects.length) throw new Error("Choose at least one subject and provide topics or a mapped course.");
    if (options.mode === "exam") {
      const missing = subjects.find(subject => !parseDate(subject.examDate));
      if (missing) throw new Error(`Add the exam date for ${missing.name} before generating an exam-preparation plan.`);
      const invalidDate = subjects.find(subject => subject.examDate <= localISO(now));
      if (invalidDate) throw new Error(`${invalidDate.name}: choose an exam date after today so the plan can be scheduled before it.`);
    }
    const allTopics = new Set();
    subjects.forEach(subject => {
      const rawTopics = subject.topics.map(topic => String(topic == null ? "" : topic).trim());
      if (rawTopics.some(topic => topic.length < 2 || topic.length > 120 || /[<>\u0000-\u001f]/.test(topic))) {
        throw new Error(`${subject.name}: topics must be 2–120 characters and cannot contain markup or control characters. Long entries are not shortened automatically.`);
      }
      const unique = new Set(rawTopics.map(topic => topic.toLocaleLowerCase()));
      if (unique.size !== rawTopics.length) throw new Error(`${subject.name}: remove duplicate topics.`);
      rawTopics.forEach(topic => allTopics.add(`${subject.name.toLowerCase()}\u0000${topic.toLowerCase()}`));
    });
    const records = Array.isArray(options.evidence) ? options.evidence : [];
    const ordered = subjects.map(subject => ({ ...subject, priority: evidencePriority(records, subject.name, subject.topics, localISO(now)) }))
      .sort((a, b) => {
        const aExam = a.examDate || "9999-12-31", bExam = b.examDate || "9999-12-31";
        return aExam.localeCompare(bExam) || b.priority - a.priority || a.name.localeCompare(b.name);
      });
    const cursors = { ...(options.cursors || {}) };
    const assignedCounts = Object.fromEntries(ordered.map(subject => [subject.name, 0]));
    const generated = slots.map((slot, index) => {
      const eligible = ordered.filter(subject => !subject.examDate || subject.examDate > slot.date);
      const pool = eligible.length ? eligible : ordered;
      // The weekly rotation defines which course belongs to this weekday.
      // Exam eligibility is checked after that assignment so an expired
      // course reports its own deadline instead of a misleading missing-course error.
      const subject = options.weeklyRotation
        ? weeklySubjectForSlot(slot.day, ordered, cursors)
        : pool[index % pool.length];
      if (subject.examDate && subject.examDate <= slot.date) {
        throw new Error(`${subject.name}: ${slot.date} is on or after the saved exam date (${subject.examDate}). Choose an earlier study slot.`);
      }
      // Keep the weekday/course rotation intact, while using topic-level
      // evidence to decide what that course should revisit next. Low marks,
      // fundamentals gaps and due reviews outrank secure or unrecorded work.
      const rankedTopics = rankTopicsByEvidence(records, subject.name, subject.topics, localISO(now), options.activity || []);
      const used = Number(cursors[subject.name]) || 0;
      const topic = rankedTopics[used % rankedTopics.length];
      cursors[subject.name] = (used + 1) % rankedTopics.length;
      assignedCounts[subject.name] += 1;
      const latestEvidence = records.filter(item => item && String(item.subject || "").toLowerCase() === subject.name.toLowerCase() && String(item.topic || "").toLowerCase() === String(topic).toLowerCase())
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];
      const sessionType = options.mode === "exam" ? "exam-practice" : latestEvidence?.outcome === "fundamentals" ? "fundamentals" : latestEvidence?.outcome === "practice" ? "guided-application" : "retrieval";
      return {
        id: (typeof options.idFactory === "function" ? options.idFactory(index) : makeId("gco")),
        day: slot.day, date: slot.date, startMinutes: slot.startMinutes, durationMinutes: slot.durationMinutes,
        kind: "study", subject: subject.name, examBoard: subject.examBoard || "", topic,
        qualification: subject.qualification || "", qualificationCode: subject.qualificationCode || "", tier: subject.tier || "",
        title: `${subject.name} — ${topic}`, status: "planned", source: "generated", plannerVersion: 2,
        sessionType, examDate: subject.examDate || "", steps: sessionSteps(slot.durationMinutes, topic, sessionType),
        createdAt: now.toISOString(), completedAt: ""
      };
    });
    const existing = Array.isArray(options.existingSessions) ? options.existingSessions : [];
    for (const session of generated) {
      const conflict = findConflict(existing, session) || findConflict(generated.filter(item => item.id !== session.id && item.date === session.date), session);
      if (conflict) {
        const name = conflict.title || `${conflict.subject || "Existing block"} — ${conflict.topic || "Scheduled session"}`;
        throw new Error(`Time conflict on ${session.date}: ${name} occupies ${minutesToTime(conflict.startMinutes)}–${minutesToTime((Number(conflict.startMinutes) || 0) + (Number(conflict.durationMinutes) || 25))}. Nothing has been added.`);
      }
    }
    return { sessions: generated, cursors, slots, subjects: ordered, assignedCounts };
  }

  // Generate each selected subject from its own topic mode, purpose and date slots.
  // Existing and already-generated sessions are included in each subsequent pass,
  // so clashes are detected across subject tabs before anything is saved.
  function prepareSubjectPlans(options = {}) {
    const now = options.now instanceof Date ? options.now : new Date();
    const subjectPlans = Array.isArray(options.subjectPlans) ? options.subjectPlans : [];
    const existingSessions = Array.isArray(options.existingSessions) ? options.existingSessions : [];
    const evidence = Array.isArray(options.evidence) ? options.evidence : [];
    const activity = Array.isArray(options.activity) ? options.activity : [];
    const cursors = { ...(options.cursors || {}) };
    const sessions = [];
    const subjects = [];

    for (let index = 0; index < subjectPlans.length; index += 1) {
      const entry = subjectPlans[index] || {};
      const subject = entry.subject;
      const name = clean(subject?.name, 60);
      if (!name) throw new Error(`Subject ${index + 1}: choose a valid subject.`);
      if (!Array.isArray(entry.slots) || entry.slots.length === 0) {
        const error = new Error("Add at least one study date and time for this subject.");
        error.subject = name;
        throw error;
      }
      try {
        const plan = preparePlanSessions({
          subjects: [subject],
          slots: entry.slots,
          existingSessions: [...existingSessions, ...sessions],
          evidence,
          activity,
          cursors,
          mode: entry.purpose === "exam" ? "exam" : "weekly",
          weeklyRotation: false,
          now,
          idFactory: typeof options.idFactory === "function"
            ? slotIndex => options.idFactory(name, slotIndex)
            : undefined
        });
        sessions.push(...plan.sessions);
        Object.assign(cursors, plan.cursors);
        subjects.push(subject);
      } catch (cause) {
        const error = new Error(cause?.message || `Could not plan ${name}.`);
        error.subject = name;
        error.cause = cause;
        throw error;
      }
    }
    if (!sessions.length) throw new Error("Add at least one study slot across your selected subjects.");
    return { sessions, cursors, subjects };
  }

  function addISODateDays(value, amount) {
    const date = parseDate(value);
    if (!date) return "";
    date.setDate(date.getDate() + amount);
    return localISO(date);
  }
  function nextWeeklyOccurrenceDate(session, anchor = new Date()) {
    const target = DAYS.indexOf(session?.day);
    if (target < 0) return "";
    const start = Math.max(0, Math.min(1439, Number(session.startMinutes) || 0));
    let offset = (target - anchor.getDay() + 7) % 7;
    if (offset === 0 && start < anchor.getHours() * 60 + anchor.getMinutes()) offset = 7;
    const date = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + offset);
    return localISO(date);
  }
  function getHomeCandidates(sessions, now = new Date()) {
    const upcoming = [], outstanding = [];
    (Array.isArray(sessions) ? sessions : []).forEach(session => {
      if (!session || session.kind === "break" || session.status === "completed") return;
      const status = session.status || "planned";
      let date = session.date ? parseDate(session.date) : null;
      if (!date && session.day && DAYS.includes(session.day)) {
        if (status === "missed") {
          const stamp = new Date(session.statusChangedAt || "");
          const anchor = Number.isNaN(stamp.getTime()) ? now : stamp;
          let daysAgo = (anchor.getDay() - DAYS.indexOf(session.day) + 7) % 7;
          const anchorMinutes = anchor.getHours() * 60 + anchor.getMinutes();
          if (daysAgo === 0 && Number(session.startMinutes) >= anchorMinutes) daysAgo = 7;
          date = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - daysAgo);
        } else {
          // A recurring template carries the next unclosed occurrence. Once
          // that occurrence passes, it stays overdue until dealt with; after
          // completion/missing, splitWeeklySession advances it by seven days.
          date = parseDate(session.nextOccurrenceDate) || parseDate(nextWeeklyOccurrenceDate(session, now));
        }
      }
      if (!date) return;
      const start = Math.max(0, Math.min(1439, Number(session.startMinutes) || 0));
      const when = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(start / 60), start % 60);
      const mins = Math.ceil((when.getTime() - now.getTime()) / 60000);
      if (status === "missed" || (status === "planned" && mins < 0)) {
        if (mins <= 0) outstanding.push({ session, date, start, when, mins, status: status === "missed" ? "missed" : "overdue" });
      } else if (status === "planned" && mins >= 0) {
        upcoming.push({ session, date, start, when, mins, status: "planned" });
      }
    });
    outstanding.sort((a, b) => a.when - b.when);
    upcoming.sort((a, b) => a.when - b.when);
    return { outstanding, upcoming };
  }
  function chooseHomeAction(sessions, now = new Date()) {
    const lists = getHomeCandidates(sessions, now);
    const next = lists.upcoming[0] || null;
    const firstOutstanding = lists.outstanding[0] || null;
    // Missed/overdue work stays in the lead until 30 minutes before the next
    // planned session. The separate Needs Attention section retains the full list.
    if (firstOutstanding && (!next || next.mins > 30)) return { ...firstOutstanding, mode: "attention" };
    if (next) return { ...next, mode: "upcoming" };
    if (firstOutstanding) return { ...firstOutstanding, mode: "attention" };
    return null;
  }

  function sessionsForHomeWeek(sessions, now = new Date()) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start); end.setDate(end.getDate() + 7);
    const inWeek = value => {
      const date = parseDate(value);
      return Boolean(date && date >= start && date < end);
    };
    return (Array.isArray(sessions) ? sessions : []).filter(session => {
      if (!session || session.kind === "break") return false;
      if (session.date) return inWeek(session.date);
      if (session.status === "planned") {
        const occurrence = session.nextOccurrenceDate || nextWeeklyOccurrenceDate(session, now);
        return inWeek(occurrence);
      }
      if (session.status === "completed" && session.completedAt) {
        const completed = new Date(session.completedAt);
        return !Number.isNaN(completed.getTime()) && completed >= start && completed < end;
      }
      if (session.status === "missed" && session.statusChangedAt) {
        const marked = new Date(session.statusChangedAt);
        return !Number.isNaN(marked.getTime()) && marked >= start && marked < end;
      }
      return false;
    });
  }

  function occurrenceForWeeklySession(session, action, now = new Date()) {
    if (!session || session.date || !DAYS.includes(session.day)) return null;
    let scheduledDate = parseDate(session.nextOccurrenceDate);
    if (!scheduledDate) {
      if (action === "completed") scheduledDate = parseDate(localISO(now));
      else {
        const target = DAYS.indexOf(session.day);
        let daysAgo = (now.getDay() - target + 7) % 7;
        if (daysAgo === 0 && Number(session.startMinutes) >= now.getHours() * 60 + now.getMinutes()) {
          return { error: "This session has not started yet. Mark it missed after its scheduled time." };
        }
        scheduledDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
      }
    }
    const start = Math.max(0, Math.min(1439, Number(session.startMinutes) || 0));
    const scheduled = new Date(scheduledDate.getFullYear(), scheduledDate.getMonth(), scheduledDate.getDate(), Math.floor(start / 60), start % 60);
    if (action === "missed" && scheduled.getTime() > now.getTime()) {
      return { error: "This session has not started yet. Mark it missed after its scheduled time." };
    }
    // Completion is recorded on the actual day, even when a weekly session is
    // completed early. Keep its scheduled occurrence separately for recurrence.
    const occurrenceDate = action === "completed" ? parseDate(localISO(now)) : scheduledDate;
    return {
      date: localISO(occurrenceDate),
      scheduledDate: localISO(scheduledDate),
      day: DAYS[occurrenceDate.getDay()]
    };
  }
  function nextTemplateOccurrenceDate(session, fulfilledDate, now = new Date()) {
    const afterFulfilled = addISODateDays(fulfilledDate, 7);
    const nextFromNow = nextWeeklyOccurrenceDate(session, now);
    if (!afterFulfilled) return nextFromNow;
    return afterFulfilled > nextFromNow ? afterFulfilled : nextFromNow;
  }
  function splitWeeklySession(model, sessionId, status, now = new Date(), idFactory = makeId) {
    const session = model.sessions.find(item => String(item.id) === String(sessionId));
    if (!session || session.date || session.status !== "planned" || !["completed", "missed"].includes(status)) return { ok: false, reason: "not-weekly-planned" };
    const occurrence = occurrenceForWeeklySession(session, status, now);
    if (!occurrence || occurrence.error) return { ok: false, reason: occurrence?.error || "invalid-weekly-occurrence" };
    const nowISO = now.toISOString();
    const parentId = session.recurrenceParentId || session.id;
    const scheduledDay = session.day;
    const template = {
      ...session, id: idFactory("recurring"), day: scheduledDay, date: "", status: "planned", completedAt: "", statusChangedAt: "",
      nextOccurrenceDate: nextTemplateOccurrenceDate({ ...session, day: scheduledDay }, occurrence.scheduledDate || occurrence.date, now),
      recurrenceParentId: parentId, recurrenceTemplate: true, createdAt: nowISO
    };
    session.date = occurrence.date;
    session.day = occurrence.day;
    session.status = status;
    session.completedAt = status === "completed" ? nowISO : "";
    session.statusChangedAt = nowISO;
    session.recurrenceParentId = parentId;
    session.weeklyOccurrence = true;
    session.scheduledDay = scheduledDay;
    model.sessions.push(template);
    return { ok: true, occurrence: session, template };
  }
  function isFuturePlannedOccurrence(session, nowOrDate = new Date()) {
    const now = nowOrDate instanceof Date ? nowOrDate : null;
    const today = now ? localISO(now) : String(nowOrDate || localISO());
    const nowMinutes = now ? now.getHours() * 60 + now.getMinutes() : -1;
    const occurrenceDate = session?.date || session?.nextOccurrenceDate || "";
    if (!occurrenceDate) return true; // An undated legacy template is treated as future until migrated.
    const parsed = parseDate(occurrenceDate);
    if (!parsed) return false; // A malformed explicit date is protected from bulk cleanup.
    const date = localISO(parsed);
    if (date > today) return true;
    if (date < today) return false;
    return nowMinutes < 0 || Number(session.startMinutes || 0) >= nowMinutes;
  }
  function resourceLinkedSessionIds(storage = typeof localStorage !== "undefined" ? localStorage : null, sessions = []) {
    try {
      const raw = storage?.getItem("resources");
      const resources = raw == null ? [] : JSON.parse(raw);
      if (!Array.isArray(resources)) return null;
      const linked = new Set(resources.flatMap(resource =>
        resource && Array.isArray(resource.linkedSessionIds)
          ? resource.linkedSessionIds.map(value => String(value || "")).filter(Boolean)
          : []
      ));
      // A rescheduled session inherits its original resource associations.
      // Resolve those links to the new ID as well, so clearing or deleting the
      // replacement cannot silently orphan a saved resource.
      (Array.isArray(sessions) ? sessions : []).forEach(session => {
        if (!session || !session.id) return;
        const lineage = [session.rescheduledFromId,
          ...(Array.isArray(session.rescheduledFromIds) ? session.rescheduledFromIds : [])]
          .map(value => String(value || "")).filter(Boolean);
        if (lineage.some(id => linked.has(id))) linked.add(String(session.id));
      });
      return linked;
    } catch (_) {
      // An unreadable library means link protection cannot be established.
      // Return null so destructive session operations fail closed.
      return null;
    }
  }
  function subjectScopeSet(subjectNames) {
    if (!Array.isArray(subjectNames)) return null;
    return new Set(subjectNames.map(name => String(name || "").trim().toLowerCase()).filter(Boolean));
  }
  function isWithinSubjectScope(session, scope) {
    return !scope || scope.has(String(session?.subject || "").trim().toLowerCase());
  }
  function removableGeneratedSessions(sessions, nowOrDate = new Date(), protectedIds = [], subjectNames = null) {
    if (protectedIds === null) return [];
    const protectedSet = protectedIds instanceof Set ? protectedIds : new Set(protectedIds || []);
    const scope = subjectScopeSet(subjectNames);
    return (Array.isArray(sessions) ? sessions : []).filter(session =>
      session && session.source === "generated" && session.status === "planned" &&
      isWithinSubjectScope(session, scope) && !protectedSet.has(String(session.id)) &&
      isFuturePlannedOccurrence(session, nowOrDate)
    );
  }
  function countProtectedGeneratedSessions(sessions, nowOrDate = new Date(), protectedIds = [], subjectNames = null) {
    // A null ID set means the Resource Centre could not be read. Report no
    // calculated count and leave destructive operations disabled by the caller.
    if (protectedIds === null) return 0;
    const protectedSet = protectedIds instanceof Set ? protectedIds : new Set(protectedIds || []);
    const scope = subjectScopeSet(subjectNames);
    return (Array.isArray(sessions) ? sessions : []).filter(session =>
      session && session.source === "generated" && session.status === "planned" &&
      isWithinSubjectScope(session, scope) && isFuturePlannedOccurrence(session, nowOrDate) &&
      protectedSet.has(String(session.id))
    ).length;
  }
  function removablePlannedSessions(sessions, nowOrDate = new Date(), protectedIds = []) {
    if (protectedIds === null) return [];
    const protectedSet = protectedIds instanceof Set ? protectedIds : new Set(protectedIds || []);
    return (Array.isArray(sessions) ? sessions : []).filter(session =>
      session && session.status === "planned" && !protectedSet.has(String(session.id)) &&
      isFuturePlannedOccurrence(session, nowOrDate)
    );
  }

  function mostRecentWeeklyOccurrence(session, anchor = new Date()) {
    const scheduledDay = DAYS.indexOf(session?.day);
    if (scheduledDay < 0) return null;
    let daysAgo = (anchor.getDay() - scheduledDay + 7) % 7;
    const anchorMinutes = anchor.getHours() * 60 + anchor.getMinutes();
    if (daysAgo === 0 && Number(session.startMinutes || 0) >= anchorMinutes) daysAgo = 7;
    const date = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - daysAgo);
    return { date: localISO(date), day: DAYS[date.getDay()], scheduledDay: session.day };
  }

  function migrateLegacyWeeklyHistory(model, now = new Date(), idFactory = makeId) {
    if (!model || !Array.isArray(model.sessions)) return { changed: false, migrated: 0 };
    const templates = [];
    let migrated = 0;
    let scheduledTemplatesUpdated = 0;
    model.sessions.forEach(session => {
      if (!session || session.date || !DAYS.includes(session.day)) return;
      if (session.status === "planned") {
        if (!parseDate(session.nextOccurrenceDate)) {
          session.nextOccurrenceDate = nextWeeklyOccurrenceDate(session, now);
          scheduledTemplatesUpdated += 1;
        }
        return;
      }
      if (!["completed", "missed"].includes(session.status)) return;
      const scheduledDay = session.day;
      let occurrence = null;
      if (session.status === "completed" && session.completedAt) {
        const completedAt = new Date(session.completedAt);
        if (!Number.isNaN(completedAt.getTime()) && completedAt <= now) {
          occurrence = { date: localISO(completedAt), day: DAYS[completedAt.getDay()], scheduledDay };
        }
      }
      if (!occurrence && session.status === "missed" && session.statusChangedAt) {
        const markedAt = new Date(session.statusChangedAt);
        if (!Number.isNaN(markedAt.getTime()) && markedAt <= now) occurrence = mostRecentWeeklyOccurrence(session, markedAt);
      }
      if (!occurrence) occurrence = mostRecentWeeklyOccurrence(session, now);
      if (!occurrence) return;
      const parentId = session.recurrenceParentId || session.id;
      const template = {
        ...session,
        id: idFactory("recurring"),
        day: scheduledDay,
        date: "",
        status: "planned",
        completedAt: "",
        statusChangedAt: "",
        nextOccurrenceDate: nextTemplateOccurrenceDate({ ...session, day: scheduledDay }, occurrence.date, now),
        recurrenceParentId: parentId,
        recurrenceTemplate: true,
        weeklyOccurrence: false,
        createdAt: now.toISOString()
      };
      session.date = occurrence.date;
      session.day = occurrence.day;
      session.scheduledDay = scheduledDay;
      delete session.nextOccurrenceDate;
      session.weeklyOccurrence = true;
      session.recurrenceParentId = parentId;
      templates.push(template);
      migrated += 1;
    });
    if (templates.length) model.sessions.push(...templates);
    return { changed: migrated > 0 || scheduledTemplatesUpdated > 0, migrated, scheduledTemplatesUpdated };
  }

  function findWeeklyConflict(sessions, day, startMinutes, durationMinutes, exceptId = "", today = localISO(), firstOccurrenceDate = today) {
    return (Array.isArray(sessions) ? sessions : []).find(session => {
      if (!session || String(session.id) === String(exceptId)) return false;
      if (session.date) {
        // A dated one-off only conflicts when it falls on or after the first
        // occurrence of the edited weekly template.
        if (session.date < firstOccurrenceDate || session.date < today || dateDay(session.date) !== day) return false;
      } else if (session.day !== day) return false;
      return overlaps(startMinutes, durationMinutes, Number(session.startMinutes) || 0, Number(session.durationMinutes) || 25);
    }) || null;
  }

  function prepareSessionEdit(options = {}) {
    const now = options.now instanceof Date ? options.now : new Date();
    const sessions = Array.isArray(options.sessions) ? options.sessions : [];
    const index = sessions.findIndex(item => item && String(item.id) === String(options.sessionId));
    if (index < 0) return { ok: false, reason: "session-not-found" };
    const current = sessions[index];
    if (current.status === "completed") return { ok: false, reason: "completed-session" };
    const startMinutes = Number(options.startMinutes);
    const durationMinutes = Number(options.durationMinutes);
    if (!Number.isInteger(startMinutes) || startMinutes < 0 || startMinutes > 1439 ||
        !Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 240 ||
        startMinutes + durationMinutes > 1440) return { ok: false, reason: "invalid-time-or-duration" };
    const subject = clean(options.subject ?? current.subject, 60);
    const topic = clean(options.topic ?? current.topic, 120);
    if (current.kind !== "break" && (!subject || topic.length < 2)) return { ok: false, reason: "missing-subject-or-topic" };
    let targetDay = "", targetDate = "";
    if (current.date) {
      targetDate = String(options.date || current.date);
      const parsed = parseDate(targetDate);
      if (!parsed) return { ok: false, reason: "invalid-date" };
      if (targetDate < localISO(now)) return { ok: false, reason: "past-date" };
      if (targetDate === localISO(now) && startMinutes < now.getHours() * 60 + now.getMinutes()) return { ok: false, reason: "past-time" };
      targetDay = DAYS[parsed.getDay()];
      if (current.status === "missed" && targetDate === current.date &&
          overlaps(startMinutes, durationMinutes, Number(current.startMinutes) || 0, Number(current.durationMinutes) || 25)) {
        return { ok: false, reason: "overlaps-missed-history" };
      }
      const conflict = findConflict(sessions, { date: targetDate, day: targetDay, startMinutes, durationMinutes }, current.id);
      if (conflict) return { ok: false, reason: "conflict", conflict };
    } else {
      targetDay = String(options.day || current.day);
      if (!DAYS.includes(targetDay)) return { ok: false, reason: "invalid-day" };
      const firstOccurrenceDate = nextWeeklyOccurrenceDate({ ...current, day: targetDay, startMinutes }, now);
      const conflict = findWeeklyConflict(sessions, targetDay, startMinutes, durationMinutes, current.id, localISO(now), firstOccurrenceDate);
      if (conflict) return { ok: false, reason: "conflict", conflict };
    }
    const updated = {
      ...current,
      day: targetDay,
      date: targetDate,
      startMinutes,
      durationMinutes,
      subject: current.kind === "break" ? "" : subject,
      topic: current.kind === "break" ? (topic || "Short break") : topic,
      title: current.kind === "break" ? (topic || "Break / rest") : `${subject} — ${topic}`,
      steps: current.kind === "break" ? [] : sessionSteps(durationMinutes, topic, "retrieval"),
      status: "planned",
      completedAt: "",
      statusChangedAt: "",
      updatedAt: now.toISOString()
    };
    if (!updated.date) {
      updated.nextOccurrenceDate = nextWeeklyOccurrenceDate(updated, now);
      if (updated.recurrenceParentId) updated.scheduledDay = targetDay;
    } else {
      delete updated.nextOccurrenceDate;
    }
    const next = sessions.slice();
    if (current.status === "missed") {
      updated.id = typeof options.idFactory === "function" ? options.idFactory("rescheduled") : makeId("rescheduled");
      updated.rescheduledFromId = current.id;
      updated.rescheduledFromIds = [...new Set([
        ...(Array.isArray(current.rescheduledFromIds) ? current.rescheduledFromIds : []),
        current.rescheduledFromId,
        current.id
      ].map(value => String(value || "")).filter(Boolean))];
      updated.createdAt = now.toISOString();
      next.push(updated);
      return { ok: true, session: updated, sessions: next, historySession: current, preservedHistory: true };
    }
    next[index] = updated;
    return { ok: true, session: updated, sessions: next, preservedHistory: false };
  }

  function prepareManualSession(options = {}) {
    const now = options.now instanceof Date ? options.now : new Date();
    let slot;
    try { [slot] = validateSlots([options.slot], now); }
    catch (error) { return { ok: false, reason: "invalid-slot", message: error.message }; }
    const kind = options.kind === "break" ? "break" : "study";
    const subject = kind === "break" ? "" : clean(options.subject, 60);
    const topic = clean(options.topic, 120);
    if (kind !== "break" && (!subject || topic.length < 2)) return { ok: false, reason: "missing-subject-or-topic" };
    const existing = Array.isArray(options.existingSessions) ? options.existingSessions : [];
    const conflict = findConflict(existing, slot);
    if (conflict) return { ok: false, reason: "conflict", conflict };
    const session = {
      id: typeof options.idFactory === "function" ? options.idFactory("manual") : makeId("manual"),
      date: slot.date, day: slot.day, startMinutes: slot.startMinutes, durationMinutes: slot.durationMinutes,
      kind, subject, examBoard: clean(options.examBoard, 40), topic: kind === "break" ? (topic || "Short break") : topic,
      title: kind === "break" ? (topic || "Break / rest") : `${subject} — ${topic}`,
      status: "planned", source: "manual", steps: kind === "break" ? [] : sessionSteps(slot.durationMinutes, topic),
      createdAt: now.toISOString(), completedAt: ""
    };
    return { ok: true, session };
  }
  function scoreEvidence(records, subject, topic, today = localISO()) {
    const relevant = (Array.isArray(records) ? records : []).filter(item => item &&
      String(item.subject || "").toLowerCase() === String(subject || "").toLowerCase() &&
      String(item.topic || "").toLowerCase() === String(topic || "").toLowerCase())
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const scored = relevant.filter(item => item.score !== null && item.score !== undefined && item.score !== "" && item.maxScore !== null && item.maxScore !== undefined && item.maxScore !== "" && Number.isFinite(Number(item.score)) && Number.isFinite(Number(item.maxScore)) && Number(item.maxScore) > 0 && Number(item.score) >= 0 && Number(item.score) <= Number(item.maxScore)).slice(0, 3);
    const average = scored.length ? scored.reduce((sum, item) => sum + Number(item.score) / Number(item.maxScore) * 100, 0) / scored.length : null;
    const latest = relevant[0] || null;
    const due = Boolean(latest?.nextReview && latest.nextReview <= today);
    const priority = !latest ? "Not recorded" : (latest.outcome === "fundamentals" || due || (average !== null && average < 50)) ? "High review priority" : (latest.outcome === "practice" || (average !== null && average < 75)) ? "Practise next" : "Continue retrieval checks";
    return { count: relevant.length, scoredCount: scored.length, average: average === null ? null : Math.round(average), due, outcome: latest?.outcome || "", priority };
  }

  function addSelect(doc, labelText, name, options, selected = "") {
    const label = doc.createElement("label"); label.className = "gco-field";
    const caption = doc.createElement("span"); caption.textContent = labelText; label.appendChild(caption);
    const select = doc.createElement("select"); select.dataset.field = name;
    const blank = doc.createElement("option"); blank.value = ""; blank.textContent = "Choose"; select.appendChild(blank);
    options.forEach(item => { const option = doc.createElement("option"); option.value = item[0]; option.textContent = item[1]; select.appendChild(option); });
    select.value = selected; label.appendChild(select); return label;
  }

  function renderHomeCandidateCard(doc, candidate, now, isAttention) {
    const session = candidate.session;
    const card = doc.createElement("article");
    card.className = `gco-upcoming-card status-${candidate.status}`;
    const dateBlock = doc.createElement("div"); dateBlock.className = "gco-upcoming-date";
    const day = doc.createElement("strong");
    const sameDay = candidate.date.getFullYear() === now.getFullYear() && candidate.date.getMonth() === now.getMonth() && candidate.date.getDate() === now.getDate();
    day.textContent = sameDay ? "Today" : candidate.date.toLocaleDateString("en-GB", { weekday: "short" });
    const date = doc.createElement("span"); date.textContent = candidate.date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    dateBlock.append(day, date);
    const body = doc.createElement("div"); body.className = "gco-upcoming-body";
    const title = doc.createElement("strong"); title.textContent = `${clean(session.subject, 60)}${session.subject ? " — " : ""}${clean(session.topic || session.title || "Study session", 110)}`;
    const time = doc.createElement("span"); time.textContent = `${minutesToTime(candidate.start)} · ${Math.max(5, Number(session.durationMinutes) || 25)} minutes`;
    body.append(title, time);
    const status = doc.createElement("span"); status.className = "gco-upcoming-status";
    status.textContent = candidate.status === "missed" ? "Missed" : candidate.status === "overdue" ? "Overdue" : "Planned";
    const link = doc.createElement("a"); link.className = "gco-upcoming-open";
    link.href = `timetable.html?session=${encodeURIComponent(session.id)}`;
    link.textContent = isAttention ? "Review →" : "Open →";
    card.append(dateBlock, body, status, link);
    return card;
  }

  function renderHomeCandidateLists(doc, candidates, now) {
    const attention = doc.getElementById("gcoHomeNeedsAttention");
    const attentionList = attention?.querySelector(".gco-upcoming-list");
    if (attentionList) {
      attentionList.replaceChildren();
      candidates.outstanding.forEach(item => attentionList.appendChild(renderHomeCandidateCard(doc, item, now, true)));
      const heading = attention.querySelector("#gcoHomeNeedsAttentionTitle");
      if (heading) heading.textContent = candidates.outstanding.length === 1 ? "One session needs attention" : `${candidates.outstanding.length} sessions need attention`;
      attention.hidden = candidates.outstanding.length === 0;
    }
    const upcoming = doc.querySelector("#gcoHomeUpcoming .gco-upcoming-list");
    if (upcoming) {
      upcoming.replaceChildren();
      const visible = candidates.upcoming.slice(0, 5);
      visible.forEach(item => upcoming.appendChild(renderHomeCandidateCard(doc, item, now, false)));
      if (!visible.length) {
        const empty = doc.createElement("div"); empty.className = "gco-upcoming-empty";
        const title = doc.createElement("strong"); title.textContent = "No future sessions scheduled";
        const copy = doc.createElement("p"); copy.textContent = "Choose a topic and add a realistic date and time to keep your plan moving.";
        const action = doc.createElement("a"); action.className = "btn"; action.href = "plan.html"; action.textContent = "Plan the next session →";
        empty.append(title, copy, action); upcoming.appendChild(empty);
      }
    }
  }

  function renderHomeWeekMetrics(doc, sessions, now, attentionCount = 0) {
    const week = sessionsForHomeWeek(sessions, now);
    const planned = week.filter(item => item.status === "planned");
    const completed = week.filter(item => item.status === "completed");
    const missed = week.filter(item => item.status === "missed");
    const rate = week.length ? Math.round(completed.length / week.length * 100) : 0;
    const minutes = completed.reduce((sum, item) => sum + Math.max(0, Number(item.durationMinutes) || 0), 0);
    const set = (id, value) => { const element = doc.getElementById(id); if (element) element.textContent = String(value); };
    set("gcoMetricPlanned", planned.length);
    set("gcoMetricCompleted", completed.length);
    set("gcoMetricRate", `${rate}%`);
    set("gcoMetricMinutes", `${minutes}m`);
    set("gcoWeekCompletedCount", completed.length);
    set("gcoWeekProgressText", `${completed.length} completed · ${planned.length} planned · ${missed.length} missed this week`);
    const bar = doc.getElementById("gcoWeekProgress"); if (bar) bar.style.width = `${rate}%`;
    const attention = doc.getElementById("gcoWeekAttentionCount");
    if (attention) attention.textContent = String(attentionCount);
  }

  function installHome(root) {
    const doc = root.document;
    if (!doc.getElementById("gcoHomeDashboard") || doc.documentElement.dataset.gcoCoordinatedHome === "true") return;
    doc.documentElement.dataset.gcoCoordinatedHome = "true";
    const apply = () => {
      const model = readModel(root.localStorage);
      const title = doc.getElementById("gcoNextTitle"), detail = doc.getElementById("gcoNextDetail"), status = doc.getElementById("gcoHomeStatus"), action = doc.getElementById("gcoNextAction");
      const minuteLabel = doc.querySelector("#gcoMetricMinutes")?.parentElement?.querySelector("span");
      if (minuteLabel) minuteLabel.textContent = "Tracked focus time this week";
      if (!title || !detail || !status || !action) return;
      if (!model) {
        status.textContent = "YOUR NEXT STEP";
        title.textContent = "Your saved plan needs attention";
        detail.textContent = "ONTRACK could not read the saved timetable safely. Your saved data has not been replaced.";
        action.href = "progress.html#workspaceBackups"; action.textContent = "Review workspace backup →";
        return;
      }
      const now = new Date();
      const migration = migrateLegacyWeeklyHistory(model, now);
      if (migration.changed) writeModel(model, root.localStorage);
      const candidate = chooseHomeAction(model.sessions, now);
      if (!candidate) {
        status.textContent = "PLAN YOUR NEXT STEP";
        title.textContent = model.sessions.length ? "Nothing upcoming is scheduled" : "Build a realistic week";
        detail.textContent = model.sessions.length
          ? "Choose a subject, topic and realistic date to plan your next session."
          : "Choose your subjects and add one or more dates and times. ONTRACK will organise the sessions for you.";
        action.href = "plan.html"; action.textContent = "Plan my next session →";
        delete action.dataset.sessionId;
      } else {
        const session = candidate.session;
        const dateText = candidate.date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
        const time = minutesToTime(candidate.start);
        const duration = Math.max(5, Number(session.durationMinutes) || 25);
        title.textContent = `${clean(session.subject, 60)}${session.subject ? " — " : ""}${clean(session.topic || session.title || "Study session", 110)}`;
        if (candidate.mode === "attention") {
          status.textContent = candidate.status === "missed" ? "MISSED SESSION TO REVIEW" : "OVERDUE SESSION TO REVIEW";
          detail.textContent = `${dateText} · ${time} · ${duration} min · Review or reschedule this session.`;
          action.textContent = "Review this session →";
        } else {
          status.textContent = "YOUR NEXT SCHEDULED SESSION";
          detail.textContent = `${candidate.mins <= 0 ? "Starting now" : `In ${candidate.mins} min`} · ${dateText} · ${time} · ${duration} min`;
          action.textContent = "Open this session →";
        }
        action.href = `timetable.html?session=${encodeURIComponent(session.id)}`;
        action.dataset.sessionId = String(session.id);
      }
      const candidates = getHomeCandidates(model.sessions, now);
      renderHomeCandidateLists(doc, candidates, now);
      renderHomeWeekMetrics(doc, model.sessions, now, candidates.outstanding.length);
    };
    // Refresh periodically so the 30-minute handover occurs without a reload.
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", () => root.setTimeout(apply, 0), { once: true });
    else root.setTimeout(apply, 0);
    root.setInterval(apply, 30_000);
    root.addEventListener("storage", event => { if (!event.key || event.key === MODEL_KEY) apply(); });
    root.addEventListener("gco:plan-updated", apply);
    root.addEventListener("pageshow", apply);
  }

  function installPlanner(root, attempt = 0) {
    const doc = root.document;
    const coursePlanner = root.GCOCoursePlanner;
    const form = doc.getElementById("studyPlanForm");
    if (!form || doc.getElementById("gcoCoordinatedPlanner")) return;
    if (!coursePlanner && attempt < 30) { root.setTimeout(() => installPlanner(root, attempt + 1), 100); return; }
    if (!coursePlanner) return;
    form.classList.add("gco-legacy-planner");
    doc.querySelector(".planner-summary")?.classList.add("gco-legacy-planner");
    doc.querySelector(".generated-plan-panel")?.classList.add("gco-legacy-planner");

    const panel = doc.createElement("section"); panel.id = "gcoCoordinatedPlanner"; panel.className = "gco-coordinated-planner panel";
    panel.innerHTML = `
      <div class="gco-coordinated-heading"><span class="gco-kicker">PLAN WITH PURPOSE</span><h2>Build your study schedule</h2><p>Choose your subjects, set a purpose, then add the dates and times you can study. ONTRACK checks the timetable before anything is saved.</p></div>
      <form id="gcoCoordinatedForm" novalidate>
        <section class="gco-planner-step"><h3>Choose your subjects</h3><p>Select each course you want ONTRACK to organise. Every subject has its own qualification, topic focus, study purpose and study dates.</p><div id="gcoSubjectChoices" class="gco-subject-choices"></div><div id="gcoCourseSettings" class="gco-course-settings"><p class="gco-muted">Choose at least one subject to open its individual study settings.</p></div></section>
        <input id="gcoReplaceFuture" type="checkbox" checked hidden aria-hidden="true" tabindex="-1">
        <div class="gco-planner-actions"><button class="btn" type="submit">Generate my schedule preview →</button><p id="gcoPlannerMessage" class="gco-planner-message" role="status" aria-live="polite"></p></div>
      </form>
      <section id="gcoPlannerPreview" class="gco-planner-preview" hidden></section>
    `;
    form.parentNode.insertBefore(panel, form);

    const $ = id => doc.getElementById(id);
    const subjectHost = $("gcoSubjectChoices"), settingsHost = $("gcoCourseSettings"), message = $("gcoPlannerMessage"), preview = $("gcoPlannerPreview");
    const courseNames = [...new Set([...Object.keys(coursePlanner.courses || {}), ...SUBJECTS])];
    let previousModel = readModel(root.localStorage);
    if (previousModel) {
      const migrated = migrateLegacyWeeklyHistory(previousModel, new Date());
      if (migrated.changed) writeModel(previousModel, root.localStorage);
      previousModel = readModel(root.localStorage);
    }
    const draft = previousModel?.plannerV2Draft || {};
    const coursePrefsDraft = { ...(draft.coursePrefs || previousModel?.plannerV2?.coursePrefs || {}) };
    const savedSubject = name => previousModel?.subjects?.find(item => item && item.name === name) || {};
    const savedCoursePrefs = name => coursePrefsDraft[name] || {};

    function setMessage(text, error = false) { message.textContent = text; message.classList.toggle("is-error", error); }
    function selectedNames() { return [...subjectHost.querySelectorAll("input[type=checkbox]:checked")].map(item => item.value); }
    function setSelectOptions(select, source) {
      select.replaceChildren();
      const blank = doc.createElement("option"); blank.value = ""; blank.textContent = "Choose"; select.appendChild(blank);
      source.forEach(item => { const option = doc.createElement("option"); option.value = item[0]; option.textContent = item[1]; select.appendChild(option); });
    }
    function makeSlot(slot = {}, slotsHost) {
      const row = doc.createElement("div"); row.className = "gco-slot-row";
      const dateLabel = doc.createElement("label"); dateLabel.innerHTML = "<span>Date</span>";
      const date = doc.createElement("input"); date.type = "date"; date.dataset.slotField = "date"; date.min = localISO(); date.value = slot.date || localISO(new Date(Date.now() + 86400000)); dateLabel.appendChild(date);
      const timeLabel = doc.createElement("label"); timeLabel.innerHTML = "<span>Start time</span>";
      const time = doc.createElement("input"); time.type = "time"; time.dataset.slotField = "start"; time.value = slot.start || "17:00"; timeLabel.appendChild(time);
      const durationLabel = doc.createElement("label"); durationLabel.innerHTML = "<span>Duration</span>";
      const duration = doc.createElement("select"); duration.dataset.slotField = "duration";
      [5,10,15,20,25,30,40,45,50,60,75,90,120,150,180].forEach(value => { const option = doc.createElement("option"); option.value = String(value); option.textContent = `${value} min`; duration.appendChild(option); });
      duration.value = String(slot.duration || 25); durationLabel.appendChild(duration);
      const remove = doc.createElement("button"); remove.type = "button"; remove.className = "btn secondary small gco-remove-slot"; remove.textContent = "Remove"; remove.setAttribute("aria-label", "Remove this study slot");
      remove.addEventListener("click", () => {
        if (slotsHost.children.length > 1) {
          row.remove();
          persistDraft();
          setMessage("Study slot removed. Your planner draft has been saved.");
        } else setMessage("Keep at least one study slot for this subject.", true);
      });
      row.append(dateLabel, timeLabel, durationLabel, remove); slotsHost.appendChild(row);
    }
    function addSubjectChoice(name) {
      const label = doc.createElement("label"); label.className = "gco-subject-choice";
      const checkbox = doc.createElement("input"); checkbox.type = "checkbox"; checkbox.value = name;
      checkbox.checked = (draft.subjects || []).includes(name);
      const title = doc.createElement("span"); title.textContent = name;
      label.append(checkbox, title); subjectHost.appendChild(label);
      checkbox.addEventListener("change", () => { persistDraft(); renderCourseSettings(); });
    }
    function makeTextArea(labelText, name, value = "") {
      const label = doc.createElement("label"); label.className = "gco-field gco-topic-field";
      const caption = doc.createElement("span"); caption.textContent = labelText;
      const area = doc.createElement("textarea"); area.rows = 3; area.maxLength = 1800; area.dataset.field = name; area.dataset.topicTouched = "false";
      area.placeholder = "Enter one topic per line or separate topics with semicolons."; area.value = value;
      const feedback = doc.createElement("p"); feedback.className = "gco-topic-validation"; feedback.setAttribute("role", "status"); feedback.setAttribute("aria-live", "polite"); feedback.hidden = true;
      label.append(caption, area, feedback); return label;
    }
    let activeSubjectTab = "";
    const subjectKey = value => String(value || "subject").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "subject";
    function addSubjectChoiceGroup(card, titleText, fieldName, inputName, choices, selectedValue) {
      const section = doc.createElement("section"); section.className = "gco-subject-config-section";
      const heading = doc.createElement("h5"); heading.textContent = titleText;
      const row = doc.createElement("div"); row.className = "gco-subject-choice-row";
      choices.forEach(([value, labelText]) => {
        const label = doc.createElement("label"); label.className = "gco-subject-mode-option";
        const input = doc.createElement("input"); input.type = "radio"; input.name = inputName; input.value = value; input.dataset.field = fieldName; input.checked = value === selectedValue;
        const copy = doc.createElement("span"); copy.textContent = labelText;
        label.append(input, copy); row.appendChild(label);
      });
      section.append(heading, row); card.appendChild(section);
      return section;
    }
    function readSlotDraft(host) {
      return [...(host?.querySelectorAll(".gco-slot-row") || [])].map(row => ({
        date: row.querySelector('[data-slot-field="date"]')?.value || "",
        start: row.querySelector('[data-slot-field="start"]')?.value || "",
        duration: Number(row.querySelector('[data-slot-field="duration"]')?.value || 25)
      }));
    }
    function setSubjectTab(subject) {
      activeSubjectTab = subject;
      const tab = settingsHost.querySelector(`[data-subject-tab="${subjectKey(subject)}"]`);
      if (!tab) return;
      settingsHost.querySelectorAll("[data-subject-tab]").forEach(button => {
        const active = button === tab;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", active ? "true" : "false");
        button.tabIndex = active ? 0 : -1;
      });
      settingsHost.querySelectorAll(".gco-subject-tab-panel").forEach(panel => {
        panel.hidden = panel.dataset.subject !== subject;
      });
    }
    function renderCourseSettings() {
      const selected = selectedNames(); settingsHost.replaceChildren();
      if (!selected.length) {
        const p = doc.createElement("p"); p.className = "gco-muted"; p.textContent = "Choose at least one subject to open its individual study settings."; settingsHost.appendChild(p);
        activeSubjectTab = ""; return;
      }
      const tabList = doc.createElement("div"); tabList.className = "gco-subject-tab-list"; tabList.setAttribute("role", "tablist"); tabList.setAttribute("aria-label", "Selected subject settings");
      const panelList = doc.createElement("div"); panelList.className = "gco-subject-tab-panels";
      const legacySlots = Array.isArray(draft.slots) ? draft.slots : [];
      const tomorrow = localISO(new Date(Date.now() + 86400000));
      selected.forEach((name, selectedIndex) => {
        const key = subjectKey(name), tabId = `gco-subject-tab-${key}`, panelId = `gco-subject-panel-${key}`;
        const tab = doc.createElement("button"); tab.type = "button"; tab.className = "gco-subject-tab"; tab.dataset.subjectTab = key; tab.id = tabId; tab.setAttribute("role", "tab"); tab.setAttribute("aria-controls", panelId); tab.textContent = name;
        tab.addEventListener("click", () => setSubjectTab(name));
        tab.addEventListener("keydown", event => {
          const tabs = [...tabList.querySelectorAll('[role="tab"]')];
          const index = tabs.indexOf(tab);
          let next = null;
          if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length];
          else if (event.key === "ArrowLeft") next = tabs[(index - 1 + tabs.length) % tabs.length];
          else if (event.key === "Home") next = tabs[0];
          else if (event.key === "End") next = tabs[tabs.length - 1];
          if (!next) return;
          event.preventDefault(); next.focus(); next.click();
        });
        tabList.appendChild(tab);

        const card = doc.createElement("article"); card.className = "gco-course-card gco-subject-tab-panel"; card.dataset.subject = name; card.id = panelId; card.setAttribute("role", "tabpanel"); card.setAttribute("aria-labelledby", tabId); card.tabIndex = 0;
        const course = coursePlanner.courses[name] || null;
        const saved = savedSubject(name);
        const savedPrefs = savedCoursePrefs(name);
        const heading = doc.createElement("div"); heading.className = "gco-course-card-heading";
        const h4 = doc.createElement("h4"); h4.textContent = name;
        const scope = doc.createElement("span"); scope.textContent = course ? `${course.qualification} · ${course.code}` : "Manual course setup";
        heading.append(h4, scope); card.appendChild(heading);

        const board = doc.createElement("select"); board.dataset.field = "board";
        BOARDS.forEach(value => { const option = doc.createElement("option"); option.value = value; option.textContent = value; board.appendChild(option); });
        board.value = savedPrefs.board || saved.examBoard || course?.board || (name === "IT / Digital IT" ? "Pearson BTEC" : "AQA");
        const boardLabel = doc.createElement("label"); boardLabel.className = "gco-field"; const boardCaption = doc.createElement("span"); boardCaption.textContent = "Exam board / awarding organisation"; boardLabel.append(boardCaption, board); card.appendChild(boardLabel);
        if (course && course.board !== board.value) {
          const note = doc.createElement("p"); note.className = "gco-course-note"; note.textContent = `The mapped automatic course is ${course.board} ${course.qualification} (${course.code}). Select that awarding organisation for whole-course mode; specific-topic mode remains available.`; card.appendChild(note);
        } else if (course) {
          const link = doc.createElement("a"); link.href = course.url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "View official specification ↗"; link.className = "gco-spec-link"; card.appendChild(link);
        }
        if (course?.tierRequired) card.appendChild(addSelect(doc, course.tierLabel || "Tier", "tier", [["Foundation","Foundation"],["Higher","Higher"]], savedPrefs.tier || saved.tier || previousModel?.autoCoursePlanner?.tiers?.[name] || ""));
        if (course?.setup === "combinedScience") card.appendChild(addSelect(doc, "AQA Combined Science qualification", "combinedScienceVariant", [["8464","Trilogy · 8464"],["8465","Synergy · 8465"]], savedPrefs.combinedScienceVariant || previousModel?.autoCoursePlanner?.combinedScienceVariant || ""));
        if (course?.setup === "historyOptions") {
          const priorHistory = savedPrefs.historyOptions || previousModel?.autoCoursePlanner?.historyOptions || {};
          Object.entries(coursePlanner.historyOptions || {}).forEach(([keyName, values]) => card.appendChild(addSelect(doc, ({period:"Paper 1 · Period study",widerWorld:"Paper 1 · Wider-world depth study",thematic:"Paper 2 · Thematic study",britishDepth:"Paper 2 · British depth study"})[keyName], `history-${keyName}`, values, priorHistory[keyName] || "")));
          const historicYear = addSelect(doc, "Historic environment exam series", "historicYear", [["2027","2027 exams"],["2028","2028 exams"],["2029","2029 exams"]], ["2027", "2028", "2029"].includes(savedPrefs.historicYear) ? savedPrefs.historicYear : (["2027", "2028", "2029"].includes(saved.historicYear) ? saved.historicYear : "2028"));
          const historicSite = doc.createElement("label"); historicSite.className = "gco-field"; const historicCaption = doc.createElement("span"); historicCaption.textContent = "Specified historic environment site"; const historicSelect = doc.createElement("select"); historicSelect.dataset.field = "historicSite"; historicSite.append(historicCaption, historicSelect); card.append(historicYear, historicSite);
          const updateSite = () => {
            const option = card.querySelector('[data-field="history-britishDepth"]')?.value || "";
            const year = card.querySelector('[data-field="historicYear"]')?.value || "2028";
            const site = (HISTORY_SITES[year] || {})[option] || "";
            setSelectOptions(historicSelect, site ? [[site, site]] : []);
            const savedSite = savedPrefs.historicYear === year ? savedPrefs.historicSite : saved.historicYear === year ? saved.historicSite : "";
            historicSelect.value = savedSite === site ? savedSite : site;
          };
          card.addEventListener("change", event => { if (event.target.dataset.field === "historicYear" || event.target.dataset.field === "history-britishDepth") updateSite(); }); updateSite();
        }
        if (course?.setup === "literatureTexts") {
          const t = savedPrefs.literatureTexts || previousModel?.autoCoursePlanner?.literatureTexts || {};
          card.appendChild(addSelect(doc, "Shakespeare text", "lit-shakespeare", SHAKESPEARE.map(v=>[v,v]), t.shakespeare || ""));
          card.appendChild(addSelect(doc, "19th-century novel", "lit-novel", NOVELS.map(v=>[v,v]), t.novel || ""));
          card.appendChild(addSelect(doc, "Modern text", "lit-modern", MODERN_TEXTS.map(v=>[v,v]), t.modern || ""));
          card.appendChild(addSelect(doc, "Poetry cluster", "lit-poetry", POETRY_CLUSTERS.map(v=>[v,v]), t.poetry || ""));
          const note = doc.createElement("p"); note.className = "gco-course-note"; note.textContent = "These choices follow AQA English Literature 8702's current set-text and poetry-cluster lists."; card.appendChild(note);
        }
        if (course?.setup === "btecDIT") card.appendChild(addSelect(doc, "BTEC qualification", "itQualification", [["603/7050/6","Pearson BTEC Tech Award Digital Information Technology (2022) · 603/7050/6"]], savedPrefs.itQualification || previousModel?.autoCoursePlanner?.itQualification || ""));

        const topicMode = savedPrefs.topicMode || draft.topicMode || "whole";
        const purpose = savedPrefs.purpose || draft.purpose || "weekly";
        addSubjectChoiceGroup(card, "What do you need to study?", "topicMode", `gcoTopicMode-${key}`, [["whole","Whole course"],["specific","Select specific topics"]], topicMode === "specific" ? "specific" : "whole");
        const topicNote = doc.createElement("p"); topicNote.className = "gco-muted gco-topic-mode-note"; topicNote.dataset.topicModeNote = "true"; card.appendChild(topicNote);

        const topicSource = Array.isArray(saved.topics) ? saved.topics.join("\n") : Array.isArray(savedPrefs.topics) ? savedPrefs.topics.join("\n") : "";
        card.appendChild(makeTextArea("Specific topics", "topics", topicSource));

        addSubjectChoiceGroup(card, "How would you like to study this subject?", "planMode", `gcoPurpose-${key}`, [["weekly","General systematic study"],["exam","Targeted study for an exam date"]], purpose === "exam" ? "exam" : "weekly");
        const exam = doc.createElement("label"); exam.className = "gco-field gco-exam-date"; exam.dataset.examDateField = "true"; const examCaption = doc.createElement("span"); examCaption.textContent = "Exam date (required for targeted study)"; const examInput = doc.createElement("input"); examInput.type = "date"; examInput.dataset.field = "examDate"; examInput.min = localISO(new Date(Date.now() + 86400000)); examInput.value = savedPrefs.examDate || saved.examDate || ""; exam.append(examCaption, examInput); card.appendChild(exam);

        const schedule = doc.createElement("section"); schedule.className = "gco-subject-config-section gco-subject-schedule";
        const scheduleHead = doc.createElement("div"); scheduleHead.className = "gco-subject-schedule-head";
        const scheduleTitle = doc.createElement("h5"); scheduleTitle.textContent = "When can you study this subject?";
        const addSlot = doc.createElement("button"); addSlot.type = "button"; addSlot.className = "btn secondary small gco-add-subject-slot"; addSlot.textContent = "＋ Add study time";
        scheduleHead.append(scheduleTitle, addSlot);
        const slotsHost = doc.createElement("div"); slotsHost.className = "gco-study-slots gco-subject-slots"; slotsHost.dataset.subject = name;
        let savedSlots = Array.isArray(savedPrefs.slots) ? savedPrefs.slots : legacySlots.filter((_, slotIndex) => slotIndex % selected.length === selectedIndex);
        if (!savedSlots.length) savedSlots = [{ date: tomorrow, start: minutesToTime(17 * 60 + selectedIndex * 30), duration: 25 }];
        savedSlots.forEach(slot => makeSlot(slot, slotsHost));
        addSlot.addEventListener("click", () => { makeSlot({}, slotsHost); persistDraft(); });
        schedule.append(scheduleHead, slotsHost); card.appendChild(schedule);

        panelList.appendChild(card);
      });
      settingsHost.append(tabList, panelList);
      if (!selected.includes(activeSubjectTab)) activeSubjectTab = selected[0];
      setSubjectTab(activeSubjectTab);
      updateTopicMode();
    }
    function validateTopicField(area, force = false) {
      if (!area || area.dataset.field !== "topics") return true;
      const card = area.closest(".gco-course-card");
      const mode = card?.querySelector('[data-field="topicMode"]:checked')?.value || "whole";
      if (mode !== "specific") return true;
      if (!force && area.dataset.topicTouched !== "true") return true;
      const name = card?.dataset.subject || "Subject";
      const feedback = area.parentElement?.querySelector(".gco-topic-validation");
      try {
        parseSpecificTopicEntries(area.value, name);
        area.setAttribute("aria-invalid", "false");
        if (feedback) { feedback.hidden = true; feedback.textContent = ""; feedback.classList.remove("is-error"); }
        return true;
      } catch (error) {
        area.setAttribute("aria-invalid", "true");
        if (feedback) { feedback.hidden = false; feedback.textContent = error.message; feedback.classList.add("is-error"); }
        return false;
      }
    }
    function updateTopicMode(targetCard = null) {
      const cards = targetCard ? [targetCard] : [...settingsHost.querySelectorAll(".gco-course-card")];
      cards.forEach(card => {
        const mode = card.querySelector('[data-field="topicMode"]:checked')?.value || "whole";
        const topicLabel = card.querySelector(".gco-topic-field");
        const picker = card.querySelector(".gco-topic-picker");
        const hasVerifiedMenu = picker?.dataset.available === "true";
        const note = card.querySelector("[data-topic-mode-note]");
        if (topicLabel) {
          topicLabel.hidden = mode !== "specific" || hasVerifiedMenu;
          const caption = topicLabel.querySelector("span");
          if (caption && mode === "specific" && !hasVerifiedMenu) caption.textContent = "Specific topics (manual entry — no verified menu for this course)";
        }
        if (picker) picker.hidden = mode !== "specific";
        if (note) note.textContent = mode === "whole"
          ? "ONTRACK will organise the currently mapped course checkpoints. This is a structured course route, not a claim that every specification sub-point has been covered."
          : hasVerifiedMenu
            ? "Choose topics from this subject's verified menu. ONTRACK will schedule only the topics you select."
            : "A verified menu is not available for this qualification. Enter the exact topic wording from your teacher or official specification; ONTRACK will not invent topics.";
        const purpose = card.querySelector('[data-field="planMode"]:checked')?.value || "weekly";
        const exam = card.querySelector("[data-exam-date-field]");
        if (exam) exam.hidden = purpose !== "exam";
        if (mode === "specific") {
          const area = card.querySelector('[data-field="topics"]');
          if (area) validateTopicField(area, false);
        }
      });
    }
    function readPrefs(card) {
      const read = field => card.querySelector(`[data-field="${field}"]`)?.value || "";
      const prefs = {
        tiers: {}, historyOptions: {}, literatureTexts: {}, combinedScienceVariant: read("combinedScienceVariant"), itQualification: read("itQualification")
      };
      if (read("tier")) prefs.tiers[card.dataset.subject] = read("tier");
      ["period","widerWorld","thematic","britishDepth"].forEach(key => { prefs.historyOptions[key] = read(`history-${key}`); });
      prefs.literatureTexts = { shakespeare: read("lit-shakespeare"), novel: read("lit-novel"), modern: read("lit-modern"), poetry: read("lit-poetry") };
      return prefs;
    }
    function topicListFor(card, mode) {
      const name = card.dataset.subject, course = coursePlanner.courses[name];
      const board = card.querySelector('[data-field="board"]')?.value || "";
      if (mode === "specific") {
        const value = card.querySelector('[data-field="topics"]')?.value || "";
        const topics = parseSpecificTopicEntries(value, name);
        return { topics, board, course, prefs: readPrefs(card), scope: "Student-entered topics" };
      }
      if (!course) throw new Error(`${name}: no verified whole-course map is available yet. Choose Specific topics instead.`);
      if (course.board !== board) throw new Error(`${name}: the automatic map is for ${course.board}. Select that board or use Specific topics.`);
      const prefs = readPrefs(card);
      const validation = coursePlanner.validateCourseSelection([name], { [name]: board }, prefs);
      if (validation) throw new Error(validation);
      let topics = coursePlanner.buildTopicList(name, prefs);
      topics = topics.concat(requiredPracticalsFor(name, board, prefs));
      if (name === "History" && prefs.historyOptions.britishDepth) {
        const year = card.querySelector('[data-field="historicYear"]')?.value || "";
        const site = card.querySelector('[data-field="historicSite"]')?.value || "";
        if (!year || !site || HISTORY_SITES[year]?.[prefs.historyOptions.britishDepth] !== site) throw new Error("History: choose the correct historic environment site for the exam series and your British depth study.");
        topics = topics.concat(historyEnvironmentTopics(year, site));
        prefs.historicYear = year; prefs.historicSite = site;
      }
      const compacted = compactCourseTopicEntries([...new Set(topics)]);
      if (!compacted.length) throw new Error(`${name}: the mapped course did not produce any usable study checkpoints.`);
      return { topics: compacted.map(item => item.label), board, course, prefs, scope: `${compacted.length} mapped checkpoints (not an exhaustive subpoint checklist)` };
    }
    function collectSlots(host) {
      const result = readSlotDraft(host);
      return validateSlots(result, new Date());
    }
    function persistDraft() {
      const model = readModel(root.localStorage); if (!model) return;
      const selected = selectedNames();
      const coursePrefs = { ...coursePrefsDraft };
      [...settingsHost.querySelectorAll(".gco-course-card")].forEach(card => {
        const name = card.dataset.subject;
        const fields = fieldName => card.querySelector(`[data-field="${fieldName}"]`)?.value || "";
        const prefs = readPrefs(card);
        coursePrefs[name] = {
          board: fields("board"), tier: fields("tier"), combinedScienceVariant: fields("combinedScienceVariant"),
          historyOptions: prefs.historyOptions, historicYear: fields("historicYear"), historicSite: fields("historicSite"),
          literatureTexts: prefs.literatureTexts, itQualification: fields("itQualification"),
          topics: (fields("topics") || "").split(/[;\n]+/).map(value => value.replace(/[\r\n]+/g, " ").trim()).filter(Boolean),
          examDate: fields("examDate"),
          topicMode: card.querySelector('[data-field="topicMode"]:checked')?.value || "whole",
          purpose: card.querySelector('[data-field="planMode"]:checked')?.value || "weekly",
          slots: readSlotDraft(card.querySelector(".gco-subject-slots"))
        };
      });
      Object.assign(coursePrefsDraft, coursePrefs);
      model.plannerV2Draft = { subjects: selected, purpose: "per-subject", topicMode: "per-subject", slots: [], replaceFutureGenerated: true, weeklyRotation: false, coursePrefs };
      model.plannerV2 = { ...(model.plannerV2 || {}), coursePrefs };
      writeModel(model, root.localStorage);
    }
    function makePreview(plan, mode, replaceFuture, replacementSubjects = null) {
      preview.replaceChildren(); preview.hidden = false;
      const title = doc.createElement("h3"); title.textContent = "Your schedule preview";
      const note = doc.createElement("p"); note.className = "gco-muted"; note.textContent = replaceFuture
        ? "Saving refreshes future ONTRACK-generated sessions for the selected subject(s) only. Other subjects, completed, missed, historical, manually added and resource-linked sessions stay in your timetable."
        : "These sessions will be added without replacing existing timetable entries. Your completed, missed and manually added sessions stay in place.";
      const list = doc.createElement("div"); list.className = "gco-preview-list";
      plan.sessions.forEach(session => {
        const card = doc.createElement("article"); card.className = "gco-preview-session";
        const strong = doc.createElement("strong"); strong.textContent = `${session.subject} — ${session.topic}`;
        const small = doc.createElement("span"); small.textContent = `${session.date} · ${minutesToTime(session.startMinutes)} · ${session.durationMinutes} min`;
        card.append(strong, small); list.appendChild(card);
      });
      const actions = doc.createElement("div"); actions.className = "gco-planner-actions";
      const save = doc.createElement("button"); save.type = "button"; save.className = "btn"; save.textContent = "Save these sessions to my timetable";
      const cancel = doc.createElement("button"); cancel.type = "button"; cancel.className = "btn secondary"; cancel.textContent = "Discard preview";
      const status = doc.createElement("p"); status.className = "gco-muted"; status.setAttribute("role", "status");
      save.addEventListener("click", () => {
        const model = readModel(root.localStorage);
        if (!model) { status.textContent = "Your existing planner data could not be read safely. Nothing was saved."; return; }
        const linkedIds = resourceLinkedSessionIds(root.localStorage, model.sessions);
        const removable = replaceFuture ? removableGeneratedSessions(model.sessions, new Date(), linkedIds, replacementSubjects) : [];
        const protectedCount = replaceFuture ? countProtectedGeneratedSessions(model.sessions, new Date(), linkedIds, replacementSubjects) : 0;
        const removableIds = new Set(removable.map(item => item.id));
        const retainedSessions = model.sessions.filter(item => !removableIds.has(item.id));
        for (const session of plan.sessions) {
          const conflict = findConflict(retainedSessions, session);
          if (conflict) { status.textContent = `The timetable changed after this preview. ${conflict.title || conflict.subject} now conflicts with ${session.date} at ${minutesToTime(session.startMinutes)}. Generate a new preview.`; return; }
        }
        model.sessions = retainedSessions;
        model.sessions.push(...plan.sessions);
        const existingSubjects = new Map((Array.isArray(model.subjects) ? model.subjects : [])
          .filter(item => item && typeof item === "object" && clean(item.name, 60))
          .map(item => [String(item.name).toLowerCase(), item]));
        plan.subjects.forEach(subject => {
          const prior = existingSubjects.get(subject.name.toLowerCase()) || {};
          const priorTopics = Array.isArray(prior.topics) ? prior.topics.filter(topic => typeof topic === "string") : [];
          existingSubjects.set(subject.name.toLowerCase(), {
            ...prior,
            id: prior.id || makeId("subject"),
            name: subject.name,
            examBoard: subject.examBoard,
            topics: [...new Set([...priorTopics, ...subject.topics])],
            examDate: subject.examDate || "",
            qualification: subject.qualification || prior.qualification || "",
            qualificationCode: subject.qualificationCode || prior.qualificationCode || "",
            tier: subject.tier || prior.tier || ""
          });
        });
        model.subjects = [...existingSubjects.values()];
        model.plannerV2 = { ...(model.plannerV2 || {}), cursors: plan.cursors, lastGeneratedAt: new Date().toISOString(), purpose: mode };
        if (!writeModel(model, root.localStorage)) { status.textContent = "The browser could not save this schedule. Your previous timetable remains unchanged."; return; }
        save.disabled = true; status.textContent = `${plan.sessions.length} sessions saved${removable.length ? `; ${removable.length} future ONTRACK-generated session(s) for the selected subjects were replaced` : ""}. Other subjects, completed, missed, historical, manually added and resource-linked sessions were kept${protectedCount ? `, including ${protectedCount} with saved resource links` : ""}${replaceFuture && !linkedIds ? " Resource Centre links could not be checked, so existing sessions were not removed." : ""}.`;
        const link = doc.createElement("a"); link.href = "timetable.html"; link.textContent = "Open my updated timetable →"; link.className = "gco-spec-link"; status.appendChild(link);
        root.dispatchEvent(new CustomEvent("gco:plan-updated", { detail: { count: plan.sessions.length } }));
      });
      cancel.addEventListener("click", () => { preview.hidden = true; preview.replaceChildren(); });
      actions.append(save, cancel); preview.append(title, note, list, actions, status);
    }
    function generate(event) {
      event.preventDefault(); preview.hidden = true; setMessage("");
      try {
        const selected = selectedNames();
        if (!selected.length) throw new Error("Choose at least one subject.");
        if (selected.includes("Combined Science") && ["Biology","Chemistry","Physics"].some(name => selected.includes(name))) throw new Error("Choose Combined Science or separate Biology, Chemistry and Physics, not both routes.");
        const replaceFuture = true;
        const subjectPlans = selected.map(name => {
          const card = [...settingsHost.querySelectorAll(".gco-course-card")].find(item => item.dataset.subject === name);
          if (!card) throw new Error(`${name}: its subject settings could not be read.`);
          const topicMode = card.querySelector('[data-field="topicMode"]:checked')?.value || "whole";
          const purpose = card.querySelector('[data-field="planMode"]:checked')?.value || "weekly";
          const slots = collectSlots(card.querySelector(".gco-subject-slots"));
          const mapped = topicListFor(card, topicMode);
          const enteredExamDate = card.querySelector('[data-field="examDate"]')?.value || "";
          const examDate = examDateForPurpose(purpose, enteredExamDate);
          const mappedQualification = mapped.course && mapped.course.board === mapped.board;
          const subject = { name, examBoard: mapped.board, topics: mapped.topics, examDate, scope: mapped.scope, tier: mapped.prefs.tiers?.[name] || "", qualification: mappedQualification ? mapped.course.qualification : "", qualificationCode: mappedQualification ? mapped.course.code : "", prefs: mapped.prefs };
          return { subject, slots, purpose };
        });
        const model = readModel(root.localStorage); if (!model) throw new Error("Your saved planner data could not be read safely. No changes were made.");
        const evidenceStore = safeParse(root.localStorage.getItem(EVIDENCE_KEY)) || {};
        const evidence = Array.isArray(evidenceStore.records) ? evidenceStore.records : [];
        const progressStore = safeParse(root.localStorage.getItem("progressData"));
        const progressData = Array.isArray(progressStore) ? progressStore[0] : progressStore;
        const activityStore = progressData?.studyActivity;
        const activity = Array.isArray(activityStore?.entries) ? activityStore.entries : [];
        const cursors = { ...(model.plannerV2?.cursors || {}) };
        const linkedIds = resourceLinkedSessionIds(root.localStorage, model.sessions);
        const replacementSubjects = selected.slice();
        const removalIds = new Set((replaceFuture ? removableGeneratedSessions(model.sessions, new Date(), linkedIds, replacementSubjects) : []).map(item => item.id));
        const sessionsForPreview = model.sessions.filter(item => !removalIds.has(item.id));
        const plan = prepareSubjectPlans({ subjectPlans, existingSessions: sessionsForPreview, evidence, activity, cursors, now: new Date() });
        setMessage(`Preview ready: ${plan.sessions.length} sessions across ${new Set(plan.sessions.map(item => item.date)).size} date(s). Each subject was planned from its own settings. Nothing has been saved yet.`);
        makePreview(plan, "per-subject", replaceFuture, replacementSubjects); persistDraft();
        preview.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (error) {
        const messageText = error?.subject && !String(error.message || "").startsWith(`${error.subject}:`)
          ? `${error.subject}: ${error.message}`
          : (error.message || "Could not generate the schedule.");
        setMessage(messageText, true);
      }
    }
    courseNames.forEach(addSubjectChoice);
    renderCourseSettings();
    subjectHost.addEventListener("change", persistDraft);
    settingsHost.addEventListener("change", event => {
      const card = event.target.closest?.(".gco-course-card");
      if (event.target?.dataset.field === "topics") { event.target.dataset.topicTouched = "true"; validateTopicField(event.target, true); }
      if (card && ["topicMode", "planMode", "board", "tier", "combinedScienceVariant", "historicYear", "historicSite", "itQualification"].includes(event.target.dataset.field)) updateTopicMode(card);
      persistDraft();
    });
    settingsHost.addEventListener("input", event => {
      if (event.target?.dataset.field === "topics") {
        event.target.dataset.topicTouched = "true";
        validateTopicField(event.target, false);
      }
      persistDraft();
    });
    settingsHost.addEventListener("focusout", event => {
      if (event.target?.dataset.field === "topics") {
        event.target.dataset.topicTouched = "true";
        validateTopicField(event.target, true);
      }
    });
    settingsHost.addEventListener("change", event => {
      if (event.target?.matches?.('[data-slot-field]')) persistDraft();
    });
    $("gcoCoordinatedForm").addEventListener("submit", generate);
  }

  function installTimetable(root) {
    const doc = root.document;
    if (!doc.getElementById("timetablePage") || doc.documentElement.dataset.gcoCoordinatedTimetable === "true") return;
    doc.documentElement.dataset.gcoCoordinatedTimetable = "true";
    const weeklyHost = doc.getElementById("weeklySchedule");

    function showNote(card, message, error = false) {
      let note = card.querySelector(".gco-completed-edit-note");
      if (!note) { note = doc.createElement("p"); note.className = "gco-completed-edit-note"; card.appendChild(note); }
      note.textContent = message;
      note.classList.toggle("is-error", Boolean(error));
    }

    function focusRequestedSession() {
      const id = new URLSearchParams(root.location.search || "").get("session");
      if (!id) return;
      const card = [...doc.querySelectorAll(".timetable-session-card[data-session-id]")].find(item => item.dataset.sessionId === id);
      // Appending the safe editor mutates this observed subtree. Mark the
      // requested session before opening it so the observer cannot reopen it
      // repeatedly or replace an editor the student has already started using.
      if (!markRequestedSessionHandled(card)) return;
      const details = doc.querySelector(".gco-session-details"); if (details) details.open = true;
      card.id = `gco-session-${id}`; card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.add("gco-session-focus");
      const model = readModel(root.localStorage);
      const session = model?.sessions?.find(item => String(item.id) === id);
      const today = localISO();
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const dueDate = session?.date || session?.nextOccurrenceDate || "";
      const isPastOccurrence = Boolean(dueDate && (dueDate < today || (dueDate === today && Number(session.startMinutes || 0) < nowMinutes)));
      if (session && session.status !== "completed" && (session.status === "missed" || isPastOccurrence)) {
        const edit = [...card.querySelectorAll("button")].find(button => /reschedule \/ edit|edit \/ move/i.test(button.textContent || ""));
        if (edit) edit.click();
      }
    }

    function refreshCardIds() {
      doc.querySelectorAll(".timetable-session-card[data-session-id]").forEach(card => {
        card.id = `gco-session-${card.dataset.sessionId}`;
        if (card.classList.contains("status-completed")) {
          const edit = [...card.querySelectorAll("button")].find(button => /edit \/ move/i.test(button.textContent || ""));
          if (edit) { edit.disabled = true; edit.title = "Undo completion before editing this historical record."; }
        }
      });
    }

    function openSafeEditor(card, session) {
      card.querySelector(".gco-safe-session-editor")?.remove();
      const model = readModel(root.localStorage);
      if (!model) return showNote(card, "Your saved timetable could not be read safely. No change was made.", true);
      const form = doc.createElement("form"); form.className = "gco-safe-session-editor"; form.noValidate = true;
      const heading = doc.createElement("strong"); heading.textContent = session.status === "missed" ? "Reschedule missed session" : "Edit study session";
      form.appendChild(heading);
      const field = (caption, control) => { const label = doc.createElement("label"); label.className = "gco-safe-editor-field"; const span = doc.createElement("span"); span.textContent = caption; label.append(span, control); form.appendChild(label); return control; };
      let daySelect = null, dateInput = null;
      if (session.date) {
        dateInput = doc.createElement("input"); dateInput.type = "date"; dateInput.min = localISO(); dateInput.value = session.date;
        field("Date", dateInput);
      } else {
        daySelect = doc.createElement("select");
        DAYS.forEach(day => { const option = doc.createElement("option"); option.value = day; option.textContent = ({Sun:"Sunday",Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday"})[day]; daySelect.appendChild(option); });
        daySelect.value = session.day; field("Repeats on", daySelect);
      }
      const timeInput = doc.createElement("input"); timeInput.type = "time"; timeInput.value = minutesToTime(Number(session.startMinutes) || 0); field("Start time", timeInput);
      const durationSelect = doc.createElement("select");
      [5,10,15,20,25,30,40,45,50,60,75,90,120,150,180,240].forEach(value => { const option = doc.createElement("option"); option.value = String(value); option.textContent = `${value} minutes`; durationSelect.appendChild(option); });
      durationSelect.value = String(session.durationMinutes || 25); field("Duration", durationSelect);
      const subjectInput = doc.createElement("input"); subjectInput.type = "text"; subjectInput.maxLength = 60; subjectInput.value = session.subject || ""; subjectInput.disabled = session.kind === "break"; field("Subject", subjectInput);
      const topicInput = doc.createElement("input"); topicInput.type = "text"; topicInput.maxLength = 120; topicInput.value = session.topic || ""; field("Topic or activity", topicInput);
      const message = doc.createElement("p"); message.className = "gco-safe-editor-message"; message.setAttribute("role", "status"); form.appendChild(message);
      const actions = doc.createElement("div"); actions.className = "gco-safe-editor-actions";
      const save = doc.createElement("button"); save.type = "submit"; save.className = "btn small"; save.textContent = "Save changes";
      const cancel = doc.createElement("button"); cancel.type = "button"; cancel.className = "btn secondary small"; cancel.textContent = "Cancel";
      cancel.addEventListener("click", () => form.remove()); actions.append(save, cancel); form.appendChild(actions);
      form.addEventListener("submit", event => {
        event.preventDefault();
        const latest = readModel(root.localStorage);
        if (!latest) { message.textContent = "Your saved timetable could not be read safely. No change was made."; return; }
        const result = prepareSessionEdit({
          sessions: latest.sessions, sessionId: session.id,
          date: dateInput?.value, day: daySelect?.value,
          startMinutes: timeToMinutes(timeInput.value), durationMinutes: Number(durationSelect.value),
          subject: subjectInput.value, topic: topicInput.value, now: new Date()
        });
        if (!result.ok) {
          const errors = {
            "session-not-found": "This session no longer exists. Refresh the timetable.",
            "completed-session": "Completed records are protected. Undo completion before editing.",
            "invalid-time-or-duration": "Check the start time and duration. Sessions cannot run past midnight.",
            "invalid-date": "Choose a valid date.", "past-date": "Choose today or a future date.",
            "past-time": "That start time has already passed today. Choose a later time or date.",
            "invalid-day": "Choose a valid weekday.", "missing-subject-or-topic": "Enter a subject and a specific topic.",
            "overlaps-missed-history": "That time overlaps the original missed session. Choose another time so the missed record and rescheduled session remain distinct.",
            "conflict": `This change conflicts with ${result.conflict?.title || result.conflict?.subject || "another timetable block"}. Choose another date or time.`
          };
          message.textContent = errors[result.reason] || "This change could not be saved.";
          message.classList.add("is-error"); return;
        }
        latest.sessions = result.sessions;
        if (!writeModel(latest, root.localStorage)) { message.textContent = "The browser could not save this change. Your previous timetable remains unchanged."; return; }
        root.location.reload();
      });
      card.appendChild(form);
      form.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function noteConflictMessage(message, error = true) {
      const host = doc.getElementById("manualSessionMessage");
      if (host) { host.textContent = message; host.classList.toggle("is-error", Boolean(error)); }
    }

    function handleManualSessionSubmit(event) {
      if (event.target?.id !== "manualSessionForm") return;
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      const model = readModel(root.localStorage);
      if (!model) return noteConflictMessage("Your saved timetable could not be read safely. No change was made.");
      const kind = doc.getElementById("manualKind")?.value || "study";
      const result = prepareManualSession({
        now: new Date(), kind,
        subject: doc.getElementById("manualSubject")?.value || "",
        topic: doc.getElementById("manualTopic")?.value || "",
        slot: {
          date: doc.getElementById("manualDate")?.value || "",
          start: doc.getElementById("manualTime")?.value || "",
          duration: Number(doc.getElementById("manualDuration")?.value)
        },
        existingSessions: model.sessions
      });
      if (!result.ok) {
        if (result.reason === "conflict") {
          const conflict = result.conflict;
          return noteConflictMessage(`That time overlaps ${conflict?.title || conflict?.subject || "another block"} on ${conflict?.date || "the selected weekday"}. Choose a different date or time.`);
        }
        return noteConflictMessage(result.message || (result.reason === "missing-subject-or-topic" ? "Choose a subject and enter a topic or activity." : "Check the date, start time and duration."));
      }
      model.sessions.push(result.session);
      if (!writeModel(model, root.localStorage)) return noteConflictMessage("The browser could not save this block. Your previous timetable remains unchanged.");
      root.location.reload();
    }

    function captureSessionAction(event) {
      const button = event.target?.closest?.("button"); if (!button) return;
      const card = button.closest(".timetable-session-card[data-session-id]"); if (!card) return;
      const id = card.dataset.sessionId;
      const model = readModel(root.localStorage); if (!model) return;
      const session = model.sessions.find(item => String(item.id) === String(id)); if (!session) return;
      const label = (button.textContent || "").trim().toLowerCase();

      if (/edit \/ move|reschedule \/ edit/.test(label)) {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        if (session.status === "completed") return showNote(card, "This completed record is protected. Choose Undo completion before changing its date, time or details.");
        return openSafeEditor(card, session);
      }

      if (label.includes("undo completion")) {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        if (!root.confirm("Undo this completion? The session will return to planned status; its record and ID will be retained.")) return;
        session.status = "planned"; session.completedAt = ""; delete session.statusChangedAt;
        if (writeModel(model, root.localStorage)) root.location.reload();
        else showNote(card, "The browser could not save the change. Your completed record remains unchanged.", true);
        return;
      }

      const requested = label.includes("mark complete") ? "completed" : label.includes("mark missed") ? "missed" : "";
      if (requested && session.status === "planned") {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        const now = new Date();
        if (requested === "missed" && session.date) {
          const start = new Date(`${session.date}T${minutesToTime(session.startMinutes)}:00`);
          if (Number.isNaN(start.getTime()) || now < start) return showNote(card, "This session has not started yet. Mark it missed after its scheduled time.");
        }
        if (!session.date) {
          const result = splitWeeklySession(model, id, requested, now);
          if (!result.ok) return showNote(card, typeof result.reason === "string" ? result.reason : "This weekly occurrence could not be recorded.");
        } else {
          session.status = requested;
          session.completedAt = requested === "completed" ? now.toISOString() : "";
          session.statusChangedAt = now.toISOString();
        }
        if (writeModel(model, root.localStorage)) root.location.reload();
        else showNote(card, "The change could not be saved. Your previous timetable remains unchanged.", true);
        return;
      }

      if (label === "delete") {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        const linkedIds = resourceLinkedSessionIds(root.localStorage, model.sessions);
        if (!linkedIds) return showNote(card, "The Resource Centre could not be read safely, so this session was kept. Check the Resource Centre before deleting it.");
        if (linkedIds.has(String(id))) return showNote(card, "This session has Resource Centre links. Unlink its saved resources first if you want to delete the session.");
        if (!root.confirm("Delete this timetable record permanently? This removes only the selected session. Consider exporting a workspace backup first.")) return;
        model.sessions = model.sessions.filter(item => String(item.id) !== String(id));
        if (writeModel(model, root.localStorage)) root.location.reload();
        else showNote(card, "The browser could not delete this record. Nothing was changed.", true);
      }
    }

    const migrationModel = readModel(root.localStorage);
    if (migrationModel) {
      const migration = migrateLegacyWeeklyHistory(migrationModel, new Date());
      if (migration.changed && writeModel(migrationModel, root.localStorage)) root.location.reload();
    }

    if (weeklyHost && root.MutationObserver) {
      const observer = new root.MutationObserver(() => { refreshCardIds(); focusRequestedSession(); });
      observer.observe(weeklyHost, { childList: true });
    }
    doc.addEventListener("click", captureSessionAction, true);
    doc.addEventListener("submit", handleManualSessionSubmit, true);

    const removeGenerated = doc.getElementById("clearGeneratedSessions");
    removeGenerated?.addEventListener("click", event => {
      event.preventDefault(); event.stopImmediatePropagation();
      const model = readModel(root.localStorage); if (!model) return;
      const linkedIds = resourceLinkedSessionIds(root.localStorage, model.sessions);
      if (!linkedIds) { root.alert("The Resource Centre could not be read safely. No timetable sessions were removed."); return; }
      const removable = removableGeneratedSessions(model.sessions, new Date(), linkedIds);
      const protectedCount = model.sessions.filter(item => item && item.source === "generated" && item.status === "planned" && isFuturePlannedOccurrence(item, new Date()) && linkedIds.has(String(item.id))).length;
      if (!removable.length) { root.alert(protectedCount ? `${protectedCount} future planned generated session(s) are being kept because they have Resource Centre links. Unlink those resources first if you want to remove the sessions.` : "There are no future planned generated sessions to remove. Completed, missed and historical records are kept."); return; }
      if (!root.confirm(`Remove ${removable.length} future planned generated session(s)? Completed, missed, historical, manually added and resource-linked sessions will be kept${protectedCount ? `, including ${protectedCount} with resource links` : ""}.`)) return;
      const ids = new Set(removable.map(item => item.id));
      model.sessions = model.sessions.filter(item => !ids.has(item.id));
      if (writeModel(model, root.localStorage)) root.location.reload();
    }, true);
    const clearAll = doc.getElementById("clearAllWeeklySessions");
    if (clearAll) {
      clearAll.textContent = "Clear future planned sessions";
      clearAll.addEventListener("click", event => {
        event.preventDefault(); event.stopImmediatePropagation();
        const model = readModel(root.localStorage); if (!model) return;
        const linkedIds = resourceLinkedSessionIds(root.localStorage, model.sessions);
        if (!linkedIds) { root.alert("The Resource Centre could not be read safely. No timetable sessions were removed."); return; }
        const removable = removablePlannedSessions(model.sessions, new Date(), linkedIds);
        const protectedCount = model.sessions.filter(item => item && item.status === "planned" && isFuturePlannedOccurrence(item, new Date()) && linkedIds.has(String(item.id))).length;
        if (!removable.length) { root.alert(protectedCount ? `${protectedCount} future planned session(s) have Resource Centre links and were kept. Unlink those resources first if you want to clear the sessions.` : "There are no future planned sessions to clear. Historical records are kept."); return; }
        if (!root.confirm(`Clear ${removable.length} future planned session(s)? Completed, missed, historical and resource-linked records will be preserved${protectedCount ? `, including ${protectedCount} with resource links` : ""}.`)) return;
        const ids = new Set(removable.map(item => item.id)); model.sessions = model.sessions.filter(item => !ids.has(item.id));
        if (writeModel(model, root.localStorage)) root.location.reload();
      }, true);
    }
    focusRequestedSession();
  }


  function completeSessionFromActivity(sessionId, now = new Date(), storage = typeof localStorage !== "undefined" ? localStorage : null, focusSeconds = 0) {
    const model = readModel(storage);
    if (!model) return { ok: false, reason: "planner-data-unavailable" };
    const session = model.sessions.find(item => String(item.id) === String(sessionId));
    if (!session || session.kind === "break" || session.status !== "planned") return { ok: false, reason: "session-not-planned" };
    const stamp = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
    let templateId = "";
    if (!session.date) {
      const result = splitWeeklySession(model, sessionId, "completed", now instanceof Date ? now : new Date(now));
      if (!result.ok) return { ok: false, reason: result.reason || "weekly-completion-failed" };
      result.occurrence.actualFocusSeconds = Math.max(0, Number(focusSeconds) || 0);
      result.occurrence.completionSource = "study-session-timer";
      result.template.actualFocusSeconds = 0;
      templateId = String(result.template.id);
    } else {
      session.status = "completed";
      session.completedAt = stamp;
      session.statusChangedAt = stamp;
      session.actualFocusSeconds = Math.max(0, Number(focusSeconds) || 0);
      session.completionSource = "study-session-timer";
    }
    if (!writeModel(model, storage)) return { ok: false, reason: "planner-save-failed" };
    return { ok: true, sessionId: String(sessionId), templateId };
  }

  function installProgress(root) {
    const doc = root.document;
    if (!doc.getElementById("progressPage") || doc.documentElement.dataset.gcoCoordinatedProgress === "true") return;
    doc.documentElement.dataset.gcoCoordinatedProgress = "true";
    const label = doc.querySelector("#gcoScheduleProgress .gco-progress-stats");
    if (label) {
      const minutes = [...label.querySelectorAll("div")].find(item => /minutes/i.test(item.querySelector("span")?.textContent || ""));
      if (minutes?.querySelector("span")) minutes.querySelector("span").textContent = "Tracked focus time this week";
    }
    function enhanceEvidence() {
      const host = doc.getElementById("gcoLearningEvidence"); if (!host) return false;
      const outcomes = host.querySelector("#gcoEvidenceOutcome");
      if (outcomes) {
        const labels = { confident: "Understood", practice: "Needs more practice", fundamentals: "Needs fundamentals revisited" };
        [...outcomes.options].forEach(option => {
          if (labels[option.value]) setTextIfChanged(option, labels[option.value]);
        });
      }
      const raw = safeParse(root.localStorage.getItem(EVIDENCE_KEY));
      const records = Array.isArray(raw?.records) ? raw.records : [];
      const regularExport = host.querySelector("#gcoEvidenceExport");
      if (regularExport && !regularExport.dataset.gcoLabelSet) { regularExport.textContent = "Export recent records"; regularExport.dataset.gcoLabelSet = "true"; }
      const actions = host.querySelector(".gco-evidence-actions");
      if (actions && !host.querySelector("#gcoEvidenceExportAll")) {
        const fullExport = doc.createElement("button"); fullExport.type = "button"; fullExport.id = "gcoEvidenceExportAll"; fullExport.className = "btn secondary"; fullExport.textContent = "Export full learning history";
        fullExport.addEventListener("click", () => {
          const latest = safeParse(root.localStorage.getItem(EVIDENCE_KEY));
          if (!latest || !Array.isArray(latest.records)) { const intro = host.querySelector(".gco-evidence-message"); if (intro) intro.textContent = "The full learning history could not be read. No export was created."; return; }
          const bundle = { product: "GCSE ONTRACK", backupType: "full-learning-evidence", version: 1, exportedAt: new Date().toISOString(), records: latest.records };
          const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob); const link = doc.createElement("a"); link.href = url; link.download = `gcse-ontrack-learning-history-${localISO()}.json`; link.click();
          root.setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        actions.appendChild(fullExport);
      }
      let historyNote = host.querySelector(".gco-evidence-history-note");
      if (records.length > 500) {
        if (!historyNote) { historyNote = doc.createElement("p"); historyNote.className = "gco-evidence-history-note"; host.querySelector(".gco-evidence-list-head")?.insertAdjacentElement("afterend", historyNote); }
        const noteText = `Your complete history of ${records.length} records is preserved. The on-page topic list shows the 500 most recent records; use “Export full learning history” to keep every record.`;
        setTextIfChanged(historyNote, noteText);
      } else if (historyNote) historyNote.remove();
      host.querySelectorAll(".gco-evidence-card").forEach(card => {
        const pill = card.querySelector(".gco-evidence-pill");
        if (pill) {
          const pillText = card.classList.contains("outcome-confident") ? "Understood" : card.classList.contains("outcome-practice") ? "Needs more practice" : card.classList.contains("outcome-fundamentals") ? "Needs fundamentals revisited" : pill.textContent;
          setTextIfChanged(pill, pillText);
        }
        if (card.querySelector(".gco-evidence-strength")) return;
        const title = card.querySelector(".gco-evidence-card-top > div")?.textContent || "";
        const split = title.split(" · "); if (split.length < 2) return;
        const stats = scoreEvidence(records, split[0], split.slice(1).join(" · "));
        const line = doc.createElement("p"); line.className = "gco-evidence-strength";
        line.textContent = stats.scoredCount
          ? `Score evidence: ${stats.average}% average across ${stats.scoredCount} scored attempt(s). ${stats.priority}. This informs review priority; it is not a grade prediction or proof of mastery.`
          : `${stats.priority}. Add marks from repeated practice to build a clearer evidence trend; the learning status remains your recorded judgement.`;
        card.appendChild(line);
      });
      const intro = host.querySelector(".gco-evidence-heading p");
      if (intro && !intro.dataset.gcoEvidenceNote) { intro.textContent = "Record the result and its evidence. Repeated marks and review dates help prioritise what to revisit; ONTRACK does not treat a single score as proof of mastery."; intro.dataset.gcoEvidenceNote = "true"; }
      return true;
    }
    const attachEvidenceObserver = () => {
      const host = doc.getElementById("gcoLearningEvidence");
      if (!host) return false;
      enhanceEvidence();
      const list = host.querySelector("#gcoEvidenceList");
      if (list && root.MutationObserver && !list.dataset.gcoEnhancementObserver) {
        const observer = new root.MutationObserver(() => enhanceEvidence());
        observer.observe(list, { childList: true });
        list.dataset.gcoEnhancementObserver = "true";
      }
      return true;
    };
    if (!attachEvidenceObserver() && root.MutationObserver) {
      const waitRoot = doc.querySelector(".container") || doc.body;
      const observer = new root.MutationObserver(() => {
        if (attachEvidenceObserver()) observer.disconnect();
      });
      observer.observe(waitRoot, { childList: true, subtree: true });
    }
    const minuteCaption = [...doc.querySelectorAll(".gco-progress-stats span")].find(item => /minutes completed/i.test(item.textContent || ""));
    if (minuteCaption) minuteCaption.textContent = "Tracked focus time this week";
  }

  function install(root) {
    const doc = root.document;
    // Repair only the exact, known first-run shape written by the legacy
    // course-preference initializer. All other invalid stores remain untouched.
    bootstrapAutoCourseOnlyModel(root.localStorage);
    const page = (doc.body.dataset.gcoPage || root.location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (page === "index" || page === "index.html" || doc.getElementById("gcoHomeDashboard")) installHome(root);
    if (page === "plan" || page === "plan.html" || doc.getElementById("studyPlanForm")) installPlanner(root);
    if (page === "timetable" || page === "timetable.html" || doc.getElementById("timetablePage")) installTimetable(root);
    if (page === "progress" || page === "progress.html" || doc.getElementById("progressPage")) installProgress(root);
  }

  return Object.freeze({
    validateSlots, overlaps, findConflict, sessionSteps, evidencePriority, preparePlanSessions, prepareSubjectPlans, parseSpecificTopicEntries, compactCourseTopicEntries,
    setTextIfChanged, markRequestedSessionHandled,
    validModel, readModel, writeModel, bootstrapAutoCourseOnlyModel, examDateForPurpose, rankTopicsByEvidence, completeSessionFromActivity,
    historySites: HISTORY_SITES, historyPeriods: HISTORY_PERIODS, historyEnvironmentTopics, requiredPracticalsFor,
    combinedScienceRequiredPracticals: COMBINED_SCIENCE_REQUIRED_PRACTICALS,
    combinedScienceTrilogyRequiredPracticals: COMBINED_SCIENCE_TRILOGY_REQUIRED_PRACTICALS,
    getHomeCandidates, chooseHomeAction, sessionsForHomeWeek, occurrenceForWeeklySession, splitWeeklySession, nextWeeklyOccurrenceDate, nextTemplateOccurrenceDate,
    removableGeneratedSessions, removablePlannedSessions, countProtectedGeneratedSessions, resourceLinkedSessionIds, isFuturePlannedOccurrence, scoreEvidence, weeklySubjectForSlot, prepareSessionEdit, prepareManualSession, migrateLegacyWeeklyHistory, findWeeklyConflict, install
  });
});
