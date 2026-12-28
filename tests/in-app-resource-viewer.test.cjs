const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8");

function loadBrowserHelpers(file, flag) {
  const listeners = [];
  const document = {
    readyState: "loading",
    addEventListener: (...args) => listeners.push(args),
    documentElement: { dataset: {} },
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    activeElement: null
  };
  const window = {
    location: { href: "https://ontrack.test/index.html", origin: "https://ontrack.test" },
    addEventListener() {},
    dispatchEvent() {},
    [flag]: true
  };
  const context = {
    window, document, localStorage: { getItem: () => null, setItem() {} },
    URL, URLSearchParams, Date, Math, Set, Object, Array, String, Number,
    Element: class Element {}, CustomEvent: class CustomEvent {}
  };
  vm.runInNewContext(read(file), context, { filename: file });
  return { window, document, listeners };
}

test("the shared shell installs the viewer on core pages and the exam-board directory", () => {
  const shell = read("js/ontrack-shell.js");
  assert.match(shell, /RESOURCE_VIEWER_PAGES = new Set\(\[\.\.\.FEEDBACK_PAGES, "past-papers\.html"\]\)/);
  assert.match(shell, /installInAppResourceViewer\(doc, current\)/);
  assert.match(shell, /js\/ontrack-in-app-resource-viewer\.js/);
  assert.match(shell, /installTopicResourceBridge\(doc, current\)/);
  assert.match(shell, /js\/ontrack-topic-resource-bridge\.js/);
  assert.match(shell, /installResourceActivity\(doc, current\)/);
  assert.match(shell, /installResourceAttachmentGuard\(doc, current\)/);
  assert.match(shell, /js\/ontrack-resource-attachment-guard\.js/);
});

test("all outbound HTTP(S) links are intercepted before legacy document handlers", () => {
  const viewer = read("js/ontrack-in-app-resource-viewer.js");
  assert.match(viewer, /window\.addEventListener\("click", intercept, true\)/);
  assert.match(viewer, /target\.closest\("a\[href\]"\)/);
  assert.match(viewer, /event\.preventDefault\(\)/);
  assert.match(viewer, /event\.stopPropagation\(\)/);
  assert.match(viewer, /data-gco-external-choice/);
  assert.match(viewer, /function shouldInterceptAnchor/);
  assert.match(viewer, /anchor\.removeAttribute\("target"\)/);
  assert.match(viewer, /guardSavedAttachment\(target, event\)/);
  assert.match(viewer, /Exact topic match required/);
});

test("external links reject unsafe schemes, credentials and same-origin URLs", () => {
  const { window } = loadBrowserHelpers("js/ontrack-in-app-resource-viewer.js", "__GCO_IN_APP_RESOURCE_VIEWER_TEST_MODE__");
  const api = window.GCOInAppResourceViewerTest;
  assert.equal(api.safeExternalUrl("javascript:alert(1)"), "");
  assert.equal(api.safeExternalUrl("https://student:secret@example.org/lesson"), "");
  assert.equal(api.safeExternalUrl("https://ontrack.test/timetable.html"), "");
  assert.equal(api.safeExternalUrl("https://example.org/gcse/chemistry"), "https://example.org/gcse/chemistry");
  const makeAnchor = ({ attrs = [], classes = [] } = {}) => ({
    hasAttribute: name => attrs.includes(name),
    matches: selector => classes.some(name => selector.split(", ").includes(`.${name}`))
  });
  assert.equal(api.shouldInterceptAnchor(makeAnchor()), true);
  assert.equal(api.shouldInterceptAnchor(makeAnchor({ classes: ["gco-rw-fallback"] })), false);
  assert.equal(api.shouldInterceptAnchor(makeAnchor({ classes: ["gco-rv-fallback"] })), false);
  assert.equal(api.shouldInterceptAnchor(makeAnchor({ attrs: ["data-gco-external-choice"] })), false);
  assert.equal(api.shouldInterceptAnchor(makeAnchor({ attrs: ["download"] })), false);
});

test("resource URL canonicalisation strips tracking variants but preserves meaningful video IDs", () => {
  const { window } = loadBrowserHelpers("js/ontrack-in-app-resource-viewer.js", "__GCO_IN_APP_RESOURCE_VIEWER_TEST_MODE__");
  const api = window.GCOInAppResourceViewerTest;
  assert.equal(api.canonicalUrl("https://www.example.org/topic/?utm_source=email#section"), "https://example.org/topic");
  assert.equal(api.canonicalUrl("https://youtube.com/watch?v=abcdefghijk&si=share"), "https://youtube.com/watch?v=abcdefghijk");
});

