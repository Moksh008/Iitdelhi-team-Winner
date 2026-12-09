import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCAM_TIPS, tipOfWeek, tipShareText } from '../src/engine/scamTips.js';
import { CATEGORY_INFO } from '../src/engine/localAnalyzer.js';

test('every tip is complete in English and Hindi', () => {
  const ids = new Set();
  for (const tip of SCAM_TIPS) {
    assert.ok(!ids.has(tip.id), `duplicate id ${tip.id}`);
    ids.add(tip.id);
    assert.ok(CATEGORY_INFO[tip.category], `${tip.id}: unknown category ${tip.category}`);
    for (const lang of ['en', 'hi']) {
      for (const field of ['title', 'how', 'sign', 'do']) {
        assert.ok(tip[lang]?.[field]?.trim(), `${tip.id}.${lang}.${field} is empty`);
      }
    }
    assert.match(tip.hi.title, /[ऀ-ॿ]/, `${tip.id}: Hindi title is not in Devanagari`);
  }
});

test('the tip changes on Monday and is the same all week', () => {
  const monday = Date.UTC(2026, 11, 7, 0, 0, 1); // Mon 7 Dec 2026
  const sunday = Date.UTC(2026, 11, 13, 23, 59, 59);
  const nextMonday = Date.UTC(2026, 11, 14, 0, 0, 1);
  assert.equal(tipOfWeek(monday).tip.id, tipOfWeek(sunday).tip.id);
  assert.notEqual(tipOfWeek(monday).tip.id, tipOfWeek(nextMonday).tip.id);
  assert.equal(tipOfWeek(nextMonday, -1).tip.id, tipOfWeek(monday).tip.id);
});

test('every tip comes round within one cycle', () => {
  const seen = new Set();
  for (let week = 0; week < SCAM_TIPS.length; week += 1) seen.add(tipOfWeek(0, week).tip.id);
  assert.equal(seen.size, SCAM_TIPS.length);
});

test('share text carries the advice', () => {
  const text = tipShareText(SCAM_TIPS[0], 'hi');
  assert.ok(text.includes(SCAM_TIPS[0].hi.do));
});
