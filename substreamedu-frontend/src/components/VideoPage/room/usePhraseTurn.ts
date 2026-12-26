import { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { translateKnown } from '../../../locales/knownMessages';
import { SubtitleService } from '../../../services/SubtitleService';
import { failureText, GUEST_LIMIT } from '../../shared/translationPopover.logic';

interface Options {
  /** The phrase on the bar, or an empty string. */
  phrase: string;
  resourceName: () => string;
  extendedContext: () => string | undefined;
  learningLanguage: string;
  fluentLanguage: string | null;
  onAsk: () => void;
  onNoLanguage: () => void;
  onFail: (message: string) => void;
}

/** The other side of the phrase: it is translated when the bar is turned for the first time (Spec 202). */
export function usePhraseTurn(options: Options) {
  const intl = useIntl();
  const { phrase, fluentLanguage } = options;
  const [turned, setTurned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [back, setBack] = useState('');
  const known = useRef(new Map<string, string>());
  const request = useRef(0);
  const latest = useRef(options);
  latest.current = options;

  // The next phrase always arrives in English.
  useEffect(() => {
    request.current += 1;
    setTurned(false);
    setBusy(false);
  }, [phrase, fluentLanguage]);
  useEffect(() => () => { request.current += 1; }, []);

  const turn = useCallback(async () => {
    const { phrase, fluentLanguage, learningLanguage, resourceName, extendedContext, onAsk, onNoLanguage, onFail } = latest.current;
    if (turned) { setTurned(false); return; }
    if (!phrase || busy) return;
    onAsk();
    if (!fluentLanguage) { onNoLanguage(); return; }
    const key = `${fluentLanguage}:${phrase}`;
    let text = known.current.get(key);
    if (!text) {
      const own = ++request.current;
      setBusy(true);
      try {
        const answer = await SubtitleService.getTranslationProd({
          resourceName: resourceName(),
          highlightedText: phrase,
          context: phrase,
          extendedContext: extendedContext(),
          learningLanguage,
          fluentLanguage,
          disableLemmatization: true,
        });
        if (own !== request.current) return;
        text = answer?.translation?.trim();
        if (!text) throw new Error('No translation');
        // The free limit comes as a text in the place of the translation.
        if (text.startsWith('You have reached')) { setBusy(false); onFail(text); return; }
        known.current.set(key, text);
      } catch (error) {
        if (own !== request.current) return;
        setBusy(false);
        // The sign-in prompt is already open.
        if (error instanceof Error && error.message === 'GUEST_LIMIT_REACHED') return;
        const reason = failureText(error);
        if (reason === GUEST_LIMIT) { onFail(translateKnown(intl, reason)); return; }
        onFail(intl.formatMessage({ id: 'room.turnFailed', defaultMessage: 'Could not translate the phrase. Try again.' }));
        return;
      }
      setBusy(false);
    }
    setBack(text);
    setTurned(true);
  }, [turned, busy, intl]);

  return { turned, busy, back, turn };
}
