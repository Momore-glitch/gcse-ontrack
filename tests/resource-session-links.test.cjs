const test = require("node:test");
const assert = require("node:assert/strict");
const Links = require("../js/ontrack-resource-session-links.js");

test("resources linked to the original missed session remain visible on its rescheduled replacement", () => {
  const resources = [
    { id: "r1", title: "Algebra notes", linkedSessionIds: ["missed-1"] },
    { id: "r2", title: "Other notes", linkedSessionIds: ["different-session"] }
  ];
  const replacement = {
    id: "rescheduled-1", status: "planned", rescheduledFromId: "missed-1",
    rescheduledFromIds: ["missed-1"]
  };
  assert.deepEqual(Links.resourcesForSession(resources, replacement).map(item => item.id), ["r1"]);
});

test("resource link lineage survives more than one reschedule", () => {
  const resources = [{ id: "r1", linkedSessionIds: ["missed-root"] }];
  const replacement = {
    id: "rescheduled-third", rescheduledFromId: "rescheduled-second",
    rescheduledFromIds: ["missed-root", "rescheduled-first", "rescheduled-second"]
  };
  assert.deepEqual(Links.resourcesForSession(resources, replacement).map(item => item.id), ["r1"]);
});

test("unlinking from a rescheduled replacement removes its inherited link without touching other resources", () => {
  const replacement = {
    id: "rescheduled-2", rescheduledFromId: "rescheduled-1",
    rescheduledFromIds: ["missed-root", "rescheduled-1"]
  };
  const resource = { linkedSessionIds: ["missed-root", "rescheduled-1", "unrelated-session"] };
  assert.deepEqual(Links.unlinkSessionFromResource(resource, replacement), ["unrelated-session"]);
});

test("deleted and archived resources are not rendered as active session links", () => {
  const resources = [
    { id: "active", linkedSessionIds: ["session-1"] },
    { id: "deleted", deleted: true, linkedSessionIds: ["session-1"] },
    { id: "archived", archived: true, linkedSessionIds: ["session-1"] }
  ];
  assert.deepEqual(Links.resourcesForSession(resources, { id: "session-1" }).map(item => item.id), ["active"]);
});
