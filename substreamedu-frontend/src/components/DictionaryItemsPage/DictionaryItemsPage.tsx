import React from 'react';
import { useIntl } from 'react-intl';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Download from 'lucide-react/dist/esm/icons/download';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import Shuffle from 'lucide-react/dist/esm/icons/shuffle';
import Play from 'lucide-react/dist/esm/icons/play';

import { useTTS } from '../../hooks/useTTS';
import { useSourceTitle } from '../../hooks/useSourceTitle';
import { translateKnown, translateSource } from '../../locales/knownMessages';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { DictionaryTermsList } from './DictionaryTermsList';
import { ParallaxFlashcardTicket } from './ParallaxFlashcardTicket';
import { useDictionaryItemsSession } from './useDictionaryItemsSession';
import styles from './css/DictionaryItemsPage.module.css';

const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};

const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] } },
};

const redirectToYouglish = (word: string) => {
    window.open(`https://youglish.com/pronounce/${word}/english`, '_blank');
};

const DictionaryItemsPage: React.FC = () => {
    usePixzenTheme();
    const intl = useIntl();
    const { resourceName } = useParams<{ resourceName: string }>();
    const navigate = useNavigate();
    const { play: playTTS, playingItemId } = useTTS();
    const pageTitle = translateSource(intl, useSourceTitle(resourceName)).replace(/_/g, ' ');

    const {
        dictionaryItems, currentIndex, setCurrentIndex, error, flipped,
        animationState, isShuffle, isLoadingMore, totalCount, isLoading,
        isFetchingAll, isExporting, loadMoreRef, showNextCard, showPreviousCard,
        toggleCardFlip, handleToggleShuffle, exportAnki, deleteItem,
        onTouchStart, onTouchMove, onTouchEnd, imageFailed, handleImageError,
    } = useDictionaryItemsSession(resourceName);

    const activeCard = dictionaryItems[currentIndex];
    const displayTotal = totalCount > 0 ? totalCount : dictionaryItems.length;

    return (
        <motion.div className={styles.pageContainer} initial="hidden" animate="visible" variants={containerVariants}>
            <div className="pixzenGrain" aria-hidden="true" />

            <motion.div className={styles.header} variants={itemVariants}>
                <div className={styles.headerLeft}>
                    <button
                        onClick={() => navigate(-1)}
                        className={styles.backButton}
                        aria-label={intl.formatMessage({ id: 'wordSet.back', defaultMessage: 'Go back' })}
                        title={intl.formatMessage({ id: 'wordSet.back', defaultMessage: 'Go back' })}
                    >
                        <ArrowLeft size={18} aria-hidden="true" />
                    </button>
                    <div className={styles.titleSection}>
                        <h1 className={styles.pageTitle}>{pageTitle}</h1>
                        <span className={styles.itemCount}>
                            {totalCount > 0
                                ? intl.formatMessage({ id: 'wordSet.termCount', defaultMessage: '{loaded} / {total} terms' }, { loaded: dictionaryItems.length, total: totalCount })
                                : intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: dictionaryItems.length })}
                        </span>
                    </div>
                </div>
                <div className={styles.headerActions}>
                    <button
                        onClick={exportAnki}
                        className={styles.actionButton}
                        aria-label={intl.formatMessage({ id: 'wordSet.ankiExportHint', defaultMessage: 'Download as Anki Deck' })}
                        title={intl.formatMessage({ id: 'wordSet.ankiExportHint', defaultMessage: 'Download as Anki Deck' })}
                        disabled={isExporting}
                    >
                        {isExporting ? <div className={styles.buttonSpinner} /> : <Download size={15} aria-hidden="true" />}
                        <span>{isExporting ? intl.formatMessage({ id: 'dictionary.exporting', defaultMessage: 'Exporting...' }) : intl.formatMessage({ id: 'wordSet.ankiExport', defaultMessage: 'Anki Export' })}</span>
                    </button>
                </div>
            </motion.div>

            {error && <div className={styles.errorMessage}>{translateKnown(intl, error)}</div>}

            {isLoading ? (
                <motion.div className={styles.loaderContainer} variants={itemVariants}>
                    <div className={styles.spinner} />
                    <p className={styles.loaderText}>{intl.formatMessage({ id: 'wordSet.loading', defaultMessage: 'Loading your dictionary...' })}</p>
                </motion.div>
            ) : dictionaryItems.length > 0 && activeCard ? (
                <motion.div className={styles.contentWrapper} variants={itemVariants}>
                    <div className={styles.flashcardSection}>
                        <ParallaxFlashcardTicket
                            card={activeCard}
                            resourceName={pageTitle}
                            currentIndex={currentIndex}
                            totalCount={displayTotal}
                            flipped={flipped}
                            animationState={animationState}
                            imageFailed={imageFailed}
                            onFlip={toggleCardFlip}
                            onYouGlishClick={redirectToYouglish}
                            onImageError={handleImageError}
                            onTouchStart={onTouchStart}
                            onTouchMove={onTouchMove}
                            onTouchEnd={onTouchEnd}
                        />

                        <div className={styles.controlsBar}>
                            <div className={styles.controlsLeft}>
                                <button
                                    className={`${styles.iconButton} ${isShuffle ? styles.active : ''} ${isFetchingAll ? styles.loading : ''}`}
                                    onClick={handleToggleShuffle}
                                    title={isFetchingAll ? intl.formatMessage({ id: 'wordSet.loadingMore', defaultMessage: 'Loading more...' }) : intl.formatMessage({ id: 'wordSet.shuffle', defaultMessage: 'Shuffle mode' })}
                                    aria-label={isShuffle ? intl.formatMessage({ id: 'wordSet.shuffleOff', defaultMessage: 'Shuffle mode active, click to disable' }) : intl.formatMessage({ id: 'wordSet.shuffleOn', defaultMessage: 'Enable shuffle mode' })}
                                    aria-pressed={isShuffle}
                                    disabled={isFetchingAll}
                                >
                                    <Shuffle size={18} className={isFetchingAll ? styles.rotating : ''} aria-hidden="true" />
                                </button>
                                {isFetchingAll && <span className={styles.loadingInfo}>{intl.formatMessage({ id: 'wordSet.shufflePreparing', defaultMessage: 'Preparing shuffle...' })}</span>}
                            </div>

                            <div className={styles.controlsCenter}>
                                <button
                                    onClick={showPreviousCard}
                                    className={styles.navButton}
                                    title={intl.formatMessage({ id: 'wordSet.previousCard', defaultMessage: 'Previous card (Left Arrow or swipe right)' })}
                                    aria-label={intl.formatMessage({ id: 'wordSet.previousCardLabel', defaultMessage: 'Previous card, currently on {current} of {total}' }, { current: currentIndex + 1, total: displayTotal })}
                                >
                                    <ArrowLeft size={20} aria-hidden="true" />
                                </button>
                                <span
                                    className={styles.counter}
                                    role="status"
                                    aria-live="polite"
                                    aria-label={intl.formatMessage({ id: 'wordSet.cardPosition', defaultMessage: 'Card {current} of {total}' }, { current: currentIndex + 1, total: displayTotal })}
                                >
                                    {currentIndex + 1} / {displayTotal}
                                </span>
                                <button
                                    onClick={showNextCard}
                                    className={styles.navButton}
                                    title={intl.formatMessage({ id: 'wordSet.nextCard', defaultMessage: 'Next card (Right Arrow or swipe left)' })}
                                    aria-label={intl.formatMessage({ id: 'wordSet.nextCardLabel', defaultMessage: 'Next card, currently on {current} of {total}' }, { current: currentIndex + 1, total: displayTotal })}
                                >
                                    <ArrowLeft size={20} style={{ transform: 'rotate(180deg)' }} aria-hidden="true" />
                                </button>
                            </div>

                            <div className={styles.controlsRight}>
                                <button
                                    className={`${styles.iconButton} ${playingItemId === activeCard.id ? styles.active : ''}`}
                                    onClick={() => playTTS(activeCard.highlightedText, activeCard.id)}
                                    title={intl.formatMessage({ id: 'wordSet.play', defaultMessage: 'Play pronunciation' })}
                                    aria-label={intl.formatMessage({ id: 'wordSet.playWord', defaultMessage: 'Play pronunciation of {word}' }, { word: activeCard.highlightedText })}
                                    aria-pressed={playingItemId === activeCard.id}
                                >
                                    <Play size={18} aria-hidden="true" />
                                    <span className="sr-only">{playingItemId === activeCard.id ? intl.formatMessage({ id: 'wordSet.playing', defaultMessage: 'Playing' }) : intl.formatMessage({ id: 'wordSet.playAudio', defaultMessage: 'Play audio' })}</span>
                                </button>
                            </div>
                        </div>
                    </div>

                    <DictionaryTermsList
                        dictionaryItems={dictionaryItems}
                        currentIndex={currentIndex}
                        displayTotal={displayTotal}
                        isLoadingMore={isLoadingMore}
                        loadMoreRef={loadMoreRef}
                        onSelectIndex={setCurrentIndex}
                        onPlayTTS={playTTS}
                        onDeleteItem={deleteItem}
                        onYouGlishClick={redirectToYouglish}
                    />
                </motion.div>
            ) : (
                <div className={styles.emptyState}>
                    <p>{intl.formatMessage({ id: 'wordSet.empty', defaultMessage: 'No items found in this dictionary.' })}</p>
                </div>
            )}
        </motion.div>
    );
};

export default DictionaryItemsPage;
