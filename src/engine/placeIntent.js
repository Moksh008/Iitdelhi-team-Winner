/**
 * Is this text asking for a kind of place ("pharmacies near Connaught Place",
 * "patiala mein kirana store", "मेरे पास दवा की दुकान")? Runs on the phone.
 *
 * Returns null for anything else, so ordinary messages never start a map search.
 * A request needs a place category AND either a search cue ("find", "near",
 * "kahan", "पास"...) or a named place. Result:
 *   { categoryId, label, wantsNew, place, nearMe }
 * `place` is the area to search around (or null); `nearMe` means the user said
 * "near me / here" without naming a place (Satark does not use GPS).
 */
import { findCity } from './locationExtractor.js';

// Most specific first: the first category that matches wins.
const CATEGORIES = [
  { id: 'cybercrime', label: 'cybercrime police', words: ['cyber cell', 'cyber police', 'cybercrime police', 'cyber crime police', 'साइबर सेल', 'साइबर थाना'] },
  { id: 'pharmacy', label: 'pharmacies', words: ['pharmacy', 'pharmacies', 'chemist', 'chemists', 'medical store', 'medical stores', 'medical shop', 'medicine shop', 'medicine store', 'dawai', 'dawa ki dukan', 'दवा', 'दवाई', 'केमिस्ट', 'मेडिकल स्टोर'] },
  { id: 'hospital', label: 'hospitals and clinics', words: ['hospital', 'hospitals', 'clinic', 'clinics', 'doctor', 'doctors', 'aspatal', 'अस्पताल', 'क्लिनिक', 'डॉक्टर'] },
  { id: 'grocery', label: 'grocery stores', words: ['grocery', 'groceries', 'kirana', 'supermarket', 'supermarkets', 'general store', 'ration shop', 'sabzi', 'vegetable shop', 'किराना', 'राशन', 'सब्जी'] },
  { id: 'cafe', label: 'cafes', words: ['cafe', 'cafes', 'café', 'cafés', 'coffee', 'coffee shop', 'tea stall', 'chai', 'कैफे', 'कॉफी', 'चाय'] },
  { id: 'restaurant', label: 'restaurants', words: ['restaurant', 'restaurants', 'dhaba', 'dhabas', 'eatery', 'food', 'places to eat', 'khana', 'रेस्टोरेंट', 'ढाबा', 'खाना'] },
  { id: 'mall', label: 'shopping malls', words: ['mall', 'malls', 'shopping mall', 'shopping malls', 'shopping centre', 'shopping center', 'मॉल'] },
  { id: 'electronics', label: 'electronics stores', words: ['electronics', 'electronic store', 'electronics store', 'mobile shop', 'mobile store', 'phone shop', 'computer shop', 'laptop shop', 'इलेक्ट्रॉनिक्स', 'मोबाइल की दुकान'] },
  { id: 'police', label: 'police stations', words: ['police station', 'police stations', 'police', 'thana', 'पुलिस', 'थाना'] },
  { id: 'bank', label: 'banks', words: ['bank', 'banks', 'atm', 'atms', 'बैंक', 'एटीएम'] },
  { id: 'shop', label: 'shops', words: ['shop', 'shops', 'store', 'stores', 'dukan', 'dukaan', 'market', 'bazaar', 'दुकान', 'दुकानें', 'बाज़ार', 'बाजार'] },
];

const NEW_WORDS = ['new', 'newly', 'newest', 'recently opened', 'just opened', 'latest', 'naya', 'nayi', 'naye', 'नया', 'नई', 'नए', 'नयी'];
const CUES = ['find', 'show', 'search', 'where', 'near', 'nearby', 'nearest', 'closest', 'around', 'best', 'list', 'any', 'open now', 'locate',
  'kahan', 'kaha', 'paas', 'pass', 'aas paas', 'dikhao', 'batao', 'dhundo', 'chahiye',
  'कहाँ', 'कहां', 'पास', 'आसपास', 'दिखाओ', 'बताओ', 'ढूंढो', 'ढूँढो', 'चाहिए'];
const NEAR_ME = ['near me', 'nearby', 'around me', 'close to me', 'my location', 'my area', 'this area', 'here', 'mere paas', 'mere pass',
  'yahan', 'aas paas', 'मेरे पास', 'यहाँ', 'यहां', 'आसपास'];
