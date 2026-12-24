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

test("expanded course topic inference recognises common mapped GCSE areas", () => {
  const cases = [
    ["https://example.org/physics-particle-model", "AQA GCSE Physics particle model lesson", "Physics", "Particle model"],
    ["https://example.org/christmas-carol", "AQA English Literature A Christmas Carol revision", "English Literature", "A Christmas Carol"],
    ["https://example.org/business-market-research", "Edexcel GCSE Business market research worksheet", "Business", "Market research"],
    ["https://example.org/norman-england", "AQA GCSE History Norman England revision", "History", "Norman England"],
    ["https://example.org/it-user-interface", "BTEC Digital Information Technology user interfaces", "IT / Digital IT", "User interfaces"]
  ];
  for (const [url, title, subject, topic] of cases) {
    const result = Core.analyseResource(url, title);
    assert.equal(result.subject, subject, title);
    assert.equal(result.topic, topic, title);
  }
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


test("Combined Science and unambiguous GCSE topic links receive appropriate subject and topic suggestions", () => {
  const combined = Core.analyseResource("https://example.org/aqa-gcse-combined-science-ionic-bonding", "AQA GCSE Combined Science ionic bonding lesson");
  assert.equal(combined.subject, "Combined Science");
  assert.equal(combined.topic, "Bonding and structure");
  assert.equal(combined.confidence, "high");

  const history = Core.analyseResource("https://example.org/germany-1890-1945", "Germany 1890–1945: democracy and dictatorship revision");
  assert.equal(history.subject, "History");
  assert.equal(history.topic, "Germany 1890–1945");

  const maths = Core.analyseResource("https://example.org/standard-form", "GCSE standard form lesson");
  assert.equal(maths.subject, "Maths");
  assert.equal(maths.topic, "Standard form");
});

test("resource-library imports canonicalise tracking variants and reject duplicates across active, archived and deleted records", () => {
  const prepared = Core.prepareLibraryImport([
    { title: "GCSE Biology cells", url: "https://www.example.org/biology-cells/?utm_source=backup#top" },
    { title: "GCSE Biology cells duplicate", url: "https://example.org/biology-cells" },
    { title: "Duplicate deleted GCSE record", url: "https://www.example.net/old/?utm_campaign=backup" },
    { title: "GCSE Chemistry revision", url: "https://www.cognito.org/chemistry" }
  ], [
    { id: "archived-1", url: "https://example.org/biology-cells", archived: true },
    { id: "deleted-1", url: "https://example.net/old", deleted: true }
  ], { idFactory: (_raw, index) => `import-${index}` });
  assert.equal(prepared.counts.added, 1);
  assert.equal(prepared.counts.duplicates, 3);
  assert.equal(prepared.resources[0].url, "https://cognito.org/chemistry");
  assert.equal(prepared.resources[0].id, "import-0");
});

test("resource-library imports reject unrelated, blocked and malformed URLs but keep verifiable academic pages", () => {
  const prepared = Core.prepareLibraryImport([
    { title: "Watch my random social clip", url: "https://www.tiktok.com/@someone/video/123" },
    { title: "Our company services", url: "https://example.org/services" },
    { title: "Unsafe URL", url: "javascript:alert(1)" },
    { title: "AQA GCSE Chemistry ionic bonding lesson", url: "https://example.org/chemistry/ionic-bonding" },
    { title: "BBC news story", url: "https://www.bbc.co.uk/news" },
    { title: "BBC Bitesize Chemistry", url: "https://www.bbc.co.uk/bitesize/guides/chemistry" }
  ], [], { idFactory: (_raw, index) => `accepted-${index}` });
  assert.equal(prepared.counts.added, 2);
  assert.equal(prepared.counts.irrelevant, 3);
  assert.equal(prepared.counts.invalid, 1);
  assert.deepEqual(prepared.resources.map(item => item.title), ["AQA GCSE Chemistry ionic bonding lesson", "BBC Bitesize Chemistry"]);
});

test("resource URL canonicalisation removes sharing metadata but preserves meaningful query parameters", () => {
  assert.equal(
    Core.normalizedResourceUrl("https://www.youtube.com/watch?v=abc&si=sharetoken&utm_source=email#start"),
    "https://youtube.com/watch?v=abc"
  );
  assert.equal(Core.resourceRelevance("https://t.co/abc", "GCSE revision notes").ok, false);
  assert.equal(Core.resourceRelevance("https://example.org/random-page", "A random page").ok, false);
});
