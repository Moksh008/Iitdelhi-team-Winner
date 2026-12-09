// Devanagari Hindi detection report: node tools/eval/hindi-eval.mjs [dev|holdout|all] [--misses]
import { readFileSync } from 'node:fs';
import { analyzeText } from '../../src/engine/localAnalyzer.js';

const data = JSON.parse(readFileSync(new URL('../../tests/fixtures/hindi-devanagari.json', import.meta.url), 'utf8'));
const which = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'all';
const showMisses = process.argv.includes('--misses');

for (const name of which === 'all' ? ['dev', 'holdout'] : [which]) {
  const set = data[name];
  let hit = 0, right = 0, fp = 0;
  const misses = [];
  for (const { category, text } of set.scam) {
    const r = analyzeText(text);
    if (r.action_tier >= 1) { hit += 1; if (r.category === category) right += 1; }
    else misses.push(`  MISS  [${category}] ${text}\n        cues: ${r.indicators.map(i => i.cluster).join(', ') || 'none'}`);
  }
  for (const text of set.benign) {
    const r = analyzeText(text);
    if (r.action_tier >= 1) { fp += 1; misses.push(`  FALSE ALARM [${r.category}] ${text}`); }
  }
  const pct = (a, b) => `${a}/${b} (${Math.round((100 * a) / b)}%)`;
  console.log(`${name}: detected ${pct(hit, set.scam.length)}, right category ${pct(right, set.scam.length)}, false alarms ${pct(fp, set.benign.length)}`);
  if (showMisses) misses.forEach(line => console.log(line));
}
