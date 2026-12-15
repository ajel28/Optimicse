import test from 'node:test';
import assert from 'node:assert/strict';
import { cmToFtIn, heightFromFields as read } from '../js/modules/height.js';

test('height unit switches preserve the exact centimeter measurement', () => {
  for (const cm of [60, 172.3, 180, 260]) {
    const {ft,inch} = cmToFtIn(cm);
    assert.equal(read('ft', '', String(ft), String(inch), cm), cm);
  }
  assert.equal(read('ft', '', '6', '0'), 182.9);
  assert.equal(read('ft', '', '', ''), '');
  assert.equal(read('cm', ''), '');
});
test('height rejects zero, overflow, partial and fractional imperial entries', () => {
  for (const pair of [['0','0'],['5','14'],['','7'],['5','1.5'],['-1','10']]) {
    assert.throws(() => read('ft','',...pair));
  }
  assert.throws(() => read('cm','0'));
});
