import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { Check, Eye, EyeOff, Volume2 } from 'lucide-react';
import { SideText, TurningSolid } from '../../shared/TurningSolid';
import type { DictionaryItem } from '../hooks/useFlashcardsSession';
import { decodeHtmlEntities } from '../utils/storyHighlightUtils';
import styles from './Workspace.module.css';

const LARGEST = 60;
const clean = (text?: string | null) => decodeHtmlEntities(text || '').trim();

export const wordOf = (card: DictionaryItem) => clean(card.highlightedText);

export interface WordMark { done: boolean; text: string }

interface Props {
    cards: DictionaryItem[];
    markOf: (card: DictionaryItem, index: number) => WordMark;
    /** The sentence is being checked: the bars rock. */
    busy: boolean;
    playingItemId: number | null;
    onPlay: (text: string, id: number) => void;
    onWordClick: (word: string) => void;
}

/** The words of the task as solid bars (Spec 215): a press rolls a bar to its meaning, a used word turns green. The next words roll in the same way. */
export function WordBars({ cards, markOf, busy, playingItemId, onPlay, onWordClick }: Props) {
    const intl = useIntl();
    const task = cards.map(card => card.id).join('-');
    const [turned, setTurned] = useState<{ task: string; ids: readonly number[] }>({ task, ids: [] });
    const open = turned.task === task ? turned.ids : [];
    const toggle = (id: number) => setTurned({ task, ids: open.includes(id) ? open.filter(other => other !== id) : [...open, id] });

    return (
        <ul className={styles.words}>
            {cards.map((card, index) => {
                const word = wordOf(card);
                const translation = clean(card.translatedText);
                const definition = clean(card.definition);
                const meaning = translation || definition;
                const context = clean(card.context).replace(/^["“«]+|["”»]+$/g, '');
                const note = clean(card.note);
                const sound = (card.transcription || '').replace(/^[/[\s]+|[/\]\s]+$/g, '').trim();
                const isOpen = open.includes(card.id);
                const showsMeaning = isOpen && Boolean(meaning);
                const mark = markOf(card, index);
                const press = intl.formatMessage(isOpen
                    ? { id: 'flashcards.pair.hideHint', defaultMessage: 'Hide meaning' }
                    : { id: 'flashcards.pair.showHint', defaultMessage: 'Show meaning' });
                const Icon = isOpen ? EyeOff : Eye;
                return (
                    // By place, not by card: the same bar rolls to the next word.
                    <li key={index} data-testid={`pair-card-${index + 1}`}>
                        <div className={styles.solid} data-solids>
                            <TurningSolid isBusy={busy} face={{
                                key: `${card.id}:${showsMeaning}`,
                                tone: mark.done ? 'done' : showsMeaning ? 'translation' : 'word',
                                content: (
                                    <div className={styles.side}>
                                        <h2><SideText text={showsMeaning ? meaning : word} lang={showsMeaning ? undefined : 'en'} largest={LARGEST} /></h2>
                                        {(meaning || context || note) && (
                                            <>
                                                <Icon size={24} aria-hidden="true" />
                                                <button type="button" className={styles.press} aria-expanded={isOpen}
                                                    aria-label={`${press}: ${word}`} onClick={() => toggle(card.id)} />
                                            </>
                                        )}
                                    </div>
                                ),
                            }} />
                        </div>
                        <div className={styles.caption}>
                            {word && (
                                <button type="button" className={styles.listen} disabled={playingItemId === card.id}
                                    onClick={() => onPlay(word, card.id)}
                                    aria-label={intl.formatMessage({ id: 'flashcards.pair.listen', defaultMessage: 'Listen to {word}' }, { word })}>
                                    <Volume2 size={22} aria-hidden="true" />
                                    {sound && <span>[{sound}]</span>}
                                </button>
                            )}
                            <p className={styles.mark} data-done={mark.done}>
                                {mark.done && <Check size={20} aria-hidden="true" />}{mark.text}
                            </p>
                        </div>
                        {isOpen && (
                            <div className={styles.details}>
                                {translation && definition && definition !== translation && <p>{definition}</p>}
                                {context && <p lang="en">&ldquo;{context}&rdquo;</p>}
                                {note && <p><strong>{note}</strong></p>}
                                {word && <button type="button" className={styles.textButton} onClick={() => onWordClick(word)} aria-label={`YouGlish: ${word}`}>YouGlish</button>}
                            </div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
