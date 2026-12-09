import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openState } from '../src/engine/openingHours.js';

// Local times. 9 Dec 2026 is a Wednesday.
const at = (day, hh, mm = 0) => new Date(2026, 11, 7 + day, hh, mm); // day 0 = Monday 7 Dec

test('24/7 is always open', () => {
  assert.equal(openState('24/7', at(6, 3)).state, 'open');
});

test('weekday hours with Sunday off', () => {
  const hours = 'Mo-Sa 09:00-21:00; Su off';
  assert.deepEqual(openState(hours, at(2, 10)), { state: 'open', until: '21:00' });
  assert.deepEqual(openState(hours, at(2, 22)), { state: 'closed', opensAt: 'Th 09:00' });
  assert.deepEqual(openState(hours, at(2, 7)), { state: 'closed', opensAt: '09:00' });
  assert.deepEqual(openState(hours, at(5, 22)), { state: 'closed', opensAt: 'Mo 09:00' });
});

test('split hours and day lists', () => {
  const hours = 'Mo,We,Fr 10:00-13:00,16:00-20:00';
  assert.equal(openState(hours, at(2, 14)).state, 'closed');
  assert.equal(openState(hours, at(2, 14)).opensAt, '16:00');
  assert.equal(openState(hours, at(2, 17)).state, 'open');
  assert.equal(openState(hours, at(1, 11)).state, 'closed');
});

test('hours past midnight', () => {
  const hours = 'Fr-Sa 18:00-02:00';
  assert.equal(openState(hours, at(4, 23)).state, 'open');
  assert.deepEqual(openState(hours, at(5, 1, 30)), { state: 'open', until: '02:00' });
  assert.equal(openState(hours, at(6, 1, 30)).state, 'open'); // Saturday night into Sunday
  assert.equal(openState(hours, at(6, 3)).state, 'closed');
});

test('times without days apply every day', () => {
  assert.equal(openState('09:00-18:00', at(6, 12)).state, 'open');
});

test('later rules override earlier ones', () => {
  assert.equal(openState('Mo-Su 09:00-21:00; We off', at(2, 12)).state, 'closed');
});

test('unsupported or missing values are unknown, never guessed', () => {
  for (const value of ['', null, 'PH off', 'sunrise-sunset', 'Mo-Fr 09:00-17:00; PH off', 'by appointment']) {
    assert.equal(openState(value, at(2, 12)).state, 'unknown', String(value));
  }
});
