const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const scriptPath = path.join(__dirname, "..", "js", "ontrack-session-drawer-cancel-fix.js");
const htmlPath = path.join(__dirname, "..", "timetable.html");
const source = fs.readFileSync(scriptPath, "utf8");

test("Cancel exits timetable edit mode and Edit session restores the form", () => {
  let clickHandler;
  let replacement;
  let reopened = false;
  const editButton = {
    type: "",
    className: "",
    textContent: "",
    attributes: {},
    listeners: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, handler) { this.listeners[name] = handler; },
    insertAdjacentElement() {}
  };
  const form = { replaceWith(node) { replacement = node; } };
  const drawer = {
    querySelector(selector) {
      assert.equal(selector, ".gco-session-drawer-header .gco-kicker");
      return { textContent: "STUDY SESSION" };
    }
  };
  const cancel = {
    type: "button",
    textContent: "Cancel",
    closest(selector) {
      if (selector === ".gco-session-drawer-form") return form;
      if (selector === "#gcoSessionDrawer") return drawer;
      return null;
    }
  };
  const selectedSessionButton = { click() { reopened = true; } };
  const document = {
    documentElement: { dataset: {} },
    addEventListener(type, handler, capture) {
      assert.equal(type, "click");
      assert.equal(capture, true);
      clickHandler = handler;
    },
    createElement(tag) {
      assert.equal(tag, "button");
      return editButton;
    },
    querySelector(selector) {
      assert.equal(selector, "#gcoCalendarPanel .gco-calendar-event.is-selected .gco-calendar-open");
      return selectedSessionButton;
    }
  };

  vm.runInNewContext(source, { document });
  assert.equal(typeof clickHandler, "function");

  const calls = [];
  clickHandler({
    target: { closest(selector) {
      assert.equal(selector, "#gcoSessionDrawer .gco-session-drawer-form .gco-drawer-actions button");
      return cancel;
    } },
    preventDefault() { calls.push("preventDefault"); },
    stopPropagation() { calls.push("stopPropagation"); },
    stopImmediatePropagation() { calls.push("stopImmediatePropagation"); }
  });

  assert.equal(replacement, editButton);
  assert.equal(editButton.textContent, "Edit session");
  assert.deepEqual(calls, ["preventDefault", "stopPropagation", "stopImmediatePropagation"]);
  editButton.listeners.click();
  assert.equal(reopened, true);
});

test("timetable loads the Cancel behavior patch", () => {
  const html = fs.readFileSync(htmlPath, "utf8");
  assert.match(html, /<script src="js\/ontrack-session-drawer-cancel-fix\.js"><\/script>/);
});
