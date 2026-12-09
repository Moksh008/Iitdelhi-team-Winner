import React, { useEffect, useState } from 'react';
import { PhoneIncoming } from 'lucide-react';
import { SatarkNative, isNativeApp } from '../../native/satarkNative';
import { checkCaller } from '../../engine/callerCheck';
import { loadBundledIntelFeed } from '../../engine/intelFeed';

const CHIP = { high: 'danger', caution: 'warning', info: 'primary' };

/**
 * "Warn me before I answer" (Android call screening) and a manual number check.
 * Numbers are checked on the phone; reported numbers are compared as hashes.
 */
export default function CallerCheckCard() {
  const [screening, setScreening] = useState(null);
  const [note, setNote] = useState('');
  const [number, setNumber] = useState('');
  const [verdict, setVerdict] = useState(null);

  const refresh = () => SatarkNative.getCallScreening().then(setScreening).catch(() => undefined);
  useEffect(() => {
    refresh();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const enable = async () => {
    const result = await SatarkNative.requestCallScreening().catch(() => null);
    setNote({
      enabled: 'On. Satark will warn you when a reported, foreign or hidden number calls.',
      denied: 'Not switched on. You can try again any time.',
      unsupported: 'This phone does not let apps check incoming calls (needs Android 10 or newer).',
    }[result?.status] || 'Could not switch it on.');
    refresh();
  };

  const check = async (event) => {
    event.preventDefault();
    const typed = number.trim();
    if (!typed) return;
    if (isNativeApp) {
      const result = await SatarkNative.checkNumber({ number: typed }).catch(() => null);
      if (result?.kind) return setVerdict(result);
    }
    const { feed } = await loadBundledIntelFeed();
    setVerdict(await checkCaller(typed, feed));
  };

  return (
    <section className="card" id="caller-check-card">
      <div className="card-title"><PhoneIncoming size={20} /> <h2>Warn me before I answer</h2></div>
      <p className="muted">
        Satark checks each incoming number on this phone and warns you if it was reported for scams, is a foreign number,
        or is hidden. Calls are never blocked.
      </p>
      {isNativeApp && screening?.enabled && <p className="notice" id="call-screening-on">On — incoming numbers are being checked.</p>}
      {isNativeApp && screening && !screening.enabled && (
        <button type="button" className="btn btn-primary btn-block" id="btn-call-screening" onClick={enable} disabled={!screening.supported}>
          {screening.supported ? 'Turn on call warnings' : 'Needs Android 10 or newer'}
        </button>
      )}
      {note && <p className="notice" role="status">{note}</p>}

      <form className="field" onSubmit={check} style={{ marginTop: 12 }}>
        <label htmlFor="number-input">Check a number that called or messaged you</label>
        <div className="btn-row">
          <input id="number-input" className="input" inputMode="tel" autoComplete="off" value={number}
            placeholder="e.g. +91 98765 43210" onChange={event => { setNumber(event.target.value); setVerdict(null); }} />
          <button type="submit" className="btn btn-primary" disabled={!number.trim()} id="btn-number-check">Check</button>
        </div>
      </form>
      {verdict && (
        verdict.level ? (
          <div className={verdict.level === 'high' ? 'alert-banner' : 'notice'} role="status" id="number-verdict">
            <div>
              <span className={`chip ${CHIP[verdict.level]}`}>{verdict.title}</span>
              <p>{verdict.detail}</p>
            </div>
          </div>
        ) : (
          <p className="muted" id="number-verdict">
            Not on Satark&apos;s list of reported numbers. That doesn&apos;t prove it is safe: if the caller asks for an OTP, a PIN or money, hang up and call back on an official number.
          </p>
        )
      )}
      <p className="fine-print">Banks&apos; service calls now come from numbers starting 1600 (TRAI rule). A “bank” calling from an ordinary mobile number is a warning sign.</p>
    </section>
  );
}
