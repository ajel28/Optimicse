import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, parseDateLocal } from '../js/modules/utils.js';
import { computeLoad } from '../js/modules/load.js';

test('user text is escaped once at the HTML boundary, including zero', () => {
  assert.equal(esc('<img src=x onerror="alert(1)">&'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;');
  assert.equal(esc(0), '0');
  assert.equal(esc(null), '');
});

test('session dates retain the local calendar day', () => {
  const date = parseDateLocal('2026-11-10');
  assert.equal(date.getFullYear(), 2026);
  assert.equal(date.getMonth(), 10);
  assert.equal(date.getDate(), 10);
});

test('existing load score keeps empty sessions at zero and bounds valid metrics', () => {
  assert.equal(computeLoad({}), 0);
  const full = { distance:16, duration:120, speed:38, sprints:40, highSpeed:1200, heartAvg:195, heartMax:210, accelerations:50, decelerations:50 };
  assert.equal(computeLoad(full), 10000);
  assert.equal(computeLoad(Object.fromEntries(Object.entries(full).map(([key,value]) => [key,value*10]))), 10000);
});