// Words that end a place name when reading it.
const STOP = new Set(['find', 'show', 'search', 'me', 'my', 'the', 'a', 'an', 'any', 'some', 'best', 'good', 'new', 'newly', 'opened', 'open',
  'now', 'nearby', 'near', 'nearest', 'closest', 'around', 'in', 'at', 'is', 'are', 'there', 'where', 'can', 'i', 'please', 'list', 'what',
  'which', 'that', 'with', 'for', 'and', 'or', 'mujhe', 'koi', 'kahan', 'kaha', 'dikhao', 'batao', 'hai', 'hain', 'ka', 'ki', 'ke', 'naya',
  'nayi', 'naye', 'location', 'मुझे', 'कोई', 'कहाँ', 'कहां', 'दिखाओ', 'बताओ', 'है', 'हैं', 'का', 'की', 'नई', 'नया', 'नए', 'this', 'area', 'city', 'here']);

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Whole-word match that also works for Devanagari (where \b does not).
const wordRe = words => new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(?:${words.map(escape).join('|')})(?=$|[^\\p{L}\\p{M}\\p{N}])`, 'iu');
const COMPILED = CATEGORIES.map(category => ({ ...category, re: wordRe(category.words) }));
const NEW_RE = wordRe(NEW_WORDS);
const CUE_RE = wordRe(CUES);
const NEAR_ME_RE = wordRe(NEAR_ME);
const CATEGORY_WORDS = new Set(CATEGORIES.flatMap(category => category.words.flatMap(word => word.toLowerCase().split(' '))));

const isNameWord = word => word && !STOP.has(word.toLowerCase()) && !CATEGORY_WORDS.has(word.toLowerCase()) && !NEW_WORDS.includes(word.toLowerCase());

function tidy(place) {
  const cleaned = place.replace(/[?!.।]+$/u, '').replace(/\s+/g, ' ').trim().replace(/^,|,$/g, '').trim();
  return cleaned.length >= 3 ? cleaned : null;
}

/** The area named in the request, e.g. "Connaught Place, Delhi". */
export function extractQueryPlace(text) {
  const raw = String(text || '');
  // English: "... near / in / at / around <place>" (the last such phrase).
  const english = [...raw.matchAll(/\b(?:near|in|at|around|close to)\s+([^?!.।]+)/giu)].pop();
  if (english) {
    const words = english[1].trim().split(/\s+/);
    // A place name may contain a category word ("Rajindra Hospital Patiala") once it has
    // started; it ends at a stop word, and trailing category words are dropped.
    const isStop = word => STOP.has(word.toLowerCase()) || NEW_WORDS.includes(word.toLowerCase());
    const kept = [];
    for (const word of words) {
      const bare = word.replace(/,$/, '');
      if (isStop(bare)) {
        if (kept.length) break;
        continue;
      }
      if (kept.length || isNameWord(bare)) kept.push(word);
    }
    while (kept.length && !isNameWord(kept[kept.length - 1].replace(/,$/, ''))) kept.pop();
    const place = tidy(kept.join(' '));
    if (place) return place;
  }
  // Hinglish / Hindi: "<place> ke paas | mein | के पास | में ..." — read the words just before.
  const marker = raw.match(/^(.*?)\s+(?:ke\s+aas\s+paas|ke\s+paas|ke\s+pass|mein|me|के\s+आसपास|के\s+पास|में)(?=\s|$)/iu);
  if (marker) {
    const words = marker[1].trim().split(/\s+/);
    const kept = [];
    for (let i = words.length - 1; i >= 0 && isNameWord(words[i].replace(/,$/, '')); i -= 1) kept.unshift(words[i]);
    const place = tidy(kept.join(' '));
    if (place && !NEAR_ME_RE.test(` ${place} `)) return place;
  }
  return findCity(raw)?.name || null;
}

export function detectPlaceIntent(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 300) return null;
  const category = COMPILED.find(item => item.re.test(raw));
  if (!category) return null;
  const place = extractQueryPlace(raw);
  if (!CUE_RE.test(raw) && !place) return null;
  const wantsNew = NEW_RE.test(raw);
  return {
    categoryId: category.id === 'shop' && wantsNew ? 'new' : category.id,
    label: category.id === 'shop' && wantsNew ? 'new shops and businesses' : category.label,
    wantsNew,
    place,
    nearMe: !place && NEAR_ME_RE.test(raw),
  };
}
