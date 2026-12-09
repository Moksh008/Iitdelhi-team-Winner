import React from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';

const RISK_TEXT = {
  high: 'High risk',
  caution: 'Caution',
  low: 'Low risk — some warning signs',
  insufficient_evidence: 'No scam signs',
};

/** Itemised report: each sign that was found, the words that matched it, and the statement behind it. */
function ReportDetails({ result, idPrefix }) {
  const percent = Math.round((result.conversation_score || 0) * 100);
  return (
    <div className="report" id={`${idPrefix}-report`}>
      <p className="fine-print">
        <strong>Risk:</strong> {RISK_TEXT[result.risk_level] || result.risk_level} · <strong>Scam score:</strong> {percent}/100
        {result.category && <> · <strong>Pattern:</strong> {result.title || result.category}</>}
      </p>
      {result.indicators.length > 0 && (
        <>
          <p className="fine-print"><strong>Signs found ({result.indicators.length}):</strong></p>
          <ul className="list" id={`${idPrefix}-signs`}>
            {result.indicators.map(item => (
              <li key={item.cluster}>
                {item.label}
                {item.terms?.length > 0 && <span className="muted"> — heard: “{item.terms.join('”, “')}”</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      {result.trigger && <p className="trigger-line" id={`${idPrefix}-trigger`}>Triggered by: “{result.trigger}”</p>}
    </div>
  );
}

/** Outcome of the on-device rules for a checked message or recording. */
export default function RuleResult({ result, onAlert, idPrefix = 'check', hideSafe = false }) {
  if (!result) return null;
  if (result.action_tier > 0) {
    return (
      <div className="alert-banner" role="alert" id={`${idPrefix}-result`}>
        <AlertTriangle size={22} />
        <div>
          <strong>{result.title}</strong>
          <p>{result.advice}</p>
          <ReportDetails result={result} idPrefix={idPrefix} />
          <button type="button" id={`btn-${idPrefix}-details`} className="btn btn-danger" onClick={() => onAlert(result)}>
            View details & nearby help
          </button>
        </div>
      </div>
    );
  }
  if (result.indicators.length > 0) {
    return (
      <div className="notice warning" id={`${idPrefix}-result`}>
        <div className="result-line"><Info size={16} /> <strong>Low risk: {result.indicators.length} warning sign{result.indicators.length > 1 ? 's' : ''} found</strong></div>
        <p>
          These signs alone are common in normal calls and messages too, so Satark did not raise an alert. Be careful if the
          caller also asks for an OTP or PIN, money, a screen-sharing app, or tells you to keep it secret.
        </p>
        <ReportDetails result={result} idPrefix={idPrefix} />
      </div>
    );
  }
  if (hideSafe) return null;
  return (
    <div className="notice success result-line" id={`${idPrefix}-result`}>
      <CheckCircle2 size={16} /> No scam signs found. Still verify before paying anyone new.
    </div>
  );
}
