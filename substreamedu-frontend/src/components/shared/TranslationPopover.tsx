import React, { useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bookmark, Check, X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { translateKnown } from '../../locales/knownMessages';
import { LanguageContext } from '../LanguageContext';
import { TranslationData, SelectionPosition, TranslationOption } from '../VideoPage/types';
import { phraseChoice } from './phraseChoice';
import { meaningOptions, outcomeOf, phraseHints } from './translationPopover.logic';
import { TranslationSheet } from './TranslationSheet';
import { SideText, SolidFace, TurningSolid } from './TurningSolid';
import { useSavedMoment } from './useSavedMoment';
import styles from './TranslationPopover.module.css';

export interface TranslationPopoverProps {
    selectionPosition: SelectionPosition | null;
    isPopoverOpen: boolean;
    isLoading: boolean;
    isMobile?: boolean;
    selectedText: string | null;
    selectedSentence?: string | null;

    // Structured or flat translation data
    translationData?: TranslationData;
    translation?: string | null;
    definition?: string | null;
    transcription?: string | null;
    imageUrl?: string | null;
    showImage?: boolean;
    partOfSpeech?: string | null;
    register?: string | null;

    // AI contextual metadata fields
    recommendedSelections?: string[] | null;
    examples?: string[] | null;
    synonyms?: string[] | null;
    otherMeanings?: string[] | null;
    collocations?: string[] | null;
    chunks?: string[] | null;
    typicalContexts?: string[] | null;

    // Other meanings
    translationOptions?: TranslationOption[];
    onSelectOption?: (option: TranslationOption) => void;
    onSelectMeaning?: (meaning: string) => void;
    /** Translates another piece of the same sentence. */
    onChunkClick?: (chunk: string) => void;

    // Actions & state
    isSaving?: boolean;
    isAdmin?: boolean;
    showSubmitButton?: boolean;
    showSubscribeButton?: boolean;
    isOnboarding?: boolean;
    onSaveToDict?: () => void;
    onOpenReelModal?: () => void;
    onClose: () => void;
    onMouseEnter?: () => void;
    onRemoveImage?: () => void;
}

/** The translation of a chosen word: a solid bar at the word that turns from it to its translation (Spec 204). */
export const TranslationPopover: React.FC<TranslationPopoverProps> = props => {
    const translation = props.translationData?.translation ?? props.translation;
    const isVisible = Boolean(props.selectionPosition && props.isPopoverOpen && (translation || props.isLoading));
    const { saved, dismiss } = useSavedMoment(props, isVisible);

    if (typeof document === 'undefined') return null;
    return createPortal(
        <AnimatePresence>
            {(isVisible || saved) && <Popover key="popover-id" {...(saved ?? props)} isSaved={Boolean(saved)} onDismiss={dismiss} />}
        </AnimatePresence>,
        document.fullscreenElement || document.body,
    );
};

type PopoverProps = TranslationPopoverProps & { isSaved: boolean; onDismiss: () => void };

function Popover(props: PopoverProps) {
    const {
        selectionPosition: position, isLoading, isMobile = false, selectedText, selectedSentence, translationData: data,
        onChunkClick, onSelectOption, onSelectMeaning, onSaveToDict, onClose, onDismiss,
        isSaving = false, isSaved, showSubmitButton = true,
    } = props;
    const intl = useIntl();
    const { learningLanguage, fluentLanguage } = useContext(LanguageContext);
    const prefersReducedMotion = useReducedMotion();
    const word = selectedText ?? '';
    const translation = (data?.translation ?? props.translation)?.trim() || null;
    const outcome = outcomeOf(translation, [intl.formatMessage({ id: 'books.translationFailed', defaultMessage: 'Could not fetch translation' })]);

    // The word and the phrase it belongs to stay side by side while one of them is chosen.
    const [choice, setChoice] = useState<{ word: string; phrase: string; sentence: string } | null>(null);
    const isChosen = choice?.sentence === selectedSentence && (word === choice?.word || word === choice?.phrase);
    const recommended = data?.recommendedSelections ?? props.recommendedSelections ?? null;
    const chunks = data?.chunks ?? props.chunks ?? null;
    const suggested = word && selectedSentence && onChunkClick && !isLoading
        ? phraseChoice(word, selectedSentence, [...(recommended || []), ...(chunks || []), ...(data?.minimalUnit ? [data.minimalUnit] : [])])
        : null;
    const pair = outcome === 'limit' || outcome === 'guest' ? null
        : suggested && selectedSentence ? { word, phrase: suggested, sentence: selectedSentence }
            : isChosen ? choice : null;

    // The pages without options of their own forget the first translation as soon as another meaning is chosen.
    const [first, setFirst] = useState<{ word: string; translation: string } | null>(null);
    if (isLoading ? first : translation && first?.word !== word) setFirst(isLoading || !translation ? null : { word, translation });
    const options = props.translationOptions
        ?? meaningOptions(first?.translation ?? translation, data?.otherMeanings ?? props.otherMeanings);

    const otherSense = options.some(o => o.source === 'also' && o.text === translation);

    // A rejected match of a single word must not come back as an unchecked hint of the provider.
    const hints = !pair && !isLoading && onChunkClick && /\s/.test(word.trim()) ? phraseHints(word, selectedSentence, recommended, chunks) : [];

    const close = () => {
        onDismiss();
        onClose();
    };
    useEffect(() => {
        const handleKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || document.querySelector('[aria-modal="true"]')) return;
            // Only the popover is closed, not the reading mode or the film behind it.
            event.stopPropagation();
            onDismiss();
            onClose();
            window.getSelection()?.removeAllRanges();
        };
        const handleOutside = (event: MouseEvent) => {
            if (!document.getElementById('popover-id')?.contains(event.target as Node)) onDismiss();
        };
        window.addEventListener('keydown', handleKey, true);
        document.addEventListener('mousedown', handleOutside, true);
        return () => {
            window.removeEventListener('keydown', handleKey, true);
            document.removeEventListener('mousedown', handleOutside, true);
        };
    }, [onClose, onDismiss]);

    if (!position) return null;

    const isTranslated = !isLoading && outcome === 'translated' && Boolean(translation);
    const label = intl.formatMessage({ id: 'selection.close', defaultMessage: 'Close translation' });
    const face: SolidFace = isTranslated ? {
        key: `translation:${word}:${translation}`,
        tone: 'translation',
        content: <SideText text={translation || ''} lang={fluentLanguage || undefined} />,
    } : {
        key: `word:${word}`,
        tone: 'word',
        content: <>
            <SideText text={word} lang={learningLanguage || undefined} />
            {isLoading && <button type="button" className={styles.icon} onClick={close} aria-label={label}><X size={20} aria-hidden="true" /></button>}
        </>,
    };

    const canSave = Boolean(onSaveToDict) && (isLoading || (isTranslated && showSubmitButton));
    const saveText = isSaved ? intl.formatMessage({ id: 'popup.saved', defaultMessage: 'Saved' })
        : isSaving ? intl.formatMessage({ id: 'selection.saving', defaultMessage: 'Saving…' })
            : intl.formatMessage({ id: 'selection.save', defaultMessage: 'Save' });
    const saveFace: SolidFace = {
        key: isSaved ? 'saved' : 'save',
        tone: isSaved ? 'done' : 'action',
        content: <span className={styles.saveFace} data-long={saveText.length > 10}>
            {isSaved ? <Check size={26} aria-hidden="true" /> : <Bookmark size={24} aria-hidden="true" />}
            <span>{saveText}</span>
        </span>,
    };

    // Next to a word at the edge the popover would leave a narrow window, so it is centered there.
    const isNarrow = isMobile || window.innerWidth <= 768;
    const x = isNarrow ? `${window.innerWidth / 2}px` : `clamp(var(--least), ${position.x}px, calc(100vw - var(--most)))`;
    const y = position.showBelow ? '0%' : '-100%';
    const away = prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86 };

    return (
        <motion.div
            id="popover-id"
            role="dialog"
            aria-label={word}
            className={styles.popover}
            data-side={position.showBelow ? 'below' : 'above'}
            data-saved={isSaved}
            initial={{ ...away, x: '-50%', y }}
            animate={{ opacity: 1, scale: 1, x: '-50%', y }}
            exit={{ ...away, x: '-50%', y, transition: { duration: 0.14 } }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            style={{
                left: x,
                top: `${position.y}px`,
                transformOrigin: position.showBelow ? 'top center' : 'bottom center',
                ...(position.maxHeight ? { maxHeight: `${position.maxHeight}px` } : {}),
            }}
            onMouseEnter={props.onMouseEnter}
        >
            <div className={styles.solids} data-solids="">
                <TurningSolid className={styles.bar} face={face} isBusy={isLoading} />
                {canSave && (
                    <button type="button" className={styles.save} disabled={isLoading || isSaving || isSaved} onClick={onSaveToDict}
                        data-waiting={isLoading} data-hint={props.isOnboarding && isTranslated && !isSaving && !isSaved}
                        data-tip={intl.formatMessage({ id: 'selection.dictionary', defaultMessage: 'Save to your dictionary' })}>
                        <TurningSolid face={saveFace} isBusy={isSaving && !isSaved} />
                    </button>
                )}
            </div>
            <p className={styles.status} role="status">
                {isLoading ? intl.formatMessage({ id: 'selection.translating', defaultMessage: 'Translating…' })
                    : isSaved ? saveText : isTranslated ? translation : ''}
            </p>
            {(!isLoading || pair) && (
                <TranslationSheet
                    word={word}
                    pair={pair ? [pair.word, pair.phrase] : null}
                    isLocked={isLoading || isSaving || isSaved}
                    outcome={outcome}
                    message={outcome === 'translated' ? null : translateKnown(intl, translation || '')}
                    maxHeight={position.maxHeight}
                    transcription={data?.transcription ?? props.transcription}
                    partOfSpeech={otherSense ? null : data?.partOfSpeech ?? props.partOfSpeech}
                    register={otherSense ? null : data?.register ?? props.register}
                    definition={data?.definition ?? props.definition}
                    translation={translation}
                    imageUrl={(data ? data.showImage : props.showImage ?? true) ? data?.imageUrl ?? props.imageUrl : null}
                    options={onSelectOption || onSelectMeaning ? options : []}
                    hints={hints}
                    examples={otherSense ? null : data?.examples ?? props.examples}
                    synonyms={otherSense ? null : data?.synonyms ?? props.synonyms}
                    collocations={otherSense ? null : data?.collocations ?? props.collocations}
                    contexts={otherSense ? null : data?.typicalContexts ?? props.typicalContexts}
                    isLoading={isLoading}
                    showSubscribe={props.showSubscribeButton || outcome === 'limit'}
                    onTranslate={onChunkClick ? term => {
                        if (pair && (term === pair.word || term === pair.phrase)) setChoice(pair);
                        onChunkClick(term);
                    } : undefined}
                    onSelectOption={option => (onSelectOption ? onSelectOption(option) : onSelectMeaning?.(option.text))}
                    onOpenReel={props.isAdmin && word ? props.onOpenReelModal : undefined}
                    onRemoveImage={props.onRemoveImage}
                    onClose={close}
                />
            )}
        </motion.div>
    );
}
