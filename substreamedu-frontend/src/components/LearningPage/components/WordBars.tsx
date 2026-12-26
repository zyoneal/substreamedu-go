import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { Check, Eye, EyeOff, Volume2 } from 'lucide-react';
import { SideText, TurningSolid } from '../../shared/TurningSolid';
import type { DictionaryItem } from '../hooks/useFlashcardsSession';
import { decodeHtmlEntities } from '../utils/storyHighlightUtils';
import styles from './Workspace.module.css';

const LARGEST = 60;
const plain = (text: string) => text.toLowerCase().replace(/\s+/g, ' ');
const clean = (text?: string | null) => decodeHtmlEntities(text || '').trim();

export type BarCard = Pick<DictionaryItem, 'id' | 'highlightedText' | 'translatedText' | 'definition' | 'context' | 'note' | 'transcription'>;

export const wordOf = (card: Pick<DictionaryItem, 'highlightedText'>) => clean(card.highlightedText);

export interface WordMark { done: boolean; text: string }

interface Props {
    cards: readonly BarCard[];
    markOf: (card: BarCard, index: number) => WordMark;
    /** The sentence is being checked: the bars rock. */
    busy: boolean;
    playingItemId: number | null;
    onPlay: (text: string, id: number) => void;
    onWordClick?: (word: string) => void;
    /** The word has to be recalled: the bar shows its meaning first and a press shows the word. */
    recall?: boolean;
}

/** The words of the task as solid bars (Spec 215): a press rolls a bar to its meaning, a used word turns green. The next words roll in the same way. */
export function WordBars({ cards, markOf, busy, playingItemId, onPlay, onWordClick, recall = false }: Props) {
    const intl = useIntl();
    const task = `${recall}:${cards.map(card => card.id).join('-')}`;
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
                const showsWord = recall ? isOpen : !isOpen || !meaning;
                const clue = recall && (!meaning || plain(meaning).includes(plain(word))) ? '?' : meaning;
                const mark = markOf(card, index);
                const press = recall && !isOpen ? intl.formatMessage({ id: 'dialogue.hint', defaultMessage: 'Show word' }) : `${intl.formatMessage(isOpen !== recall
                    ? { id: 'flashcards.pair.hideHint', defaultMessage: 'Hide meaning' }
                    : { id: 'flashcards.pair.showHint', defaultMessage: 'Show meaning' })}: ${word}`;
                const Icon = isOpen ? EyeOff : Eye;
                return (
                    // By place, not by card: the same bar rolls to the next word.
                    <li key={index} data-testid={`pair-card-${index + 1}`}>
                        <div className={styles.solid} data-solids>
                            <TurningSolid isBusy={busy} face={{
                                key: `${task}:${card.id}:${showsWord}`,
                                tone: mark.done ? 'done' : showsWord ? 'word' : 'translation',
                                content: (
                                    <div className={styles.side}>
                                        <h2><SideText text={showsWord ? word : clue} lang={showsWord ? 'en' : undefined} largest={LARGEST} /></h2>
                                        {(recall || meaning || context || note) && (
                                            <>
                                                <Icon size={24} aria-hidden="true" />
                                                <button type="button" className={styles.press} aria-expanded={isOpen}
                                                    aria-label={press} onClick={() => toggle(card.id)} />
                                            </>
                                        )}
                                    </div>
                                ),
                            }} />
                        </div>
                        <div className={styles.caption}>
                            {word && (!recall || isOpen) && (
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
                        {isOpen && !recall && (
                            <div className={styles.details}>
                                {translation && definition && definition !== translation && <p>{definition}</p>}
                                {context && <p lang="en">&ldquo;{context}&rdquo;</p>}
                                {note && <p><strong>{note}</strong></p>}
                                {word && onWordClick && <button type="button" className={styles.textButton} onClick={() => onWordClick(word)} aria-label={`YouGlish: ${word}`}>YouGlish</button>}
                            </div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
