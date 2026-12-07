const test = require("node:test");
const assert = require("node:assert/strict");
const planner = require("../js/auto-course-planner.js");

test("AQA Combined Science keeps the Trilogy and Synergy checkpoint maps separate", () => {
  const trilogy = planner.buildTopicList("Combined Science", { combinedScienceVariant: "8464" });
  const synergy = planner.buildTopicList("Combined Science", { combinedScienceVariant: "8465" });
  assert.equal(trilogy.length, 24);
  assert.equal(trilogy.filter(topic => topic.startsWith("Biology —")).length, 7);
  assert.equal(trilogy.filter(topic => topic.startsWith("Chemistry —")).length, 10);
  assert.equal(trilogy.filter(topic => topic.startsWith("Physics —")).length, 7);
  assert.equal(synergy.length, 9);
  assert.match(synergy[0], /^4\.1 Building blocks/);
  assert.match(synergy[7], /^4\.8 Guiding Spaceship Earth/);
  assert.match(synergy[8], /^4\.9 Key ideas/);
});

test("Combined Science requires the exact AQA qualification and an exam tier", () => {
  const incomplete = { combinedScienceVariant: "", tiers: {} };
  assert.match(
    planner.validateCourseSelection(["Combined Science"], { "Combined Science": "AQA" }, incomplete),
    /Foundation or Higher/
  );
  const ready = { combinedScienceVariant: "8465", tiers: { "Combined Science": "Higher" } };
  assert.equal(planner.validateCourseSelection(["Combined Science"], { "Combined Science": "AQA" }, ready), "");
  assert.match(planner.officialCourseUrl("Combined Science", ready), /science-8465/);
});

test("Combined Science cannot be mixed with separate Biology, Chemistry or Physics", () => {
  const prefs = { combinedScienceVariant: "8464", tiers: { "Combined Science": "Foundation" } };
  assert.match(
    planner.validateCourseSelection(["Combined Science", "Biology"], { "Combined Science": "AQA", Biology: "AQA" }, prefs),
    /either Combined Science or separate Biology/
  );
});

test("AQA History requires all four school-selected option groups", () => {
  const incomplete = { historyOptions: { period: "AB", widerWorld: "BB" } };
  assert.match(
    planner.validateCourseSelection(["History"], { History: "AQA" }, incomplete),
    /one option in each of the four AQA History sections/
  );
});

test("automatic AQA History mapping is limited to the user's specified route", () => {
  const supported = { historyOptions: { period: "AB", widerWorld: "BB", thematic: "AA", britishDepth: "BC" } };
  assert.equal(planner.buildTopicList("History", supported).length, 21);
  assert.equal(planner.validateCourseSelection(["History"], { History: "AQA" }, supported), "");

  const otherValidRoute = { historyOptions: { period: "AA", widerWorld: "BA", thematic: "AB", britishDepth: "BA" } };
  assert.deepEqual(planner.buildTopicList("History", otherValidRoute), []);
  assert.match(
    planner.validateCourseSelection(["History"], { History: "AQA" }, otherValidRoute),
    /Switch to manual topics/
  );
});

test("normalising older course preferences preserves the legacy tier and cursor data", () => {
  const prefs = planner.normalisePrefs({
    enabled: true,
    tier: "Higher",
    cursors: { Foundation: 2, Higher: 4 },
    literatureTexts: { shakespeare: "Macbeth" }
  });
  assert.equal(prefs.enabled, true);
  assert.equal(prefs.tiers.Biology, "Higher");
  assert.deepEqual(prefs.cursors.Biology, { Foundation: 2, Higher: 4 });
  assert.equal(prefs.literatureTexts.shakespeare, "Macbeth");
});
