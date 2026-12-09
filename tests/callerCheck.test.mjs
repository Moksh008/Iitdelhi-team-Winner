import { test } from 'node:test';
import assert from 'node:assert/strict';
import vectors from '../shared/caller-check-vectors.json' with { type: 'json' };
import { checkCaller, classifyNumber } from '../src/engine/callerCheck.js';
import { loadBundledIntelFeed } from '../src/engine/intelFeed.js';

const { feed } = await loadBundledIntelFeed();

for (const vector of vectors.cases) {
  test(`caller check: "${vector.number}" is ${vector.kind}`, async () => {
    const result = await checkCaller(vector.number, feed);
    assert.equal(result.kind, vector.kind);
    assert.equal(result.mobile, vector.mobile);
  });
}

test('TRAI-registered ranges are never warned about, even without a feed', () => {
  assert.equal(classifyNumber('+91 1600 000 000').kind, 'registered_service');
  assert.equal(classifyNumber('+91 140 000 0000').kind, 'registered_promo');
});

test('without a verified feed nothing is reported', async () => {
  assert.equal((await checkCaller('+91 98102 43109', null)).kind, 'ordinary');
});

test('ordinary numbers raise no warning', async () => {
  assert.equal((await checkCaller('+91 98765 43210', feed)).level, null);
});
