/* GCSE ONTRACK — topic-level learning evidence.
 * Stores learning outcomes independently from subject confidence and timetable data.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) {
    const start = () => api.install(root);
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const KEY = "gcoLearningEvidence_v1";
  const VERSION = 1;
  const OUTCOMES = ["confident", "practice", "fundamentals"];
  const METHODS = ["retrieval", "exam-question", "past-paper", "teach-back", "other"];

  function isoToday(now = new Date()) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function addDaysISO(value, amount) {
    const [y, m, d] = String(value).split("-").map(Number);
    const next = new Date(y, m - 1, d);
    next.setDate(next.getDate() + amount);
    return isoToday(next);
  }
  function clean(value, max = 500) { return String(value == null ? "" : value).trim().slice(0, max); }
  function normaliseRecord(item) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const subject = clean(item.subject, 60), topic = clean(item.topic, 120);
    if (!subject || !topic) return null;
    const outcome = OUTCOMES.includes(item.outcome) ? item.outcome : "practice";
    const method = METHODS.includes(item.method) ? item.method : "other";
    const score = item.score === "" || item.score == null ? null : Number(item.score);
    const maxScore = item.maxScore === "" || item.maxScore == null ? null : Number(item.maxScore);
    const validScore = score !== null && maxScore !== null && Number.isFinite(score) && Number.isFinite(maxScore) && maxScore > 0 && score >= 0 && score <= maxScore;
    const reviewedAt = clean(item.reviewedAt, 40);
    const nextReview = /^\d{4}-\d{2}-\d{2}$/.test(String(item.nextReview || "")) ? String(item.nextReview) : "";
    return {
      id: /^[A-Za-z0-9_-]{1,120}$/.test(String(item.id || "")) ? String(item.id) : `evidence_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      subject, topic, outcome, method,
      score: validScore ? score : null,
      maxScore: validScore ? maxScore : null,
      note: clean(item.note, 1000),
      nextReview,
      createdAt: clean(item.createdAt, 40) || new Date().toISOString(),
      reviewedAt
    };
  }
  function normaliseStore(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.version !== VERSION) return { version: VERSION, records: [] };
    return { version: VERSION, records: (Array.isArray(raw.records) ? raw.records : []).map(normaliseRecord).filter(Boolean).slice(-500) };
  }
  function nextReviewFor(outcome, date = isoToday()) {
    return addDaysISO(date, outcome === "confident" ? 7 : outcome === "practice" ? 3 : 1);
  }
  function latestByTopic(records) {
    const latest = new Map();
    (Array.isArray(records) ? records : []).forEach(record => {
      const item = normaliseRecord(record);
      if (!item) return;
      const key = `${item.subject.toLowerCase()}\u0000${item.topic.toLowerCase()}`;
      const old = latest.get(key);
      if (!old || String(item.createdAt).localeCompare(String(old.createdAt)) >= 0) latest.set(key, item);
    });
    return [...latest.values()].sort((a, b) => a.subject.localeCompare(b.subject) || a.topic.localeCompare(b.topic));
  }

  function install(root) {
    const doc = root.document;
    if ((!doc.getElementById("progressPage") && !doc.getElementById("quickActions")) || doc.getElementById("gcoLearningEvidence")) return;
    const $ = id => doc.getElementById(id);
    const el = (tag, cls, value) => { const x = doc.createElement(tag); if (cls) x.className = cls; if (value !== undefined) x.textContent = String(value); return x; };
    const button = (label, cls, fn) => { const b = el("button", cls || "btn secondary small", label); b.type = "button"; b.addEventListener("click", fn); return b; };
    const read = () => {
      try { return normaliseStore(JSON.parse(root.localStorage.getItem(KEY) || "null")); }
      catch (_) { return { version: VERSION, records: [] }; }
    };
    const save = data => {
      try { root.localStorage.setItem(KEY, JSON.stringify(normaliseStore(data))); return true; }
      catch (error) { console.error("GCSE ONTRACK learning evidence could not be saved.", error); return false; }
    };
    const model = (() => { try { return JSON.parse(root.localStorage.getItem("gcoStudyPlanner_v1") || "{}"); } catch (_) { return {}; } })();
    const allSessions = Array.isArray(model.sessions) ? model.sessions : [];
    const subjects = Array.isArray(model.subjects) ? model.subjects : [];
    const subjectNames = [...new Set([...subjects.map(x => x && x.name), ...allSessions.map(x => x && x.subject)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const topicMap = new Map();
    subjects.forEach(item => {
      if (!item || !item.name) return;
      topicMap.set(item.name, new Set(Array.isArray(item.topics) ? item.topics.filter(Boolean) : []));
    });
    allSessions.forEach(item => {
      if (!item || !item.subject || !item.topic) return;
      if (!topicMap.has(item.subject)) topicMap.set(item.subject, new Set());
      topicMap.get(item.subject).add(item.topic);
    });

    const section = el("section", "panel gco-learning-evidence");
    section.id = "gcoLearningEvidence";
    section.innerHTML = `
      <div class="gco-evidence-heading"><span class="gco-kicker">LEARNING, NOT JUST ACTIVITY</span><h2>Topic learning record</h2><p>After practice, record what the evidence tells you. ONTRACK will use it to show which topics need more attention.</p></div>
      <div class="gco-evidence-stats" aria-live="polite">
        <div><strong id="gcoEvidenceTracked">0</strong><span>Topics tracked</span></div>
        <div><strong id="gcoEvidencePractice">0</strong><span>Need practice</span></div>
        <div><strong id="gcoEvidenceFundamentals">0</strong><span>Revisit basics</span></div>
        <div><strong id="gcoEvidenceDue">0</strong><span>Reviews due</span></div>
      </div>
      <form id="gcoEvidenceForm" class="gco-evidence-form" novalidate>
        <div class="gco-evidence-form-title"><h3>Record a topic result</h3><p>One honest record is more useful than guessing a grade.</p></div>
        <div class="gco-evidence-fields gco-evidence-primary-fields">
          <label>Subject<select id="gcoEvidenceSubject" required><option value="">Choose a subject</option></select></label>
          <label>Topic<input id="gcoEvidenceTopic" list="gcoEvidenceTopics" maxlength="120" required placeholder="e.g. Algebraic fractions"><datalist id="gcoEvidenceTopics"></datalist></label>
          <label class="gco-evidence-outcome-field">What did you find?<select id="gcoEvidenceOutcome" required><option value="practice">I understand it, but need more practice</option><option value="fundamentals">I need to revisit the fundamentals</option><option value="confident">I can explain and apply this confidently</option></select></label>
        </div>
        <details class="gco-evidence-more"><summary>Add evidence details (optional)</summary><div class="gco-evidence-fields">
          <label>What did you use?<select id="gcoEvidenceMethod"><option value="retrieval">Closed-book recall</option><option value="exam-question">Exam-style questions</option><option value="past-paper">Past-paper questions</option><option value="teach-back">Explained it without notes</option><option value="other">Other practice</option></select></label>
          <label>Score (optional)<span class="gco-evidence-score"><input id="gcoEvidenceScore" type="number" min="0" max="1000" step="1" inputmode="numeric" placeholder="e.g. 6"><span>out of</span><input id="gcoEvidenceMax" type="number" min="1" max="1000" step="1" inputmode="numeric" placeholder="10"></span></label>
          <label>Review again on<input id="gcoEvidenceReview" type="date"></label>
          <label class="gco-evidence-notes">What should you remember or fix? <span class="gco-field-optional">(optional)</span><textarea id="gcoEvidenceNote" rows="2" maxlength="1000" placeholder="A mistake to correct, a step to practise or a point you can now explain."></textarea></label>
        </div></details>
        <p id="gcoEvidenceMessage" class="gco-evidence-message" role="status" aria-live="polite"></p>
        <div class="gco-evidence-actions"><button class="btn" type="submit">Save learning record</button><button id="gcoEvidenceReset" class="btn secondary" type="button">Clear form</button><button id="gcoEvidenceExport" class="btn secondary" type="button">Export records</button></div>
      </form>
      <div class="gco-evidence-list-head"><div><h3>Your topic picture</h3><p>Latest record for each subject and topic.</p></div><label>Show<select id="gcoEvidenceFilter"><option value="all">All topics</option><option value="practice">Need practice</option><option value="fundamentals">Revisit fundamentals</option><option value="due">Review due</option><option value="confident">Confident</option></select></label></div>
      <div id="gcoEvidenceList" class="gco-evidence-list" aria-live="polite"></div>
    `;
    const primaryGrid = doc.getElementById("quickActions")?.closest(".grid.grid2");
    const mistake = doc.getElementById("mistakeLogTitle")?.closest("section");
    if (primaryGrid) primaryGrid.insertAdjacentElement("afterend", section);
    else if (mistake && mistake.parentNode) mistake.parentNode.insertBefore(section, mistake);
    else doc.querySelector("#quickActions")?.parentNode?.insertAdjacentElement("afterend", section);

    const subjectSelect = $("gcoEvidenceSubject"), topicInput = $("gcoEvidenceTopic"), topicList = $("gcoEvidenceTopics");
    const outcomeSelect = $("gcoEvidenceOutcome"), reviewInput = $("gcoEvidenceReview"), form = $("gcoEvidenceForm"), message = $("gcoEvidenceMessage");
    const statusText = outcome => outcome === "confident" ? "Confident · check again later" : outcome === "practice" ? "Needs more practice" : "Revisit fundamentals";
    const outcomeHint = outcome => outcome === "confident" ? "A later retrieval check will help confirm it stays secure." : outcome === "practice" ? "Use focused exam questions and correct the mistakes." : "Return to one clear explanation or worked example before harder questions.";
    function populateSubjects() {
      const current = subjectSelect.value;
      subjectSelect.replaceChildren();
      const blank = el("option", "", "Choose a subject"); blank.value = ""; subjectSelect.appendChild(blank);
      subjectNames.forEach(name => { const option = el("option", "", name); option.value = name; subjectSelect.appendChild(option); });
      if (subjectNames.includes(current)) subjectSelect.value = current;
      updateTopics();
    }
    function updateTopics() {
      topicList.replaceChildren();
      const topics = topicMap.get(subjectSelect.value);
      if (topics) [...topics].sort().forEach(topic => { const option = el("option", ""); option.value = topic; topicList.appendChild(option); });
    }
    function setMessage(value, error = false) { message.textContent = value; message.classList.toggle("is-error", error); }
    function render() {
      const data = read();
      const latest = latestByTopic(data.records);
      const today = isoToday();
      const practice = latest.filter(x => x.outcome === "practice").length;
      const fundamentals = latest.filter(x => x.outcome === "fundamentals").length;
      const due = latest.filter(x => x.nextReview && x.nextReview <= today).length;
      $("gcoEvidenceTracked").textContent = latest.length;
      $("gcoEvidencePractice").textContent = practice;
      $("gcoEvidenceFundamentals").textContent = fundamentals;
      $("gcoEvidenceDue").textContent = due;
      const filter = $("gcoEvidenceFilter").value;
      const visible = latest.filter(item => filter === "all" || (filter === "due" ? Boolean(item.nextReview && item.nextReview <= today) : item.outcome === filter));
      const host = $("gcoEvidenceList"); host.replaceChildren();
      if (!visible.length) {
        const empty = el("div", "gco-evidence-empty");
        empty.append(el("strong", "", data.records.length ? "No topics match this view" : "No topic records yet"));
        empty.append(el("p", "", data.records.length ? "Choose another filter to see your saved learning records." : "Complete a study session, then record what your practice showed you."));
        host.appendChild(empty); return;
      }
      visible.forEach(item => {
        const card = el("article", `gco-evidence-card outcome-${item.outcome}`);
        const top = el("div", "gco-evidence-card-top");
        top.append(el("div", "", `${item.subject} · ${item.topic}`), el("span", `gco-evidence-pill outcome-${item.outcome}`, statusText(item.outcome)));
        const score = item.score !== null ? ` · Score ${item.score}/${item.maxScore} (${Math.round(item.score / item.maxScore * 100)}%)` : "";
        const date = new Date(item.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
        const detail = el("p", "gco-evidence-card-detail", `${item.method.replaceAll("-", " ")} · Recorded ${date}${score}`);
        const hint = el("p", "gco-evidence-card-hint", outcomeHint(item.outcome));
        const review = el("p", "gco-evidence-review", item.nextReview ? (item.nextReview <= today ? `Review due · ${item.nextReview}` : `Next review · ${new Date(`${item.nextReview}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`) : "No review date set");
        const actions = el("div", "gco-evidence-card-actions");
        actions.append(button("Update record", "btn secondary small", () => {
          subjectSelect.value = item.subject; updateTopics(); topicInput.value = item.topic;
          outcomeSelect.value = item.outcome; $("gcoEvidenceMethod").value = item.method;
          $("gcoEvidenceScore").value = item.score == null ? "" : item.score;
          $("gcoEvidenceMax").value = item.maxScore == null ? "" : item.maxScore;
          $("gcoEvidenceNote").value = item.note || ""; reviewInput.value = item.nextReview || "";
          setMessage("Update the result and save a new record. Your earlier record remains in the history.");
          form.scrollIntoView({ behavior: "smooth", block: "start" });
        }));
        card.append(top, detail, hint, review);
        if (item.note) card.appendChild(el("p", "gco-evidence-note", item.note));
        card.appendChild(actions); host.appendChild(card);
      });
    }
    function setSuggestedReview() {
      reviewInput.value = nextReviewFor(outcomeSelect.value);
    }
    subjectSelect.addEventListener("change", updateTopics);
    outcomeSelect.addEventListener("change", setSuggestedReview);
    $("gcoEvidenceFilter").addEventListener("change", render);
    $("gcoEvidenceReset").addEventListener("click", () => { form.reset(); reviewInput.value = nextReviewFor(outcomeSelect.value); setMessage(""); });
    form.addEventListener("submit", event => {
      event.preventDefault();
      const subject = clean(subjectSelect.value, 60), topic = clean(topicInput.value, 120), outcome = outcomeSelect.value;
      const method = $("gcoEvidenceMethod").value;
      const scoreRaw = $("gcoEvidenceScore").value.trim(), maxRaw = $("gcoEvidenceMax").value.trim();
      if (!subject || !topic || topic.length < 2 || !OUTCOMES.includes(outcome)) return setMessage("Choose a subject and enter a specific topic before saving.", true);
      if (!METHODS.includes(method)) return setMessage("Choose a valid practice method.", true);
      if ((scoreRaw && !maxRaw) || (!scoreRaw && maxRaw)) return setMessage("Enter both the score and maximum mark, or leave both blank.", true);
      let score = null, maxScore = null;
      if (scoreRaw || maxRaw) {
        score = Number(scoreRaw); maxScore = Number(maxRaw);
        if (!Number.isInteger(score) || !Number.isInteger(maxScore) || score < 0 || maxScore < 1 || score > maxScore || maxScore > 1000) return setMessage("Check the score. It must be a whole number between zero and the maximum mark.", true);
      }
      const nextReview = reviewInput.value || nextReviewFor(outcome);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextReview)) return setMessage("Choose a valid review date.", true);
      const data = read();
      data.records.push(normaliseRecord({
        id: `evidence_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
        subject, topic, outcome, method, score, maxScore,
        note: $("gcoEvidenceNote").value,
        nextReview, createdAt: new Date().toISOString()
      }));
      if (!save(data)) return setMessage("Your learning record could not be saved. Your earlier records have not been changed.", true);
      setMessage(`Saved ${subject} · ${topic}. ${outcomeHint(outcome)}`);
      topicInput.value = ""; $("gcoEvidenceScore").value = ""; $("gcoEvidenceMax").value = ""; $("gcoEvidenceNote").value = "";
      render();
    });
    $("gcoEvidenceExport").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(read(), null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob); const link = el("a", ""); link.href = url; link.download = "gcse-ontrack-learning-evidence.json"; link.click(); URL.revokeObjectURL(url);
    });
    const params = new URLSearchParams(root.location.search || "");
    populateSubjects();
    if (params.get("subject")) subjectSelect.value = params.get("subject");
    updateTopics();
    if (params.get("topic")) topicInput.value = params.get("topic");
    setSuggestedReview();
    render();
    root.GCOLearningEvidence = Object.freeze({ key: KEY, read, save, normaliseRecord, latestByTopic, nextReviewFor });
  }
  return Object.freeze({ key: KEY, normaliseRecord, normaliseStore, nextReviewFor, latestByTopic, install });
});
