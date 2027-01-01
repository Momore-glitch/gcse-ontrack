const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");

test("legacy timetable enhancers observe schedule-level changes without watching their own nested mutations", () => {
  const observers = [
    ["js/study-planner-phase3.js", "schedule"],
    ["js/study-planner-topic-guides.js", "host"],
    ["js/study-planner-final-refinement.js", "host"],
    ["js/resource-catalogue-hotfix.js", "host"],
    ["js/ontrack-resource-workspace.js", "host"],
    ["js/ontrack-resource-session-links.js", "host"],
    ["js/ontrack-study-activity.js", "host"],
    ["js/ontrack-coordinated-release.js", "weeklyHost"]
  ];
  observers.forEach(([file, target]) => {
    const source = read(file);
    assert.ok(source.includes(`observer.observe(${target}, { childList: true });`), `${file} should observe direct schedule children`);
    assert.ok(!source.includes(`observer.observe(${target}, { childList: true, subtree: true });`), `${file} must not re-observe nested enhancements`);
  });
});

test("timetable resource enhancement shares one resource read and one session index per full pass", () => {
  const workspace = read("js/ontrack-resource-workspace.js");
  const links = read("js/ontrack-resource-session-links.js");
  assert.match(workspace, /function renderCard\(card, session, model, resourceRows = getResources\(\)\)/);
  assert.match(workspace, /const resourceRows = getResources\(\);[\s\S]*?renderCard\(card, session, model, resourceRows\)/);
  assert.match(links, /const sessionsById = new Map\(model\.sessions\.map/);
  assert.match(links, /const resourceRows = readResources\(\);[\s\S]*?renderCard\(card, session, resourceRows\)/);
});

test("calendar renders all visible dates from one planner-model read", () => {
  const source = read("js/ontrack-calendar.js");
  assert.match(source, /const model = loadModel\(\);\s*const allSessions = model\?\.sessions \|\| \[\];/);
  assert.match(source, /sessionsForDate\(allSessions, date\)/);
  assert.doesNotMatch(source, /sessionsForDate\(loadModel\(\)\?\.sessions/);
});

test("core pages expose a main landmark for skip navigation", () => {
  for (const page of ["index.html", "plan.html", "timetable.html", "progress.html", "resources.html"]) {
    const source = read(page);
    assert.match(source, /<main\b[^>]*>/, `${page} should contain a main landmark`);
    assert.match(source, /<\/main>/, `${page} should close its main landmark`);
  }
});

test("Progress evidence enhancements are scoped to the rendered evidence list", () => {
  const release = read("js/ontrack-coordinated-release.js");
  const experience = read("js/ontrack-product-experience.js");
  assert.match(release, /observer\.observe\(list, \{ childList: true \}\)/);
  const linksStart = experience.indexOf("function installEvidencePlanningLinks(root)");
  const linksEnd = experience.indexOf("function installResourceEntryAssist(root)", linksStart);
  const evidenceLinks = experience.slice(linksStart, linksEnd);
  assert.match(evidenceLinks, /observer\.observe\(list, \{ childList: true \}\)/);
  assert.doesNotMatch(evidenceLinks, /observer\.observe\(doc\.body/);
  assert.match(experience, /target\.setAttribute\("tabindex", "-1"\)/);
});


test("edit and move forms retain short duration options without subtree observation", () => {
  const planner = read("js/study-planner.js");
  const createStart = planner.indexOf("function createMoveForm(session)");
  const createEnd = planner.indexOf("function createSessionCard(session)", createStart);
  assert.ok(createStart >= 0 && createEnd > createStart, "createMoveForm should exist");
  const createMoveForm = planner.slice(createStart, createEnd);
  assert.match(createMoveForm, /\[5, 10, 15, 20, 25/);

  const phase3 = read("js/study-planner-phase3.js");
  assert.match(phase3, /new MutationObserver\(\(\) => \{\s*enhanceTimetableCards\(\);\s*\}\)/);
  assert.doesNotMatch(phase3, /querySelectorAll\("\.move-session-form"\)/);
});
