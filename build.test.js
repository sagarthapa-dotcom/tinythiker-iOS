/**
 * Tests for the built page (dist/index.html): fully self-contained, which the phone/tablet app relies on
 * (it runs offline) and app-store children's-category rules expect (no third-party requests).
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const html = () => {
  execFileSync('node', [path.join(__dirname, 'build.js')], { stdio: 'ignore' });
  return fs.readFileSync(path.join(__dirname, 'dist', 'index.html'), 'utf8');
};

test('the built page loads nothing from the internet', () => {
  const page = html();
  assert.equal((page.match(/https?:\/\/(?!www\.w3\.org\/)[^\s"'`)]+/g) || []).length, 0, 'no outside URLs (SVG namespaces aside)');
  assert.ok(!page.includes('googleapis'), 'no Google Fonts');
});

test('the Baloo 2 font is embedded in all three weights', () => {
  const page = html();
  for (const w of [500, 700, 800]) assert.match(page, new RegExp(`font-weight:${w};font-display:swap;src:url\\(data:font/woff2;base64,`));
});

test('the page talks to the app through one JSON bridge on both platforms', () => {
  const page = html();
  assert.ok(page.includes('window.TTNativeAndroid.postMessage'), 'Android bridge');
  assert.ok(page.includes('window.webkit.messageHandlers.ttnative.postMessage'), 'iOS bridge');
  assert.ok(page.includes("type: 'speak'") && page.includes("type: 'stop'"));
});
