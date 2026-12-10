const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('homepage loads the base dashboard before the next-action policy', () => {
  const html = read('index.html');
  const dashboard = html.indexOf('<script src="js/ontrack-dashboard.js"></script>');
  const policy = html.indexOf('<script src="js/home-action-policy.js"></script>');

  assert.notEqual(dashboard, -1, 'base dashboard script must be loaded');
  assert.notEqual(policy, -1, 'next-action policy script must be loaded');
  assert.ok(dashboard < policy, 'policy must load after the base dashboard');
});

test('base dashboard creates the upcoming-session container expected by the policy', () => {
  const dashboard = read('js/ontrack-dashboard.js');
  const policy = read('js/home-action-policy.js');

  assert.match(dashboard, /section\.id\s*=\s*["']gcoHomeUpcoming["']/);
  assert.match(dashboard, /list\.className\s*=\s*["']gco-upcoming-list["']/);
  assert.match(policy, /#gcoHomeUpcoming \.gco-upcoming-list/);
});

test('next-action policy is wired to DOM readiness and exposes isolated test helpers', () => {
  const policy = read('js/home-action-policy.js');

  assert.match(policy, /DOMContentLoaded/);
  assert.match(policy, /pickNextPlannedSession/);
  assert.match(policy, /GCOHomeActionPolicyTest/);
});
