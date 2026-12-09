import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Lightbulb, Share2 } from 'lucide-react';
import { SatarkNative, isNativeApp } from '../../native/satarkNative';
import { tipOfWeek, tipShareText } from '../../engine/scamTips';

const LANG_KEY = 'satark.tipLang';
const LABELS = {
  en: { heading: 'Scam of the week', sign: 'Warning sign', do: 'What to do', share: 'Share with family', other: 'हिंदी', older: 'Earlier tip', newer: 'Later tip', current: 'This week', copied: 'Copied — paste it in your family group.' },
  hi: { heading: 'इस हफ़्ते का स्कैम', sign: 'पहचान', do: 'क्या करें', share: 'परिवार को भेजें', other: 'English', older: 'पिछला', newer: 'अगला', current: 'इस हफ़्ते', copied: 'कॉपी हो गया — परिवार के ग्रुप में पेस्ट करें।' },
};

/** One scam pattern a week, in English or Hindi, with a one-tap share for family groups. Works offline. */
export default function ScamOfWeekCard() {
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem(LANG_KEY) === 'hi' ? 'hi' : 'en'; } catch { return 'en'; }
  });
  const [offset, setOffset] = useState(0);
  const [note, setNote] = useState('');
  const { tip } = tipOfWeek(Date.now(), offset);
  const text = tip[lang] || tip.en;
  const label = LABELS[lang];

  const switchLang = () => {
    const next = lang === 'en' ? 'hi' : 'en';
    setLang(next);
    try { localStorage.setItem(LANG_KEY, next); } catch { /* private mode */ }
  };

  const share = async () => {
    const body = tipShareText(tip, lang);
    setNote('');
    if (isNativeApp) return SatarkNative.shareText({ title: text.title, text: body }).catch(() => undefined);
    if (navigator.share) return navigator.share({ title: text.title, text: body }).catch(() => undefined);
    await navigator.clipboard?.writeText(body).then(() => setNote(label.copied)).catch(() => undefined);
    return undefined;
  };

  return (
    <section className="card" id="scam-of-week" lang={lang}>
      <div className="row-between">
        <div className="card-title"><Lightbulb size={18} /> <h2>{label.heading}</h2></div>
        <button type="button" className="btn btn-ghost" onClick={switchLang} id="btn-tip-lang">{label.other}</button>
      </div>
      <h3 id="tip-title">{text.title}</h3>
      <p>{text.how}</p>
      <p><strong>{label.sign}:</strong> {text.sign}</p>
      <p><strong>{label.do}:</strong> {text.do}</p>
      <div className="tip-nav">
        <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset - 1)} aria-label={label.older} id="btn-tip-prev">
          <ChevronLeft size={16} />
        </button>
        <button type="button" className="btn btn-primary" onClick={share} id="btn-tip-share"><Share2 size={16} /> {label.share}</button>
        <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset + 1)} aria-label={label.newer} id="btn-tip-next" disabled={offset >= 0}>
          <ChevronRight size={16} />
        </button>
      </div>
      {offset !== 0 && (
        <button type="button" className="btn btn-ghost btn-block" onClick={() => setOffset(0)} id="btn-tip-current">{label.current}</button>
      )}
      {note && <p className="notice" role="status">{note}</p>}
    </section>
  );
}
