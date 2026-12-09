/**
 * Scam of the week: one tip from shared/scam-tips.json per calendar week
 * (weeks start on Monday). Offline; the same tip for everyone in a given week.
 */
import data from '../../shared/scam-tips.json' with { type: 'json' };

export const SCAM_TIPS = data.tips;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const FIRST_MONDAY = Date.UTC(1970, 0, 5);

export function weekNumber(now = Date.now()) {
  return Math.floor((now - FIRST_MONDAY) / WEEK_MS);
}

/** { tip, index, week } for the week containing `now`; `offset` moves to earlier/later weeks. */
export function tipOfWeek(now = Date.now(), offset = 0) {
  const week = weekNumber(now) + offset;
  const count = SCAM_TIPS.length;
  const index = ((week % count) + count) % count;
  return { tip: SCAM_TIPS[index], index, week };
}

/** Plain text for sharing with family. */
export function tipShareText(tip, lang = 'en') {
  const t = tip[lang] || tip.en;
  const labels = lang === 'hi'
    ? { sign: 'पहचान', do: 'क्या करें', footer: 'सतर्क — घोटाले से बचाव की जानकारी' }
    : { sign: 'Warning sign', do: 'What to do', footer: 'Shared from Satark — scam safety tip' };
  return `${t.title}\n\n${t.how}\n\n${labels.sign}: ${t.sign}\n${labels.do}: ${t.do}\n\n${labels.footer}`;
}
