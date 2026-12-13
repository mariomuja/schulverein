'use client';

import { useEffect, useRef, useState } from 'react';
import FieldHelp from './FieldHelp';

const widgetLanguage = {
  ar: 'ar',
  bn: 'bn',
  de: 'de',
  en: 'en',
  es: 'es-es',
  fr: 'fr-fr',
  hi: 'hi',
  th: 'th',
  tr: 'tr',
  vi: 'vi',
  zh: 'zh-cn',
};

export default function AltchaCheck({ challenge, resetKey, lang = 'de', failedText, onPayload }) {
  const holder = useRef(null);
  const onPayloadRef = useRef(onPayload);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onPayloadRef.current = onPayload;
  }, [onPayload]);

  useEffect(() => {
    if (!challenge) return undefined;
    const node = holder.current;
    if (!node) return undefined;
    let widget = null;
    let ignore = false;

    import('altcha')
      .then(() => import('altcha/i18n/all'))
      .then(() => {
        if (ignore) return;
        widget = document.createElement('altcha-widget');
        widget.setAttribute('auto', 'onload');
        widget.setAttribute('challenge', JSON.stringify(challenge));
        widget.setAttribute('configuration', JSON.stringify({ hideFooter: true, hideLogo: true }));
        widget.setAttribute('language', widgetLanguage[lang] || 'de');
        widget.setAttribute('name', 'altcha-widget');
        widget.addEventListener('statechange', (event) => {
          if (ignore) return;
          const detail = event.detail ? event.detail : null;
          const state = detail ? detail.state : '';
          const payload = detail && detail.payload ? String(detail.payload) : '';
          if (state === 'verified' && payload) {
            setFailed(false);
            onPayloadRef.current(payload);
            return;
          }
          if (state === 'error' || state === 'expired') {
            onPayloadRef.current('');
            setFailed(true);
          }
        });
        node.replaceChildren(widget);
      });

    return () => {
      ignore = true;
      if (widget) widget.remove();
    };
  }, [challenge, lang, resetKey]);

  if (!challenge) return null;

  return (
    <div className="mb-3 join-check">
      <div className="d-flex align-items-center gap-2">
        <div className="join-check-widget" ref={holder} />
        <FieldHelp
          label="Erklärung der Prüfung"
          text="Das ist eine Prüfung in dieser Website. Sie erkennt, ob ein Mensch das Formular sendet, und hält automatische Einträge fern."
        />
      </div>
      {failed ? (
        <div className="alert alert-warning mt-2 mb-0" role="alert">
          {failedText}
        </div>
      ) : null}
    </div>
  );
}
