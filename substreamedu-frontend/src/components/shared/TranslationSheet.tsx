import React, { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw, Smartphone, Volume2, X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { useTTS } from '../../hooks/useTTS';
import { translateWordLabel } from '../../locales/knownMessages';
import { LanguageContext } from '../LanguageContext';
import type { TranslationOption } from '../VideoPage/types';
import { EncounterHistory } from './EncounterHistory';
import { fitParts, Outcome } from './translationPopover.logic';
import styles from './TranslationPopover.module.css';

interface Props {
    word: string;
    /** The word and the phrase it belongs to. */
    pair: [string, string] | null;
    isLocked: boolean;
    isLoading: boolean;
    outcome: Outcome;
    message: string | null;
    maxHeight?: number;
    transcription?: string | null;
    partOfSpeech?: string | null;
    register?: string | null;
    translation: string | null;
    definition?: string | null;
    imageUrl?: string | null;
    options: TranslationOption[];
    hints: string[];
    examples?: string[] | null;
    synonyms?: string[] | null;
    collocations?: string[] | null;
    contexts?: string[] | null;
    showSubscribe?: boolean;
    onTranslate?: (term: string) => void;
    onSelectOption: (option: TranslationOption) => void;
    onOpenReel?: () => void;
    onRemoveImage?: () => void;
    onClose: () => void;
}

/** What is known about the word. It comes out from behind the bar and shows only as much as fits. */
export function TranslationSheet(props: Props) {
    const { word, pair, isLocked, isLoading, outcome, message, translation, onTranslate } = props;
    const intl = useIntl();
    const { learningLanguage } = useContext(LanguageContext);
    const { play, playingItemId } = useTTS();
    const [brokenImage, setBrokenImage] = useState<string | null>(null);
    const [page, setPage] = useState({ number: 0, from: 0 });
    const [next, setNext] = useState<number | null>(null);
    const [history, setHistory] = useState({ isOpen: false, changes: 0 });
    const sheet = useRef<HTMLDivElement>(null);
    const more = useRef<HTMLButtonElement>(null);

    const isTranslated = outcome === 'translated' && !isLoading;
    const definition = props.definition?.trim();
    const transcription = props.transcription?.replace(/^[/[\s]+|[/\]\s]+$/g, '').trim();
    const imageUrl = props.imageUrl?.trim();
    const marks = [props.partOfSpeech, props.register].filter((mark): mark is string => Boolean(mark?.trim())).map(mark => translateWordLabel(intl, mark));
    const lines: [string, string[]][] = [
        [intl.formatMessage({ id: 'popup.synonyms', defaultMessage: 'Synonyms' }), props.synonyms ?? []],
        [intl.formatMessage({ id: 'popup.useWith', defaultMessage: 'Goes with' }), props.collocations ?? []],
        [intl.formatMessage({ id: 'popup.contexts', defaultMessage: 'Where' }), props.contexts ?? []],
    ];
    const content = JSON.stringify([word, isLoading, outcome, props.options.length, props.hints, props.examples?.[0], lines, imageUrl, brokenImage]);

    const [shownWord, setShownWord] = useState(word);
    if (shownWord !== word) {
        setShownWord(word);
        setPage({ number: 0, from: 0 });
        setHistory({ isOpen: false, changes: 0 });
    }

    useLayoutEffect(() => {
        const element = sheet.current;
        if (!element || !more.current) return;
        const parts = Array.from(element.querySelectorAll<HTMLElement>('[data-part]'));
        // Opened examples need the room more than what stands above them.
        const from = history.isOpen ? parts.length - 1 : page.from;
        const isFirst = !history.isOpen && page.number === 0;
        delete element.dataset.tight;
        let end = fitParts(element, parts, more.current, from, isFirst);
        if (isFirst && end === 0) {
            // What the word means is worth more than how it sounds.
            element.dataset.tight = 'true';
            end = fitParts(element, parts, more.current, from, isFirst);
        }
        setNext(end);
        if (history.isOpen) more.current.hidden = true;
    }, [content, history, page, props.maxHeight, translation, definition]);

    const handleHistory = useCallback((isOpen: boolean) => setHistory(({ changes }) => ({ isOpen, changes: changes + 1 })), []);
    const closeLabel = intl.formatMessage({ id: 'selection.close', defaultMessage: 'Close translation' });

    return (
        <div className={styles.drawer}>
            <div ref={sheet} className={styles.sheet} data-first={page.number === 0 && !history.isOpen}>
                <div className={styles.head}>
                    {pair ? (
                        <div className={styles.boxes} role="group" aria-label={intl.formatMessage({ id: 'selection.translate', defaultMessage: 'Translate' })}>
                            {pair.map(term => (
                                <button key={term} type="button" className={styles.box} aria-pressed={term === word} disabled={isLocked} lang={learningLanguage || undefined}
                                    onClick={() => { if (term !== word) onTranslate?.(term); }}>{term}</button>
                            ))}
                        </div>
                    ) : message && !isLoading ? <p className={styles.message} role="alert">{message}</p>
                        : <h3 className={styles.word} lang={learningLanguage || undefined}>{word}</h3>}
                    {!message && (
                        <button type="button" className={styles.icon} onClick={() => play(word, 0, learningLanguage || 'en')} aria-pressed={playingItemId === 0}
                            aria-label={intl.formatMessage({ id: 'popup.listen', defaultMessage: 'Listen' })}><Volume2 size={20} aria-hidden="true" /></button>
                    )}
                    <button type="button" className={styles.icon} onClick={props.onClose} aria-label={closeLabel}><X size={20} aria-hidden="true" /></button>
                </div>

                {isTranslated && (transcription || marks.length > 0) && (
                    <p className={styles.marks}>
                        {transcription && <span className={styles.sound}>[{transcription}]</span>}
                        {marks.map(mark => <span key={mark}>{mark}</span>)}
                    </p>
                )}
                {!isLoading && message && pair && <p role="alert">{message}</p>}
                {!isLoading && outcome === 'failed' && onTranslate && (
                    <button type="button" className={styles.box} onClick={() => onTranslate(word)}>
                        <RotateCcw size={18} aria-hidden="true" />{intl.formatMessage({ id: 'popup.retry', defaultMessage: 'Try again' })}
                    </button>
                )}
                {!isLoading && outcome === 'guest' && (
                    <Link className={styles.box} to="/login" state={{ returnUrl: window.location.pathname + window.location.search }}>
                        {intl.formatMessage({ id: 'popup.signIn', defaultMessage: 'Sign in' })}
                    </Link>
                )}
                {!isLoading && props.showSubscribe && (
                    <a className={styles.box} href="/subscribe">{intl.formatMessage({ id: 'subscribeNow', defaultMessage: 'Subscribe' })}</a>
                )}

                {isTranslated && <>
                    <div data-part="" className={styles.meaning}>
                        {definition && definition !== translation && <p>{definition}</p>}
                        {imageUrl && imageUrl !== brokenImage && (
                            <div className={styles.picture}>
                                <img key={imageUrl} src={imageUrl} alt="" onError={() => setBrokenImage(imageUrl)} />
                                {props.onRemoveImage && (
                                    <button type="button" onClick={props.onRemoveImage}
                                        aria-label={intl.formatMessage({ id: 'popover.removeImage', defaultMessage: 'Remove image' })}><X size={14} aria-hidden="true" /></button>
                                )}
                            </div>
                        )}
                    </div>
                    <div data-part="">
                        {props.options.length > 1 && <>
                            <h4 className={styles.label}>{intl.formatMessage({ id: 'popup.meanings', defaultMessage: 'Other meanings' })}</h4>
                            <div className={styles.boxes}>
                                {props.options.map(option => (
                                    <button key={option.text} type="button" className={styles.box} disabled={isLocked}
                                        aria-pressed={translation?.toLowerCase() === option.text.trim().toLowerCase()}
                                        data-tip={option.usageNote || option.definition || undefined} onClick={() => {
                                            if (page.number > 0) setPage({ number: 0, from: 0 });
                                            props.onSelectOption(option);
                                        }}>
                                        {option.text}{option.register && <small>{translateWordLabel(intl, option.register)}</small>}
                                    </button>
                                ))}
                            </div>
                        </>}
                    </div>
                    <div data-part="">
                        {props.hints.length > 0 && <>
                            <h4 className={styles.label}>{intl.formatMessage({ id: 'popup.phrases', defaultMessage: 'Translate the phrase' })}</h4>
                            <div className={styles.boxes}>
                                {props.hints.map(phrase => (
                                    <button key={phrase} type="button" className={styles.box} disabled={isLocked} onClick={() => onTranslate?.(phrase)}>{phrase}</button>
                                ))}
                            </div>
                        </>}
                    </div>
                    <div data-part="">{props.examples?.[0] && <p className={styles.example} lang={learningLanguage || undefined}>{props.examples[0]}</p>}</div>
                    {lines.map(([label, values]) => (
                        <div key={label} data-part="">
                            {values.length > 0 && <p className={styles.line}><b>{label}</b> <span>{values.slice(0, 3).join(', ')}</span></p>}
                        </div>
                    ))}
                    <div data-part="">
                        {props.onOpenReel && (
                            <button type="button" className={styles.link} onClick={props.onOpenReel}
                                data-tip={intl.formatMessage({ id: 'reel.open', defaultMessage: 'Generate 9:16 Reel / TikTok' })}><Smartphone size={16} aria-hidden="true" /> Reel</button>
                        )}
                    </div>
                    <div data-part=""><EncounterHistory key={word} term={word} onChange={handleHistory} /></div>
                    <button ref={more} type="button" hidden className={`${styles.link} ${styles.more}`} onClick={() => setPage(({ number }) => (next === null ? { number: 0, from: 0 } : { number: number + 1, from: next }))}>
                        {next === null ? intl.formatMessage({ id: 'popup.back', defaultMessage: 'Back' }) : intl.formatMessage({ id: 'popup.more', defaultMessage: 'More about the word' })}
                    </button>
                </>}
            </div>
        </div>
    );
}
