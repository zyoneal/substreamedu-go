import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import X from 'lucide-react/dist/esm/icons/x';
import Smartphone from 'lucide-react/dist/esm/icons/smartphone';
import { useIntl } from 'react-intl';
import { translateKnown, translateWordLabel } from '../../locales/knownMessages';
import styles from '../VideoPage/css/VideoPlayerPopover.module.css';
import { TranslationData, SelectionPosition, TranslationOption } from '../VideoPage/types';
import { TranslationOptionsGrid } from '../VideoPage/components/TranslationOptionsGrid';
import { EncounterHistory } from './EncounterHistory';
import { phraseChoice } from './phraseChoice';
import tools from './SelectionTools.module.css';
import { StreamingText } from '../ui/StreamingText';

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

    // Options grid
    translationOptions?: TranslationOption[];
    onSelectOption?: (option: TranslationOption) => void;
    onChunkClick?: (chunk: string) => void;
    onSelectMeaning?: (meaning: string) => void;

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

export const TranslationPopover: React.FC<TranslationPopoverProps> = ({
    selectionPosition,
    isPopoverOpen,
    isLoading,
    isMobile = false,
    isOnboarding = false,
    selectedText,
    selectedSentence,
    translationData,
    translation,
    definition,
    transcription,
    imageUrl,
    showImage = true,
    partOfSpeech,
    register,
    recommendedSelections,
    examples,
    synonyms,
    otherMeanings,
    collocations,
    chunks,
    typicalContexts,
    translationOptions,
    onSelectOption,
    onChunkClick,
    onSelectMeaning,
    isSaving = false,
    isAdmin = false,
    showSubmitButton = true,
    showSubscribeButton,
    onSaveToDict,
    onOpenReelModal,
    onClose,
    onMouseEnter,
    onRemoveImage,
}) => {
    const intl = useIntl();
    // Next to a word at the edge the popover would leave a narrow window, so it is centered there.
    const isNarrow = isMobile || window.innerWidth <= 768;
    const prefersReducedMotion = useReducedMotion();

    const activeTranslation = translationData?.translation ?? translation ?? null;
    const activeDefinition = translationData?.definition ?? definition ?? null;
    const activeTranscription = translationData?.transcription ?? transcription ?? null;
    const cleanTranscription = activeTranscription
        ? activeTranscription.replace(/^[/\[\s]+|[/\]\s]+$/g, '').trim()
        : null;
    const activeImageUrl = translationData?.imageUrl ?? imageUrl ?? null;
    const activeShowImage = translationData ? translationData.showImage : showImage;
    const [imageLoadFailed, setImageLoadFailed] = React.useState(false);

    React.useEffect(() => {
        setImageLoadFailed(false);
    }, [activeImageUrl]);
    const activePartOfSpeech = translationData?.partOfSpeech ?? partOfSpeech ?? null;
    const activeRegister = translationData?.register ?? register ?? null;
    const activeRecommendedSelections = translationData?.recommendedSelections ?? recommendedSelections ?? null;
    const activeExamples = translationData?.examples ?? examples ?? null;
    const activeSynonyms = translationData?.synonyms ?? synonyms ?? null;
    const activeCollocations = translationData?.collocations ?? collocations ?? null;
    const activeChunks = translationData?.chunks ?? chunks ?? null;
    const activeTypicalContexts = translationData?.typicalContexts ?? typicalContexts ?? null;

    const isVisible = Boolean(selectionPosition && isPopoverOpen && (activeTranslation || isLoading));

    const [choice, setChoice] = React.useState<{ word: string; phrase: string; sentence: string } | null>(null);
    React.useEffect(() => {
        if (!isPopoverOpen || choice?.sentence !== selectedSentence ||
            (selectedText !== choice?.word && selectedText !== choice?.phrase)) setChoice(null);
    }, [choice, isPopoverOpen, selectedSentence, selectedText]);

    const suggested = selectedText && selectedSentence && onChunkClick && !isLoading
        ? phraseChoice(selectedText, selectedSentence, [
            ...(activeRecommendedSelections || []), ...(activeChunks || []),
            ...(translationData?.minimalUnit ? [translationData.minimalUnit] : []),
        ]) : null;
    const pair = suggested && selectedText && selectedSentence
        ? { word: selectedText, phrase: suggested, sentence: selectedSentence }
        : choice?.sentence === selectedSentence && choice?.phrase === selectedText ? choice : null;

    if (typeof document === 'undefined') {
        return null;
    }

    const activeOptions: TranslationOption[] = translationOptions || (
        (translationData?.otherMeanings || otherMeanings)
            ? (translationData?.otherMeanings || otherMeanings || []).map((m) => ({
                text: m,
                source: 'also' as const,
            }))
            : []
    );

    const handleSelectOption = (opt: TranslationOption) => {
        if (onSelectOption) {
            onSelectOption(opt);
        } else if (onSelectMeaning) {
            onSelectMeaning(opt.text);
        }
    };

    // A rejected single-word match must not reappear as an unchecked provider hint.
    const showRelated = !pair && !isLoading && !isSaving && /\s/.test(selectedText?.trim() || '');
    const hasReachedLimit = activeTranslation && activeTranslation.includes('You have reached your free limit of 100 translations');
    const saveTitle = isSaving
        ? intl.formatMessage({ id: 'selection.saving', defaultMessage: 'Saving…' })
        : intl.formatMessage({ id: 'selection.dictionary', defaultMessage: 'Save to your dictionary' });
    const isErrorTranslation = activeTranslation?.includes('could not translate') || activeTranslation?.includes('Error fetching translation');

    return createPortal(
        <AnimatePresence>
            {isVisible && selectionPosition && (
                <motion.div
                    key="popover-id"
                    id="popover-id"
                    className={`${styles.popover} ${styles.glass3d} ${selectionPosition.showBelow ? styles.popoverBelow : ''} ${selectionPosition.isConstrained ? styles.popoverConstrained : ''}`}
                    initial={{
                        opacity: 0,
                        scale: prefersReducedMotion ? 1 : 0.94,
                        x: '-50%',
                        y: selectionPosition.showBelow ? 0 : '-100%',
                        left: `${isNarrow ? window.innerWidth / 2 : selectionPosition.x}px`,
                        top: `${selectionPosition.y}px`,
                    }}
                    animate={{
                        opacity: 1,
                        scale: 1,
                        x: '-50%',
                        y: selectionPosition.showBelow ? 0 : '-100%',
                        left: `${isNarrow ? window.innerWidth / 2 : selectionPosition.x}px`,
                        top: `${selectionPosition.y}px`,
                    }}
                    exit={{
                        opacity: 0,
                        scale: prefersReducedMotion ? 1 : 0.94,
                        x: '-50%',
                        y: selectionPosition.showBelow ? 0 : '-100%',
                    }}
                    transition={
                        prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 380, damping: 32 }
                    }
                    style={{
                        position: 'absolute',
                        transformOrigin: selectionPosition.showBelow ? 'top center' : 'bottom center',
                        ...(typeof CSS !== 'undefined' && CSS.supports && CSS.supports('backdrop-filter', 'blur(25px)')
                            ? {
                                backdropFilter: 'blur(25px)',
                                WebkitBackdropFilter: 'blur(25px)',
                            }
                            : {}),
                        zIndex: 10001,
                        ...(selectionPosition.maxHeight ? { maxHeight: `${selectionPosition.maxHeight}px` } : {}),
                    }}
                    onMouseEnter={onMouseEnter}
                >
                    <div className={styles.popoverArrow}></div>
                    <div className={styles.popoverContent}>
                {pair && onChunkClick && !hasReachedLimit && (
                    <div className={tools.choices} role="group"
                        aria-label={intl.formatMessage({ id: 'selection.translate', defaultMessage: 'Translate' })}>
                        {[pair.word, pair.phrase].map(term => (
                            <button key={term} type="button" aria-pressed={term === selectedText}
                                disabled={isSaving || isLoading} onClick={() => {
                                    if (term === selectedText) return;
                                    setChoice(pair);
                                    onChunkClick(term);
                                }}>{term}</button>
                        ))}
                    </div>
                )}
                {(!pair || hasReachedLimit || cleanTranscription) && (
                    <div className={styles.selectedTextRow}>
                        {(!pair || hasReachedLimit) && <h3 className={styles.selectedText}>{selectedText}</h3>}
                        {cleanTranscription && <span className={styles.transcription}>[{cleanTranscription}]</span>}
                    </div>
                )}
                {isLoading && (
                    <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0' }}>
                        <div className={styles.loader}>
                            <p className={styles['loader-text']}>{intl.formatMessage({ id: 'selection.translating', defaultMessage: 'Loading' })}</p>
                            <div className={styles.load}></div>
                        </div>
                    </div>
                )}

                <div className={styles.popoverBody}>
                    <div className={styles.popoverBodyText}>
                        {activeTranslation?.trim() && (
                            <div className={styles.mainTranslationRow}>
                                <span className={`${styles.mainTranslationText} ${isErrorTranslation ? styles.errorText : ''}`}>
                                    <StreamingText text={translateKnown(intl, activeTranslation)} />
                                </span>
                                {(activePartOfSpeech || activeRegister) && (
                                    <div className={styles.inlineBadges}>
                                        {activePartOfSpeech && (
                                            <span className={styles.posTagSm}>{translateWordLabel(intl, activePartOfSpeech)}</span>
                                        )}
                                        {activeRegister && (
                                            <span className={`${styles.registerBadgeSm} ${styles[`register_${activeRegister}`] || ''}`}>
                                                {translateWordLabel(intl, activeRegister)}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {activeDefinition && activeDefinition.trim() !== '' && activeDefinition !== activeTranslation && (
                            <div className={styles.popoverDefinitionSubtitle}>
                                <StreamingText text={activeDefinition} />
                            </div>
                        )}
                    </div>

                    {Boolean(activeImageUrl && activeImageUrl.trim() && activeShowImage && !imageLoadFailed) && (
                        <div className={styles.popoverBodyImage} style={{ position: 'relative' }}>
                            <img
                                src={activeImageUrl || undefined}
                                alt=""
                                className={styles.translationImage}
                                onError={() => setImageLoadFailed(true)}
                            />
                            {onRemoveImage && (
                                <button
                                    type="button"
                                    className={styles.imageCloseButton}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onRemoveImage();
                                    }}
                                    title={intl.formatMessage({ id: 'popover.removeImage', defaultMessage: 'Remove image' })}
                                    aria-label={intl.formatMessage({ id: 'popover.removeImage', defaultMessage: 'Remove image' })}
                                >
                                    ×
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {selectedText && !isLoading && <EncounterHistory key={selectedText} term={selectedText} />}
                <TranslationOptionsGrid
                    currentTranslation={activeTranslation}
                    selectedSentence={selectedSentence}
                    recommendedSelections={showRelated ? activeRecommendedSelections : null}
                    translationOptions={activeOptions}
                    chunks={showRelated ? activeChunks?.filter(chunk => chunk !== selectedText) : null}
                    synonyms={activeSynonyms}
                    collocations={activeCollocations}
                    examples={activeExamples}
                    typicalContexts={activeTypicalContexts}
                    onSelectOption={handleSelectOption}
                    onChunkClick={onChunkClick || (() => {})}
                />
                    </div>

                <div className={styles.popoverActions}>
                    <div className={styles.actionButtons}>
                        {showSubmitButton && !isLoading && !isErrorTranslation && !hasReachedLimit && onSaveToDict && (
                            <button
                                type="button"
                                onClick={onSaveToDict}
                                className={`${styles.saveButton} ${isOnboarding ? styles.saveButtonOnboarding : ''}`}
                                disabled={isSaving}
                                title={saveTitle}
                            >
                                <span>{isSaving || isOnboarding ? saveTitle : intl.formatMessage({ id: 'selection.save', defaultMessage: 'SAVE' })}</span>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                                    <polyline points="17 21 17 13 7 13 7 21"></polyline>
                                    <polyline points="7 3 7 8 15 8"></polyline>
                                </svg>
                            </button>
                        )}
                        {isAdmin && selectedText && onOpenReelModal && (
                            <button
                                type="button"
                                onClick={onOpenReelModal}
                                className={styles.reelButton}
                                title={intl.formatMessage({ id: 'reel.open', defaultMessage: 'Generate 9:16 Reel / TikTok' })}
                            >
                                <span className="flex items-center gap-1.5"><Smartphone size={14} /> REEL</span>
                            </button>
                        )}
                        {(showSubscribeButton || activeTranslation?.startsWith("You have reached")) && (
                            <button
                                type="button"
                                className={styles.iconButton}
                                style={{ color: 'var(--color-ink, #0a0a0a)', background: 'rgba(10, 10, 10, 0.08)' }}
                                onClick={() => {
                                    window.location.href = "/subscribe";
                                }}
                                aria-label={intl.formatMessage({
                                    id: "subscribeNow",
                                    defaultMessage: "Subscribe"
                                })}
                                title={intl.formatMessage({
                                    id: "subscribeNow",
                                    defaultMessage: "Subscribe"
                                })}
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
                                </svg>
                            </button>
                        )}
                        <button
                            type="button"
                            className={styles.closeButton}
                            onClick={onClose}
                            aria-label={intl.formatMessage({ id: 'selection.close', defaultMessage: 'Close translation' })}
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>
        </motion.div>
    )}
</AnimatePresence>,
(typeof document !== 'undefined' && (document.fullscreenElement || document.body)) || document.body
);
};
