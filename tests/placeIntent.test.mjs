import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPlaceIntent } from '../src/engine/placeIntent.js';

const cases = [
  // [text, categoryId, place, wantsNew, nearMe]
  ['Find grocery stores near me.', 'grocery', null, false, true],
  ['Show me newly opened shops nearby.', 'new', null, true, true],
  ['Where can I find the best restaurants?', 'restaurant', null, false, false],
  ['Find nearby shopping malls.', 'mall', null, false, true],
  ['Show me pharmacies around my location.', 'pharmacy', null, false, true],
  ['Are there any new cafes in this area?', 'cafe', null, true, true],
  ['Find electronics stores near me.', 'electronics', null, false, true],
  ['pharmacies near Connaught Place, Delhi', 'pharmacy', 'Connaught Place, Delhi', false, false],
  ['new shops in Sector 17 Chandigarh', 'new', 'Sector 17 Chandigarh', true, false],
  ['restaurants in Patiala', 'restaurant', 'Patiala', false, false],
  ['patiala mein kirana store kahan hai', 'grocery', 'patiala', false, false],
  ['connaught place ke paas medical store dikhao', 'pharmacy', 'connaught place', false, false],
  ['मेरे पास दवा की दुकान कहाँ है', 'pharmacy', null, false, true],
  ['पटियाला में अस्पताल दिखाओ', 'hospital', 'पटियाला', false, false],
  ['hospitals near Rajindra Hospital Patiala', 'hospital', 'Rajindra Hospital Patiala', false, false],
];

for (const [text, categoryId, place, wantsNew, nearMe] of cases) {
  test(`place request: ${text}`, () => {
    const intent = detectPlaceIntent(text);
    assert.ok(intent, 'should be a place request');
    assert.equal(intent.categoryId, categoryId);
    assert.equal(intent.place, place);
    assert.equal(intent.wantsNew, wantsNew);
    assert.equal(intent.nearMe, nearMe);
  });
}

const unrelated = [
  'Your KYC is pending, share the OTP or your account will be blocked',
  'what time is it',
  'I will call you tomorrow',
  'mujhe paise bhej do',
  'the weather is nice today',
  '',
];

for (const text of unrelated) {
  test(`not a place request: "${text}"`, () => {
    assert.equal(detectPlaceIntent(text), null);
  });
}
