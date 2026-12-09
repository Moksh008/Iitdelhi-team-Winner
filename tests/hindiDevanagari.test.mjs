import { test } from 'node:test';
import assert from 'node:assert/strict';
import data from './fixtures/hindi-devanagari.json' with { type: 'json' };
import { analyzeText } from '../src/engine/localAnalyzer.js';

const detected = lines => lines.filter(({ text }) => analyzeText(text).action_tier >= 1).length;
const falseAlarms = lines => lines.filter(text => analyzeText(text).action_tier >= 1).length;

// Floors guard against regressions only. Do not add lexicon terms to raise the
// holdout number: that set exists to measure how well the terms generalise.
test('Devanagari dev set: at least 90% of scam lines detected', () => {
  assert.ok(detected(data.dev.scam) >= Math.ceil(0.9 * data.dev.scam.length));
});

test('Devanagari holdout set: detection does not regress below 25%', () => {
  assert.ok(detected(data.holdout.scam) >= Math.ceil(0.25 * data.holdout.scam.length));
});

test('Devanagari everyday chat: at most one false alarm per set', () => {
  assert.ok(falseAlarms(data.dev.benign) <= 1);
  assert.ok(falseAlarms(data.holdout.benign) <= 1);
});
