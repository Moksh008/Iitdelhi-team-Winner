/**
 * Who is calling? A check of the incoming number alone, before the call is answered.
 * Kotlin twin: android CallerCheck.kt (used by the call-screening service); both
 * are tested against shared/caller-check-vectors.json.
 *
 * Order matters:
 *  1. +91 1600/1601 (verified bank, financial and service lines) and 140
 *     (registered telemarketers) are TRAI-assigned ranges. TRAI does not allow
 *     apps to tag or block them, so they are only labelled, never warned about.
 *  2. A number on the signed scam-intel feed (hashed, 2+ independent sources).
 *  3. Any non-Indian number: Indian police, banks, TRAI and couriers don't call from abroad.
 *  4. A hidden number.
 * Everything else is an ordinary number and raises nothing (no alert fatigue).
 */
import { normalizePhone } from './intelFeed.js';

export const CALLER_TEXT = {
  reported: {
    level: 'high',
    title: 'Reported scam number',
    detail: "This number is on Satark's list of numbers reported for scams. Don't share an OTP, don't install any app and don't pay. If you answer, put the call on speaker so Satark can listen.",
  },
  international: {
    level: 'caution',
    title: 'International number',
    detail: 'Indian police, CBI, TRAI, banks and courier companies do not call you from foreign numbers. If the caller claims to be one of them, hang up.',
  },
  hidden: {
    level: 'caution',
    title: 'Caller ID hidden',
    detail: "You can't call this number back to check who it was. Don't share an OTP or pay anyone whose number you can't verify.",
  },
  registered_service: {
    level: 'info',
    title: 'Registered service line (1600)',
    detail: 'Numbers starting 1600 / 1601 are given only to verified banks, financial and service companies under TRAI rules. Still, never share an OTP or PIN on any call.',
  },
  registered_promo: {
    level: 'info',
    title: 'Registered telemarketer (140)',
    detail: 'A promotional call from a sender registered with TRAI.',
  },
  ordinary: { level: null, title: '', detail: '' },
};

/** Classifies the number itself, without the reported list. */
export function classifyNumber(raw) {
  const text = String(raw || '').trim();
  const digits = text.replace(/\D/g, '');
  if (!digits) return { kind: 'hidden', mobile: false };
  const international = (text.startsWith('+') && !digits.startsWith('91'))
    || (digits.startsWith('00') && !digits.startsWith('0091'));
  if (international) return { kind: 'international', mobile: false };
  const normalized = normalizePhone(text);
  const national = normalized.length === 12 && normalized.startsWith('91') ? normalized.slice(2) : digits;
  if (national.startsWith('1600') || national.startsWith('1601')) return { kind: 'registered_service', mobile: false };
  if (national.startsWith('140') && national.length === 10) return { kind: 'registered_promo', mobile: false };
  return { kind: 'ordinary', mobile: /^[6-9]\d{9}$/.test(national) };
}

/**
 * Full check. `feed` is a verified IntelFeed (or null). Resolves
 * { kind, mobile, level, title, detail }.
 */
export async function checkCaller(raw, feed = null) {
  let result = classifyNumber(raw);
  const labelOnly = result.kind === 'hidden' || result.kind.startsWith('registered_');
  if (!labelOnly && feed && await feed.hasPhone(raw)) result = { ...result, kind: 'reported' };
  return { ...result, ...CALLER_TEXT[result.kind] };
}

/** Categories where the caller usually claims to be a bank. */
export const BANK_CLAIM_CATEGORIES = new Set(['kyc_or_account_block', 'safe_account_transfer', 'prize_or_refund']);
