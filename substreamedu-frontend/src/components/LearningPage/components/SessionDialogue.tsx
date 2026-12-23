import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { Button } from '../../ui/button';
import { Textarea } from '../../ui/input';
import { DictionaryService, EvaluateSentenceResult } from '../../../services/DictionaryService';
import { SessionWord, decodeHtmlEntities } from '../utils/storyHighlightUtils';
import { openingLine, repeatsExample } from '../utils/sessionDialogue';
import styles from './SessionDialogue.module.css';

interface Props {
    words: SessionWord[];
    language: string;
    onExit: () => void;
}

export function SessionDialogue({ words, language, onExit }: Props) {
    const intl = useIntl();
    const t = (key: string) => intl.formatMessage({ id: 'dialogue.' + key });
    const [index, setIndex] = useState(0);
    const [previous, setPrevious] = useState<string[]>([]);
    const [hint, setHint] = useState(false);
    const [draft, setDraft] = useState('');
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);
    const [result, setResult] = useState<EvaluateSentenceResult | null>(null);
    const independent = previous.length > 0;
    const item = words[index];
    const word = decodeHtmlEntities(item.word);
    const meaning = decodeHtmlEntities(item.translation || item.definition || '');
    const context = decodeHtmlEntities(item.context || '');
    const line = openingLine(language, context);
    const showMeaning = !independent || hint || result ||
        !meaning.toLowerCase().replace(/\s+/g, ' ').includes(word.trim().toLowerCase().replace(/\s+/g, ' '));
    const copied = repeatsExample(draft, [context, ...previous]);

    const reset = (nextIndex: number, examples: string[] = []) => {
        setIndex(nextIndex);
        setPrevious(examples);
        setHint(false);
        setDraft('');
        setFailed(false);
        setResult(null);
    };

    const check = async () => {
        if (!draft.trim() || copied || pending || result) return;
        setPending(true);
        setFailed(false);
        try {
            const feedback = await DictionaryService.evaluateSentencePair(
                [{ word, meaning, context }], draft.trim(), language, intl.locale,
                independent ? { practiceStep: 'independent' } : { practiceStep: 'dialogue', partnerLine: line }
            );
            if (!feedback?.feedback?.trim() || (!independent && !feedback.partner_reply?.trim())) {
                setFailed(true);
            } else {
                setResult(feedback);
            }
        } catch {
            setFailed(true);
        } finally {
            setPending(false);
        }
    };

    return <section className={styles.panel} aria-labelledby="session-task">
        <header className={styles.header}>
            <Button type="button" variant="ghost" onClick={onExit}>
                {intl.formatMessage({ id: 'dialogue.back', defaultMessage: 'Back to summary' })}
            </Button>
            <span>{independent ? 2 : 1} / 2</span>
        </header>
        <h2 id="session-task">{t(independent ? 'write' : 'title')}</h2>
        {!independent && (
            <select aria-label={t('word')} value={index} disabled={pending || Boolean(result)}
                onChange={e => reset(Number(e.target.value))}>
                {words.map((w, i) => <option key={i} value={i}>{decodeHtmlEntities(w.word)}</option>)}
            </select>
        )}
        {showMeaning && meaning && <p className={styles.muted}>{meaning}</p>}
        {independent ? (
            <>
                <p>{t('recall')}</p>
                {!result && !hint && <Button variant="secondary" onClick={() => setHint(true)}>{t('hint')}</Button>}
                {(hint || result) && <strong lang={language}>{word}</strong>}
            </>
        ) : (
            <>
                {context && <blockquote lang={language}>{context}</blockquote>}
                <p className={styles.bubble} lang={language}>{line}</p>
            </>
        )}
        {result ? (
            <div className={styles.response} aria-live="polite">
                <p className={styles.mine} lang={language}>{draft}</p>
                {!independent && <p className={styles.bubble} lang={language}>{result.partner_reply}</p>}
                <div className={styles.feedback}>
                    <strong>{t(result.is_correct ? 'correct' : 'revise')}</strong>
                    <p>{result.feedback}</p>
                    {result.improved_version && result.improved_version.trim() !== draft.trim() &&
                        <blockquote lang={language}>{result.improved_version}</blockquote>}
                </div>
                <div className={styles.actions}>
                    <Button variant="secondary" onClick={() => setResult(null)}>{t('edit')}</Button>
                    {!independent ? (
                        <Button onClick={() => reset(index, [draft, result.improved_version || '', result.partner_reply || ''])}>
                            {t('write')}
                        </Button>
                    ) : (
                        <Button onClick={() => reset((index + 1) % words.length)}>{t(words.length > 1 ? 'next' : 'again')}</Button>
                    )}
                </div>
            </div>
        ) : (
            <>
                <label htmlFor="session-answer">{t(independent ? 'sentence' : 'instruction')}</label>
                <Textarea id="session-answer" rows={3} value={draft} lang={language}
                    maxLength={600} disabled={pending} autoFocus={independent || Boolean(draft)}
                    onChange={e => { setDraft(e.target.value); setFailed(false); }} />
                {copied && <p role="status">{t('different')}</p>}
                {failed && <p role="alert">{t('error')}</p>}
                <Button disabled={pending || !draft.trim() || copied} onClick={check}>
                    {t(pending ? 'pending' : independent ? 'check' : 'reply')}
                </Button>
            </>
        )}
    </section>;
}
