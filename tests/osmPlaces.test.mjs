import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLACE_CATEGORIES, buildQuery, newness, rankPlaces, toPlace, typeLabel } from '../src/services/osmPlaces.js';

const NOW = Date.UTC(2026, 11, 9);
const center = { lat: 30.3398, lon: 76.3869 }; // Patiala
const grocery = PLACE_CATEGORIES.find(c => c.id === 'grocery');
const element = (id, tags, extra = {}) => ({ type: 'node', id, lat: 30.34, lon: 76.39, tags: { name: `Shop ${id}`, ...tags }, ...extra });

test('a place card carries only what OpenStreetMap lists', () => {
  const place = toPlace(element(1, {
    shop: 'supermarket', 'addr:street': 'Mall Road', 'addr:city': 'Patiala', phone: '+91 175 000 0000', website: 'https://example.in',
    opening_hours: 'Mo-Su 09:00-22:00',
  }), grocery, center, '', NOW);
  assert.equal(place.type, 'Supermarket');
  assert.equal(place.address, 'Mall Road, Patiala');
  assert.equal(place.osmPhone, '+91 175 000 0000');
  assert.equal(place.osmWebsite, 'https://example.in');
  assert.equal(place.openingHours, 'Mo-Su 09:00-22:00');
  assert.ok(place.distanceKm < 1);
  assert.match(place.directionsUrl, /openstreetmap\.org\/directions\?to=30\.340000%2C76\.390000/);
  assert.equal('rating' in place, false, 'OSM has no ratings; none are invented');
});

test('places without a name or position are skipped', () => {
  assert.equal(toPlace({ type: 'node', id: 2, lat: 1, lon: 1, tags: { shop: 'bakery' } }, grocery, center), null);
  assert.equal(toPlace({ type: 'way', id: 3, tags: { name: 'X' } }, grocery, center), null);
});

test('type label includes cuisine for food places', () => {
  assert.equal(typeLabel({ amenity: 'fast_food', cuisine: 'north_indian;chinese' }), 'Fast food · north indian');
  assert.equal(typeLabel({ shop: 'mobile_phone' }), 'Mobile phone');
});

test('"added to the map" and "opened" are separate facts', () => {
  const addedOnly = newness({ version: 1, timestamp: '2026-08-01T10:00:00Z', tags: {} }, NOW);
  assert.equal(addedOnly.newKind, 'added');
  assert.equal(addedOnly.addedDate, '2026-08-01');
  assert.equal(addedOnly.openedDate, null);

  const opened = newness({ version: 4, timestamp: '2026-11-01T10:00:00Z', tags: { start_date: '2025-06' } }, NOW);
  assert.equal(opened.newKind, 'opened');
  assert.equal(opened.openedDate, '2025-06');
  assert.equal(opened.addedDate, null, 'an edited place has no known "added" date');
});

test('old places and edited places are not called new', () => {
  assert.equal(newness({ version: 1, timestamp: '2023-01-01T00:00:00Z', tags: {} }, NOW).isNew, false);
  assert.equal(newness({ version: 7, timestamp: '2026-12-01T00:00:00Z', tags: {} }, NOW).isNew, false);
  assert.equal(newness({ version: 2, tags: { start_date: '1998' } }, NOW).isNew, false);
  assert.equal(newness({ version: 2, tags: { start_date: '2027-05' } }, NOW).isNew, false, 'future dates are not "opened"');
});

test('nearest first normally; newest first for "new" searches, keeping only new places', () => {
  const places = [
    toPlace(element(10, { shop: 'bakery' }, { version: 3, timestamp: '2020-01-01T00:00:00Z' }), grocery, center, '', NOW),
    toPlace(element(11, { shop: 'bakery', start_date: '2026-02' }, { version: 2, timestamp: '2026-03-01T00:00:00Z', lat: 30.36 }), grocery, center, '', NOW),
    toPlace(element(12, { shop: 'bakery' }, { version: 1, timestamp: '2026-10-01T00:00:00Z', lat: 30.37 }), grocery, center, '', NOW),
  ];
  assert.deepEqual(rankPlaces(places, 10).map(p => p.id), ['node/10', 'node/11', 'node/12']);
  assert.deepEqual(rankPlaces(places, 10, true).map(p => p.id), ['node/12', 'node/11']);
});

test('duplicates and places beyond the radius are dropped', () => {
  const a = toPlace(element(20, { shop: 'bakery' }), grocery, center, '', NOW);
  const far = toPlace(element(21, { shop: 'bakery' }, { lat: 31.5 }), grocery, center, '', NOW);
  assert.deepEqual(rankPlaces([a, { ...a, id: 'way/99' }, far], 5).map(p => p.id), ['node/20']);
});

test('"new" searches ask Overpass only for recently created or edited places, with dates', () => {
  const query = buildQuery(grocery, 30.34, 76.39, 3000, '2025-12-09T00:00:00Z');
  assert.match(query, /\(newer:"2025-12-09T00:00:00Z"\)\(around:3000,30\.340000,76\.390000\)/);
  assert.match(query, /out center tags meta/);
  assert.doesNotMatch(buildQuery(grocery, 30.34, 76.39, 3000), /newer/);
});

test('every category has a selector and a fallback', () => {
  for (const category of PLACE_CATEGORIES) {
    assert.ok(category.selectors.length && category.fallback.q.length, category.id);
    assert.ok(['help', 'business'].includes(category.kind), category.id);
  }
});
