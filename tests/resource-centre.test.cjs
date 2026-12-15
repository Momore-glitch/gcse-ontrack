const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../js/resource-centre-core.js");

test("Cognito homepage is kept as a general learning platform rather than assigned a subject or topic", () => {
  const result = Core.analyseResource("https://www.cognito.org/");
  assert.equal(result.ok, true);
  assert.equal(result.subject, "General");
  assert.equal(result.topic, "");
  assert.equal(result.resourceType, "Learning platform");
  assert.match(result.message, /general learning-site homepage/i);
});

test("a specific video link suggests subject, known topic and video type", () => {
  const result = Core.analyseResource("https://www.youtube.com/watch?v=example", "AQA GCSE Biology - Cell structure lesson");
  assert.equal(result.subject, "Biology");
  assert.equal(result.topic, "Cell structure");
  assert.equal(result.resourceType, "Video lesson");
  assert.equal(result.confidence, "high");
});

test("a flashcard resource is distinguished from a generic learning platform", () => {
  const result = Core.analyseResource("https://quizlet.com/12345/biology-cell-structure", "Biology cell structure flashcards");
  assert.equal(result.subject, "Biology");
  assert.equal(result.topic, "Cell structure");
  assert.equal(result.resourceType, "Flashcards");
});

test("a past-paper PDF is categorised as a past paper while an ordinary revision PDF is not", () => {
  const paper = Core.analyseResource("https://example.org/biology-cell-structure.pdf", "AQA Biology cell structure past paper questions");
  const notes = Core.analyseResource("https://example.org/biology-cell-structure-notes.pdf", "Biology cell structure revision notes");
  assert.equal(paper.resourceType, "Past paper");
  assert.equal(notes.resourceType, "Notes & guide");
});

test("unknown links remain editable general resources instead of receiving an invented topic", () => {
  const result = Core.analyseResource("https://example.org/learning/something-new", "A useful resource");
  assert.equal(result.subject, "General");
  assert.equal(result.topic, "");
  assert.equal(result.confidence, "low");
  assert.match(result.message, /does not identify a clear GCSE subject/i);
});

test("resource normalisation preserves legacy metadata and validates session links", () => {
  const result = Core.normaliseResource({
    id: "saved-1", title: "My biology notes", url: "https://example.org/biology-notes.pdf",
    subject: "Biology", tag: "Cell structure", rating: 8, priority: "High",
    linkedSessionIds: ["session-a", "session-a", "session-b"], customLegacyField: "keep me"
  });
  assert.equal(result.id, "saved-1");
  assert.equal(result.topic, "Cell structure");
  assert.equal(result.tag, "Cell structure");
  assert.equal(result.rating, 5);
  assert.deepEqual(result.linkedSessionIds, ["session-a", "session-b"]);
  assert.equal(result.customLegacyField, "keep me");
});

test("adding and removing a session link is idempotent", () => {
  const linked = Core.setSessionLinked(["session-a"], "session-b", true);
  assert.deepEqual(linked.sort(), ["session-a", "session-b"]);
  assert.deepEqual(Core.setSessionLinked(linked, "session-a", false), ["session-b"]);
  assert.deepEqual(Core.setSessionLinked(linked, "session-b", true), linked);
});

test("unsafe and credential-bearing URLs are rejected", () => {
  assert.equal(Core.safeUrl("javascript:alert(1)"), "");
  assert.equal(Core.safeUrl("https://user:pass@example.org/path"), "");
  assert.equal(Core.safeUrl("https://example.org/path"), "https://example.org/path");
});


test("a resource linked to a missed session is shown against its rescheduled replacement", () => {
  const sessions = [
    { id: "missed-a", status: "missed", subject: "Maths", topic: "Algebra" },
    { id: "rescheduled-a", status: "planned", subject: "Maths", topic: "Algebra", rescheduledFromId: "missed-a", rescheduledFromIds: ["missed-a"] }
  ];
  const resource = { linkedSessionIds: ["missed-a"] };
  assert.deepEqual(Core.linkedSessionsForResource(sessions, resource).map(item => item.id), ["rescheduled-a"]);
});

test("the Resource Centre link dialog recognises and removes inherited reschedule links", () => {
  const replacement = { id: "rescheduled-b", rescheduledFromId: "missed-b", rescheduledFromIds: ["older-b", "missed-b"] };
  const selected = ["older-b", "missed-b", "unrelated"] ;
  assert.ok(Core.sessionLinkIds(replacement).some(id => selected.includes(id)));
  assert.deepEqual(Core.setSessionAssociated(selected, replacement, false), ["unrelated"]);
});
