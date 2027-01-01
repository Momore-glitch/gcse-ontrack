const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "timetable.html"), "utf8");
const css = fs.readFileSync(path.join(root, "css", "gco-drawer-close-alignment.css"), "utf8");

test("timetable loads the dedicated session-drawer close alignment stylesheet", () => {
  assert.match(html, /<link rel="stylesheet" href="css\/gco-drawer-close-alignment\.css">/);
  assert.match(html, /<script src="js\/ontrack-session-drawer-cancel-fix\.js"><\/script>/);
});

test("session drawer close button is centred inside its circle and against the heading", () => {
  assert.match(css, /#gcoSessionDrawer \.gco-session-drawer-header\s*\{[^}]*align-items:\s*center\s*;/s);
  assert.match(css, /#gcoSessionDrawer \.gco-drawer-close\s*\{[^}]*display:\s*inline-flex\s*;/s);
  assert.match(css, /#gcoSessionDrawer \.gco-drawer-close\s*\{[^}]*align-items:\s*center\s*;/s);
  assert.match(css, /#gcoSessionDrawer \.gco-drawer-close\s*\{[^}]*justify-content:\s*center\s*;/s);
  assert.match(css, /#gcoSessionDrawer \.gco-drawer-close\s*\{[^}]*padding:\s*0\s*;/s);
  assert.match(css, /#gcoSessionDrawer \.gco-drawer-close\s*\{[^}]*line-height:\s*1\s*;/s);
});