test("YouTube links are converted to privacy-enhanced embed URLs with validated IDs", () => {
  const { window } = loadBrowserHelpers("js/ontrack-in-app-resource-viewer.js", "__GCO_IN_APP_RESOURCE_VIEWER_TEST_MODE__");
  const api = window.GCOInAppResourceViewerTest;
  assert.match(api.youtubeEmbedUrl("https://www.youtube.com/watch?v=abcdefghijk&t=65"), /^https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk\?/);
  assert.match(api.youtubeEmbedUrl("https://youtu.be/abcdefghijk"), /embed\/abcdefghijk/);
  assert.equal(api.youtubeEmbedUrl("https://www.youtube.com/watch?v=short"), "");
});

test("embedded providers receive the least sandbox privilege needed", () => {
  const { window } = loadBrowserHelpers("js/ontrack-in-app-resource-viewer.js", "__GCO_IN_APP_RESOURCE_VIEWER_TEST_MODE__");
  const api = window.GCOInAppResourceViewerTest;
  assert.equal(api.frameSandboxFor("https://example.org/lesson"), "allow-forms allow-scripts allow-downloads");
  assert.equal(api.frameSandboxFor("https://www.youtube.com/watch?v=abcdefghijk"), "allow-forms allow-scripts allow-same-origin allow-downloads");
  const viewer = read("js/ontrack-in-app-resource-viewer.js");
  assert.match(viewer, /frame\.setAttribute\("sandbox", frameSandboxFor\(url\)\)/);
  assert.doesNotMatch(viewer, /allow-top-navigation|allow-popups-to-escape-sandbox/);
  assert.match(viewer, /frame\.src = "about:blank"/);
});

test("the active timetable topic takes precedence over stale resource-library tags", () => {
  const { window } = loadBrowserHelpers("js/ontrack-in-app-resource-viewer.js", "__GCO_IN_APP_RESOURCE_VIEWER_TEST_MODE__");
  const api = window.GCOInAppResourceViewerTest;
  const result = api.resolveResourceContext({}, { id: "r1", subject: "Biology", topic: "Cell structure", title: "Shared lesson" }, {}, { subject: "Chemistry", topic: "Ionic bonding" }, null, true);
  assert.equal(result.subject, "Chemistry");
  assert.equal(result.topic, "Ionic bonding");
  assert.equal(result.title, "Shared lesson");
  const libraryResult = api.resolveResourceContext({}, { subject: "Biology", topic: "Cell structure", title: "Saved notes" }, {}, {}, null, false);
  assert.equal(libraryResult.subject, "Biology");
  assert.equal(libraryResult.topic, "Cell structure");
});

test("saved resources attach only when their topic tag is an exact match", () => {
  const { window } = loadBrowserHelpers("js/ontrack-in-app-resource-viewer.js", "__GCO_IN_APP_RESOURCE_VIEWER_TEST_MODE__");
  const api = window.GCOInAppResourceViewerTest;
  assert.equal(api.topicTagMatches("Ionic bonding; Covalent bonding", "Ionic bonding"), true);
  assert.equal(api.topicTagMatches("Bonding", "Ionic bonding"), false);
  assert.equal(api.topicTagMatches("Atomic structure", "Structure"), false);
  assert.equal(api.topicTagMatches("Ionic bonding", ""), false);
});

