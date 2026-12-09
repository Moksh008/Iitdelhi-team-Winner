/**
 * Open / closed status from an OpenStreetMap `opening_hours` value.
 *
 * Handles the common forms: "24/7", "Mo-Sa 09:00-21:00; Su off",
 * "Mo,We,Fr 10:00-13:00,16:00-20:00", ranges past midnight ("18:00-02:00"),
 * and rules without days ("09:00-21:00"). Later rules override earlier ones for
 * the days they name, as in the OSM specification. Anything else (public
 * holidays, months, weeks, sunrise, comments...) gives state 'unknown', so the
 * app shows the raw hours instead of guessing.
 */
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** JS getDay() (Sunday = 0) to OSM index (Monday = 0). */
const osmDay = date => (date.getDay() + 6) % 7;

function parseDays(text) {
  const days = new Set();
  for (const part of text.split(',')) {
    const range = part.trim().match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*-\s*(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!range) return null;
    const from = DAYS.indexOf(range[1]);
    const to = range[2] ? DAYS.indexOf(range[2]) : from;
    for (let d = from; ; d = (d + 1) % 7) {
      days.add(d);
      if (d === to) break;
    }
  }
  return days;
}

function parseTimes(text) {
  const spans = [];
  for (const part of text.split(',')) {
    const match = part.trim().match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const start = Number(match[1]) * 60 + Number(match[2]);
    let end = Number(match[3]) * 60 + Number(match[4]);
    if (start > 24 * 60 || end > 48 * 60) return null;
    if (end <= start) end += 24 * 60; // past midnight
    spans.push([start, end]);
  }
  return spans;
}

/** Parses the value into a week: 7 lists of [startMinute, endMinute] (end may pass midnight). Null if unsupported. */
export function parseOpeningHours(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (text === '24/7') return Array.from({ length: 7 }, () => [[0, 24 * 60]]);
  const week = Array.from({ length: 7 }, () => []);
  for (const raw of text.split(';')) {
    const rule = raw.trim();
    if (!rule) continue;
    const match = rule.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)+)?\s*(.*)$/);
    const days = match[1] ? parseDays(match[1].trim().replace(/,$/, '')) : new Set([0, 1, 2, 3, 4, 5, 6]);
    if (!days) return null;
    const rest = match[2].trim();
    let spans;
    if (/^(off|closed)$/i.test(rest)) spans = [];
    else if (rest === '24/7' || rest === '00:00-24:00') spans = [[0, 24 * 60]];
    else spans = parseTimes(rest);
    if (!spans) return null;
    for (const d of days) week[d] = spans;
  }
  return week;
}

const hhmm = minutes => {
  const m = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/**
 * { state: 'open' | 'closed' | 'unknown', until?, opensAt? } at `date` (local time).
 * `until` is when it closes (open) and `opensAt` the next opening today or later (closed).
 */
export function openState(value, date = new Date()) {
  const week = parseOpeningHours(value);
  if (!week) return { state: 'unknown' };
  const today = osmDay(date);
  const now = date.getHours() * 60 + date.getMinutes();
  // Today's spans, and yesterday's spans that run past midnight into today.
  const yesterday = (today + 6) % 7;
  for (const [start, end] of week[yesterday]) {
    if (end > 24 * 60 && now < end - 24 * 60) return { state: 'open', until: hhmm(end) };
  }
  for (const [start, end] of week[today]) {
    if (now >= start && now < end) return { state: 'open', until: end >= 24 * 60 && end - start >= 24 * 60 ? null : hhmm(end) };
  }
  for (let ahead = 0; ahead < 7; ahead += 1) {
    const day = (today + ahead) % 7;
    const next = week[day].map(([start]) => start).filter(start => ahead > 0 || start > now).sort((a, b) => a - b)[0];
    if (next != null) return { state: 'closed', opensAt: ahead === 0 ? hhmm(next) : `${DAYS[day]} ${hhmm(next)}` };
  }
  return { state: 'closed' };
}
