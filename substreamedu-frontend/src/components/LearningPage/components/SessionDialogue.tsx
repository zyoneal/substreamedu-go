import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { useTTS } from '../../../hooks/useTTS';
import { DictionaryService, EvaluateSentenceResult } from '../../../services/DictionaryService';
import { PlainRoom } from '../room/PlainRoom';
import room from '../room/Room.module.css';
import { createRoomPlan } from '../room/room.logic';
import { detectTargetWordInSentence } from '../utils/pairSessionUtils';
import { openingLine, repeatsExample } from '../utils/sessionDialogue';
import { SessionWord, decodeHtmlEntities } from '../utils/storyHighlightUtils';
import { PracticeToolbar } from './PracticeToolbar';
import { Problem } from './Problem';
import { SentenceReview } from './SentenceReview';
import { WordBars } from './WordBars';
import styles from './Workspace.module.css';

interface Props {
    words: SessionWord[];
    language: string;
    onExit: () => void;
}

/** Two steps with one word (Spec 216): an answer to a line, then a sentence of one's own with the word recalled. */
export function SessionDialogue({ words, language, onExit }: Props) {
    const intl = useIntl();
    const { play, playingItemId } = useTTS();
    const t = (key: string) => intl.formatMessage({ id: 'dialogue.' + key });
    const [roomOf] = useState(createRoomPlan);
    const [index, setIndex] = useState(0);
    const [previous, setPrevious] = useState<string[]>([]);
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
    const copied = repeatsExample(draft, [context, ...previous]);
    const canCheck = Boolean(draft.trim()) && !copied && !pending;

    const reset = (nextIndex: number, examples: string[] = []) => {
        setIndex(nextIndex);
        setPrevious(examples);
        setDraft('');
        setFailed(false);
        setResult(null);
        document.documentElement.scrollTop = 0;
    };

    const check = async () => {
        if (!canCheck || result) return;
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

    const isUsed = detectTargetWordInSentence(draft, word);
    return (
        <PlainRoom room={roomOf(index)} docked>
            <PracticeToolbar exitLabel={intl.formatMessage({ id: 'dialogue.back', defaultMessage: 'Back to summary' })} onExit={onExit}>
                {!independent && words.length > 1 && (
                    <select className={styles.choice} aria-label={t('word')} value={index} disabled={pending || Boolean(result)}
                        onChange={e => reset(Number(e.target.value))}>
                        {words.map((w, i) => <option key={i} value={i}>{decodeHtmlEntities(w.word)}</option>)}
                    </select>
                )}
                <h1 className={styles.step}>{t(independent ? 'write' : 'title')} · {independent ? 2 : 1} / 2</h1>
            </PracticeToolbar>
            <div className={styles.workspace}>
                <WordBars
                    cards={[{ id: index, highlightedText: item.word, translatedText: item.translation, definition: item.definition, context: null, note: null, transcription: null }]}
                    recall={independent && !result}
                    busy={pending}
                    playingItemId={playingItemId}
                    onPlay={(text, id) => play(text, id, language)}
                    markOf={() => ({
                        done: isUsed,
                        text: isUsed
                            ? intl.formatMessage({ id: 'flashcards.pair.included', defaultMessage: 'Included' })
                            : intl.formatMessage({ id: 'flashcards.pair.required', defaultMessage: 'Use in sentence' }),
                    })}
                />

                <div className={styles.talk}>
                    {!independent && (
                        <div className={`${styles.sheet} ${styles.partner}`} data-tone="better" lang={language}>
                            {context && <p className={styles.context}>{context}</p>}
                            <p className={styles.sentence}>{line}</p>
                        </div>
                    )}
                    {result ? (
                        <>
                            <div className={`${styles.sheet} ${styles.mine}`} lang={language}><p className={styles.sentence}>{draft}</p></div>
                            {!independent && (
                                <div className={styles.sheet} data-tone="better" lang={language}><p className={styles.sentence}>{result.partner_reply}</p></div>
                            )}
                        </>
                    ) : (
                        <div>
                            {independent && <p className={styles.advice}>{t('recall')}</p>}
                            <div className={styles.task}>
                                <label htmlFor="session-answer" className={styles.label}>{t(independent ? 'sentence' : 'instruction')}</label>
                            </div>
                            <div className={styles.sheet}>
                                <textarea id="session-answer" className={styles.sentence} rows={2} value={draft} lang={language}
                                    maxLength={600} readOnly={pending} autoFocus={Boolean(draft)}
                                    onChange={e => { setDraft(e.target.value); setFailed(false); }}
                                    onKeyDown={e => {
                                        if (!(e.metaKey || e.ctrlKey) || e.key !== 'Enter') return;
                                        e.preventDefault();
                                        void check();
                                    }} />
                            </div>
                            {copied && <p className={styles.error} role="status">{t('different')}</p>}
                            {failed && <Problem>{t('error')}</Problem>}
                        </div>
                    )}
                </div>
                {result && (
                    <SentenceReview review={result} sentence={draft} verdict={t(result.is_correct ? 'correct' : 'revise')}
                        playingItemId={playingItemId} onPlay={(text, id) => play(text, id, language)} />
                )}
            </div>

            <div className={room.bar}>
                {result && (
                    <button type="button" className={room.forgot} onClick={() => setResult(null)}><span>{t('edit')}</span></button>
                )}
                {!result ? (
                    <button type="button" className={room.strong} disabled={!canCheck} onClick={() => void check()}>
                        <span>{t(pending ? 'pending' : independent ? 'check' : 'reply')}</span>
                    </button>
                ) : (
                    <button type="button" className={room.strong} onClick={() => (independent
                        ? reset((index + 1) % words.length)
                        : reset(index, [draft, result.improved_version || '', result.partner_reply || '']))}>
                        <span>{t(!independent ? 'write' : words.length > 1 ? 'next' : 'again')}</span>
                        <ArrowRight size={24} aria-hidden="true" />
                    </button>
                )}
            </div>
        </PlainRoom>
    );
}