test("resource engagement is stored separately and explicitly is not completion evidence", () => {
  const viewer = read("js/ontrack-in-app-resource-viewer.js");
  const activity = read("js/ontrack-resource-activity.js");
  assert.match(viewer, /gcoResourceActivity_v1/);
  assert.match(viewer, /visibleSeconds/);
  assert.match(viewer, /opened-in-ontrack/);
  assert.match(viewer, /not proof that the resource was read or understood/);
  assert.doesNotMatch(viewer, /localStorage\.setItem\(MODEL_KEY/);
  assert.match(activity, /does not prove the page was read, the work was completed or the topic was understood/i);
  assert.match(activity, /Learning Evidence and completed sessions/);
});

test("the topic bridge reuses only exact resources from existing curated timetable panels", () => {
  const bridge = read("js/ontrack-topic-resource-bridge.js");
  assert.match(bridge, /\.gco-topic-resource-panel, \.topic-guide-resources/);
  assert.match(bridge, /\.gco-topic-resource-item, \.topic-guide-resource-card/);
  assert.match(bridge, /sessionMatches\(candidate, session\)/);
  assert.match(bridge, /GCOTopicResourceCatalog = Object\.freeze/);
  assert.match(bridge, /linkedSessionIds/);
  assert.match(bridge, /BROAD_RESOURCE_URLS/);
  assert.doesNotMatch(bridge, /google\.com\/search|bing\.com\/search/);
});

test("topic bridge rejects invalid and credential-bearing URLs and keeps duplicate records safe", () => {
  const { window } = loadBrowserHelpers("js/ontrack-topic-resource-bridge.js", "__GCO_TOPIC_RESOURCE_BRIDGE_TEST_MODE__");
  const api = window.GCOTopicResourceCatalogTest;
  assert.equal(api.normalisedUrl("javascript:alert(1)"), "");
  assert.equal(api.normalisedUrl("https://user:pass@example.org/lesson"), "");
  assert.equal(api.normalisedUrl("https://www.example.org/lesson/?utm_source=x#part"), "https://example.org/lesson");
  assert.equal(api.sessionMatches({ subject: "Chemistry", topic: "Ionic bonding", examBoard: "AQA" }, { subject: "Chemistry", topic: "Ionic bonding", examBoard: "AQA" }), true);
  assert.equal(api.sessionMatches({ subject: "Chemistry", topic: "Ionic bonding", examBoard: "AQA" }, { subject: "Chemistry", topic: "Ionic bonding", examBoard: "Pearson Edexcel" }), false);
  assert.deepEqual(Array.from(api.addSessionLineage({ id: "new", rescheduledFromId: "old", rescheduledFromIds: ["root", "old"] })), ["new", "old", "root"]);
  assert.equal(api.isBroadResourceUrl("https://www.sherpa-online.com/study/aqa/gcse/history/practice-questions/"), true);
  assert.equal(api.isBroadResourceUrl("https://www.youtube.com/watch?v=abcdefghijk"), false);
});

test("viewer modal records activity on close and restores focus to the resource link", () => {
  const viewer = read("js/ontrack-in-app-resource-viewer.js");
  assert.match(viewer, /dialog\.addEventListener\("close", finishClose\)/);
  assert.match(viewer, /triggerToRestore\.focus\(\)/);
  assert.match(viewer, /window\.dispatchEvent\(new CustomEvent\("gco:resource-activity-updated"\)\)/);
});


test("Resource Centre session links require exact topic and compatible subject tags", () => {
  const { window } = loadBrowserHelpers("js/ontrack-resource-attachment-guard.js", "__GCO_RESOURCE_ATTACHMENT_GUARD_TEST_MODE__");
  const api = window.GCOResourceAttachmentGuardTest;
  assert.equal(api.exactTopicMatch({ subject: "Chemistry", tag: "Atomic structure; Ionic bonding" }, "Chemistry", "Ionic bonding"), true);
  assert.equal(api.exactTopicMatch({ subject: "Chemistry", tag: "Bonding" }, "Chemistry", "Ionic bonding"), false);
  assert.equal(api.exactTopicMatch({ subject: "Biology", tag: "Ionic bonding" }, "Chemistry", "Ionic bonding"), false);
  assert.equal(api.exactTopicMatch({ subject: "General", tag: "Ionic bonding" }, "Chemistry", "Ionic bonding"), true);
  assert.equal(api.exactTopicMatch({ subject: "General", tag: "" }, "Chemistry", "Ionic bonding"), false);
  assert.deepEqual(Array.from(api.resourceTopicTags({ topic: "Ionic bonding", tag: "Ionic bonding; Atomic structure" })), ["ionic bonding", "atomic structure"]);
});

test("Resource Centre attachment guard is event-driven and does not poll", () => {
  const guard = read("js/ontrack-resource-attachment-guard.js");
  assert.match(guard, /document\.addEventListener\("click", handleClick, true\)/);
  assert.match(guard, /new MutationObserver\(scheduleApply\)/);
  assert.match(guard, /save session links/i);
  assert.match(guard, /checkbox\.disabled = !checkbox\.checked/);
  assert.match(guard, /details\.textContent !== detailText/);
  assert.doesNotMatch(guard, /setInterval\(/);
});

test("Resource activity UI presents opens and viewer-visible time without merging them into mastery", () => {
  const activity = read("js/ontrack-resource-activity.js");
  assert.match(activity, /Recorded opens/);
  assert.match(activity, /Viewer visible time/);
  assert.match(activity, /latest 300 viewer records/);
  assert.match(activity, /gcoResourceActivity_v1/);
});
