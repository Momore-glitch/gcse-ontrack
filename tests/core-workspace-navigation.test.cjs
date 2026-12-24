const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");

test("shared navigation exposes four core destinations and keeps resources in More", () => {
  const shell = read("js/ontrack-shell.js");
  assert.match(shell, /const PRIMARY_LINKS = \[\s*\["index\.html", "Home"\],\s*\["plan\.html", "Planner"\],\s*\["timetable\.html", "Timetable"\],\s*\["progress\.html", "Progress"\]\s*\]/);
  assert.match(shell, /const MORE_LINKS = \[\["resources\.html", "Resource Centre"\]\]/);
  assert.doesNotMatch(shell, /\["mission\.html", "Focused study session"\]/);
});

test("core workspace enhancement and styles are loaded by the shared shell", () => {
  const shell = read("js/ontrack-shell.js");
  assert.match(shell, /css\/ontrack-core-workspace\.css/);
  assert.match(shell, /js\/ontrack-core-workspace\.js/);
});

test("homepage composition helper stays out of Planner, Timetable and Progress DOM", () => {
  const experience = read("js/ontrack-core-workspace.js");
  assert.match(experience, /if \(page === \"index\" \|\| page === \"index\.html\"\) enhanceHome\(doc\)/);
  assert.doesNotMatch(experience, /enhancePlanner|enhanceTimetable|enhanceProgress|availability-list|manual-session-panel|quickActions|mistakeLogForm|historyList/);
  assert.doesNotMatch(experience, /localStorage\.(?:setItem|removeItem)|gcoStudyPlanner_v1/);
});

test("the mobile dock reduces to the four core destinations", () => {
  const css = read("css/ontrack-core-workspace.css");
  assert.match(css, /grid-template-columns:repeat\(4,minmax\(0,1fr\)\)!important/);
  assert.match(css, /a\[href="resources\.html"\]\{display:none!important\}/);
  assert.match(css, /gco-needs-attention/);
});


test("the homepage policy does not impose an expiry window on outstanding sessions", () => {
  const policy = read("js/home-action-policy.js");
  assert.match(policy, /function pickNextAction/);
  assert.match(policy, /candidate\.status !== "planned"/);
  assert.doesNotMatch(policy, /MAX_RECENT_ACTION_AGE_DAYS/);
});


test("shared navigation preserves nested Resource Centre Library, Archive and Recycle Bin tabs", () => {
  const shell = read("js/ontrack-shell.js");
  const resources = read("resources.html");
  assert.ok(shell.includes("const existingMainNav = [...host.children].find"));
  assert.ok(!shell.includes('doc.querySelectorAll("nav")'));
  assert.match(resources, /<nav class="rc-view-tabs"/);
  assert.match(resources, /data-rc-view="active"/);
  assert.match(resources, /data-rc-view="archive"/);
  assert.match(resources, /data-rc-view="bin"/);
});


test("legacy timetable resource settings insert beside weeklySchedule in its actual parent", () => {
  const workspace = fs.readFileSync(path.join(__dirname, "..", "js/ontrack-resource-workspace.js"), "utf8");
  assert.match(workspace, /const parent = host\.parentElement;\s*if \(parent\) parent\.insertBefore\(box, host\);/);
  assert.doesNotMatch(workspace, /host\.closest\("\.timetable-panel"\)\s*\|\|\s*host\.parentElement/);
});
