import React, {
    useState,
    useEffect,
    useCallback,
    useMemo,
    useRef,
    useImperativeHandle,
} from 'react';
import { createPortal } from 'react-dom';
import { useIntl } from 'react-intl';
import { useQueryClient } from '@tanstack/react-query';
import { BookOpen, Check, Clock, FileText, RotateCcw } from 'lucide-react';
import { SubtitleService, TranslationProdResponse } from '../../../services/SubtitleService';
import { useSaveWord, SaveWordData, useUserDictionaryItemsLight } from '../../../hooks/useDictionary';
import { TranslationPopover } from '../../shared/TranslationPopover';
import { getSrsTier, SrsTier } from '../../../utils/srsStatusUtils';
import { SelectionPosition, TranslationData, INITIAL_TRANSLATION_DATA } from '../../VideoPage/types';
import { PageFlip, PageFlipHandle } from '../../ui/PageFlip';
import { Book } from '../types/book.types';
import { BookChapterPageItem, paginateBook } from '../utils/paginateBook';
import styles from '../css/BookReader.module.css';

export interface BookContentHandle {
    goToChapter: (chapterIndex: number, options?: { animate?: boolean }) => void;
    goToCover: () => void;
}

interface BookContentProps {
    book: Book;
    initialChapterIndex: number;
    startOnCover: boolean;
    fontSize: number;
    learningLanguage: string;
    fluentLanguage: string;
    isKeyboardNavDisabled?: boolean;
    onActiveChapterChange?: (chapterIndex: number) => void;
    onFinishBook?: () => void;
    onWordSaved?: (word: string) => void;
}

const LEVEL_LABELS: Record<string, string> = {
    A1: 'Elementary',
    A2: 'Pre-Intermediate',
    B1: 'Intermediate',
    B2: 'Upper-Intermediate',
    C1: 'Advanced',
};

export const BookContent = React.forwardRef<BookContentHandle, BookContentProps>(
    (
        {
            book,
            initialChapterIndex,
            startOnCover,
            fontSize,
            learningLanguage,
            fluentLanguage,
            isKeyboardNavDisabled = false,
            onActiveChapterChange,
            onFinishBook,
            onWordSaved,
        },
        ref
    ) => {
        const intl = useIntl();
        const queryClient = useQueryClient();
        const { data: userDictionaryItems } = useUserDictionaryItemsLight();

        const pageFlipRef = useRef<PageFlipHandle>(null);
        const activeChapterRef = useRef<number>(initialChapterIndex);
        const onCoverOrBackRef = useRef<boolean>(startOnCover);
        const prevFontSizeRef = useRef<number>(fontSize);

        const [selectedText, setSelectedText] = useState<string | null>(null);
        const [selectedSentence, setSelectedSentence] = useState<string | null>(null);
        const [selectionPosition, setSelectionPosition] = useState<SelectionPosition | null>(null);
        const [isPopoverOpen, setIsPopoverOpen] = useState(false);
        const [isLoadingTranslation, setIsLoadingTranslation] = useState(false);
        const [translationData, setTranslationData] = useState<TranslationData | null>(null);
        const [notification, setNotification] = useState<string | null>(null);

        // Map of word -> translation for optimistic instant feedback on save
        const [optimisticSavedWords, setOptimisticSavedWords] = useState<Map<string, string>>(
            new Map()
        );

        // Floating hover tooltip for underlined words
        const [tooltipState, setTooltipState] = useState<{
            text: string;
            x: number;
            y: number;
        } | null>(null);

        const paginated = useMemo(() => paginateBook(book, fontSize), [book, fontSize]);

        const initialPage = useMemo(() => {
            if (startOnCover) return 0;
            return paginated.chapterStartPageIndices[initialChapterIndex] ?? 1;
            // Only computed on initial mount of this book
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [book.id]);

        // Keep user anchored on their current chapter when font size changes pagination
        useEffect(() => {
            if (prevFontSizeRef.current === fontSize) return;
            prevFontSizeRef.current = fontSize;
            if (!onCoverOrBackRef.current) {
                const targetPage = paginated.chapterStartPageIndices[activeChapterRef.current] ?? 1;
                pageFlipRef.current?.goToPage(targetPage, { animate: false });
            }
        }, [fontSize, paginated.chapterStartPageIndices]);

        useImperativeHandle(
            ref,
            () => ({
                goToChapter: (chapterIndex: number, options?: { animate?: boolean }) => {
                    const targetPage = paginated.chapterStartPageIndices[chapterIndex];
                    if (targetPage === undefined) return;
                    activeChapterRef.current = chapterIndex;
                    onCoverOrBackRef.current = false;
                    setIsPopoverOpen(false);
                    setTooltipState(null);
                    pageFlipRef.current?.goToPage(targetPage, options);
                },
                goToCover: () => {
                    onCoverOrBackRef.current = true;
                    setIsPopoverOpen(false);
                    setTooltipState(null);
                    pageFlipRef.current?.goToPage(0, { animate: false });
                },
            }),
            [paginated.chapterStartPageIndices]
        );

        // Keyboard arrow navigation across book spreads
        useEffect(() => {
            if (isKeyboardNavDisabled || isPopoverOpen) return undefined;
            const handleKeyDown = (e: KeyboardEvent) => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                const activeEl = document.activeElement;
                if (
                    activeEl &&
                    (activeEl.tagName === 'INPUT' ||
                        activeEl.tagName === 'TEXTAREA' ||
                        activeEl.tagName === 'BUTTON' ||
                        activeEl.tagName === 'SELECT')
                ) {
                    return;
                }
                e.preventDefault();
                pageFlipRef.current?.go(e.key === 'ArrowRight' ? 1 : -1);
            };
            window.addEventListener('keydown', handleKeyDown);
            return () => window.removeEventListener('keydown', handleKeyDown);
        }, [isKeyboardNavDisabled, isPopoverOpen]);

        // Build lookup dictionary map: normalized word -> { text, tier }
        const dictionaryMap = useMemo(() => {
            const map = new Map<string, { text: string; tier: SrsTier }>();
            if (Array.isArray(userDictionaryItems)) {
                userDictionaryItems.forEach(
                    (item: {
                        highlightedText?: string;
                        translatedText?: string;
                        definition?: string;
                        status?: string;
                        repetitionLevel?: number;
                    }) => {
                        if (item.highlightedText) {
                            const key = item.highlightedText.toLowerCase().trim();
                            const trans =
                                item.translatedText?.trim() || item.definition?.trim() || '';
                            const tier = getSrsTier(item.status, item.repetitionLevel);
                            if (!map.has(key)) {
                                map.set(key, { text: trans || item.highlightedText, tier });
                            }
                        }
                    }
                );
            }
            optimisticSavedWords.forEach((val, key) => {
                map.set(key, { text: val, tier: 'new' });
            });
            return map;
        }, [userDictionaryItems, optimisticSavedWords]);

        const showNotification = (msg: string) => {
            setNotification(msg);
            setTimeout(() => setNotification(null), 3000);
        };

        const findSentenceForText = (text: string, selected: string): string => {
            if (!text || !selected) return '';
            const lines = text.split('\n');
            for (const line of lines) {
                if (line.includes(selected)) {
                    return line.trim();
                }
            }
            const index = text.indexOf(selected);
            if (index >= 0) {
                const start = Math.max(0, index - 60);
                const end = Math.min(text.length, index + selected.length + 60);
                return text.substring(start, end).trim();
            }
            return selected;
        };

        const getPopoverPositionFromRect = useCallback(
            (
                rect: DOMRect | { left: number; top: number; width: number; bottom: number } | null
            ): SelectionPosition | null => {
                if (!rect || rect.width === 0) return null;

                let x = rect.left + rect.width / 2;
                const popoverWidth = 320;
                const margin = 10;
                const screenMiddle = window.innerHeight / 2;

                if (x < popoverWidth / 2) {
                    x = popoverWidth / 2;
                } else if (x > window.innerWidth - popoverWidth / 2) {
                    x = window.innerWidth - popoverWidth / 2;
                }

                let y: number;
                let showBelow = false;

                if (rect.top >= screenMiddle) {
                    y = rect.top - margin;
                    if (y < 0) y = margin;
                    showBelow = false;
                } else {
                    y = rect.bottom + margin;
                    showBelow = true;
                }

                return {
                    x: x + window.pageXOffset,
                    y: y + window.pageYOffset,
                    showBelow,
                };
            },
            []
        );

        const translationRequest = useRef(0);
        const fetchTranslation = useCallback(
            async (text: string, sentence: string) => {
                const request = ++translationRequest.current;
                setTranslationData(null);
                setIsLoadingTranslation(true);
                try {
                    const res: TranslationProdResponse = await SubtitleService.getTranslationProd({
                        resourceName: book.title,
                        highlightedText: text,
                        context: sentence,
                        learningLanguage: learningLanguage || 'en',
                        fluentLanguage: fluentLanguage || 'en',
                    });

                    if (request === translationRequest.current && res) {
                        setTranslationData({
                            ...INITIAL_TRANSLATION_DATA,
                            translation: res.translation,
                            definition: res.definition,
                            transcription: res.transcription,
                            imageUrl: res.imageUrl,
                            examples: res.examples || [],
                            synonyms: res.synonyms || [],
                            recommendedSelections: res.recommended_selections || [],
                            otherMeanings: res.other_meanings || [],
                            collocations: res.context_analysis?.collocations || [],
                        });
                    }
                } catch {
                    if (request !== translationRequest.current) return;
                    setTranslationData({
                        ...INITIAL_TRANSLATION_DATA,
                        translation: 'Could not fetch translation',
                        definition: '',
                        transcription: '',
                    });
                } finally {
                    if (request === translationRequest.current) setIsLoadingTranslation(false);
                }
            },
            [book.title, fluentLanguage, learningLanguage]
        );

        // Text drag/selection lookup
        const handleTextSelection = useCallback(
            (chapterContent: string) => {
                const selection = window.getSelection();
                if (!selection || selection.isCollapsed) return;

                const rawSelected = selection.toString().trim();
                if (rawSelected.length < 2) return;

                const range = selection.getRangeAt(0);
                const position = getPopoverPositionFromRect(range.getBoundingClientRect());
                if (!position) return;

                const sentence = findSentenceForText(chapterContent, rawSelected);
                setSelectedText(rawSelected);
                setSelectedSentence(sentence);
                setSelectionPosition(position);
                setIsPopoverOpen(true);

                fetchTranslation(rawSelected, sentence);
            },
            [fetchTranslation, getPopoverPositionFromRect]
        );

        // Single-click lookup for individual words
        const handleWordClick = useCallback(
            (
                e: React.MouseEvent,
                rawToken: string,
                paragraphText: string,
                chapterContent: string
            ) => {
                const selection = window.getSelection();
                if (selection && !selection.isCollapsed) return;

                const cleanWord = rawToken
                    .replace(/^[.,!?;:—“”"()]+|[.,!?;:—“”"()]+$/g, '')
                    .trim();
                if (cleanWord.length < 2) return;

                const target = e.currentTarget as HTMLElement;
                const position = getPopoverPositionFromRect(target.getBoundingClientRect());
                if (!position) return;

                const sentence = findSentenceForText(paragraphText || chapterContent, cleanWord);
                setSelectedText(cleanWord);
                setSelectedSentence(sentence);
                setSelectionPosition(position);
                setIsPopoverOpen(true);

                fetchTranslation(cleanWord, sentence);
            },
            [fetchTranslation, getPopoverPositionFromRect]
        );

        // Tooltip mouse handlers for underlined dictionary items
        const handleWordMouseEnter = useCallback(
            (e: React.MouseEvent, word: string) => {
                const clean = word.toLowerCase().trim();
                const entry = dictionaryMap.get(clean);

                if (entry) {
                    const target = e.currentTarget as HTMLElement;
                    const rect = target.getBoundingClientRect();
                    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
                    const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;

                    setTooltipState({
                        text: entry.text,
                        x: rect.left + scrollLeft + rect.width / 2,
                        y: rect.top + scrollTop - 34,
                    });
                }
            },
            [dictionaryMap]
        );

        const handleWordMouseLeave = useCallback(() => {
            setTooltipState(null);
        }, []);

        const saveWordMutation = useSaveWord({
            onSuccess: () => {
                if (selectedText) {
                    const norm = selectedText.toLowerCase().trim();
                    const trans = translationData?.translation || '';
                    setOptimisticSavedWords((prev) => new Map(prev).set(norm, trans));
                    onWordSaved?.(selectedText);
                }
                queryClient.invalidateQueries({ queryKey: ['dictionaryItems', 'user'] });
                showNotification(
                    intl.formatMessage({
                        id: 'books.wordSaved',
                        defaultMessage: 'Word saved to your dictionary',
                    })
                );
                setIsPopoverOpen(false);
            },
            onError: () => {
                showNotification(
                    intl.formatMessage({
                        id: 'books.saveFailed',
                        defaultMessage: 'Failed to save word. Please try again.',
                    })
                );
            },
        });

        const handleSaveToDict = () => {
            if (!selectedText || !selectedSentence) return;

            const data: SaveWordData = {
                resourceName: book.title,
                highlightedText: selectedText,
                context: selectedSentence,
                translation: translationData?.translation || '',
                note: '',
                transcription: translationData?.transcription || '',
                definition: translationData?.definition || '',
                imageUrl: translationData?.imageUrl || '',
            };

            saveWordMutation.mutate(data);
        };

        // Close popover when clicking outside
        useEffect(() => {
            const handleClickOutside = (e: MouseEvent) => {
                const popoverEl = document.getElementById('popover-id');
                if (popoverEl && !popoverEl.contains(e.target as Node)) {
                    if (isPopoverOpen) {
                        setIsPopoverOpen(false);
                    }
                }
            };

            document.addEventListener('mousedown', handleClickOutside);
            return () => document.removeEventListener('mousedown', handleClickOutside);
        }, [isPopoverOpen]);

        const handlePageRangeChange = useCallback(
            (firstPageIndex: number, lastPageIndex: number) => {
                setIsPopoverOpen(false);
                setTooltipState(null);

                const firstItem = paginated.pages[firstPageIndex];
                const lastItem = paginated.pages[lastPageIndex];

                const firstChapter =
                    firstItem?.kind === 'chapter-page' ? firstItem.chapterIndex : undefined;
                const lastChapter =
                    lastItem?.kind === 'chapter-page' ? lastItem.chapterIndex : undefined;

                if (firstChapter === undefined && lastChapter === undefined) {
                    onCoverOrBackRef.current = true;
                    return;
                }

                onCoverOrBackRef.current = false;

                // Keep active chapter when it is already visible on either side of the spread
                if (
                    activeChapterRef.current === firstChapter ||
                    activeChapterRef.current === lastChapter
                ) {
                    return;
                }

                const nextChapter = firstChapter !== undefined ? firstChapter : lastChapter;
                if (nextChapter !== undefined && nextChapter !== activeChapterRef.current) {
                    activeChapterRef.current = nextChapter;
                    onActiveChapterChange?.(nextChapter);
                }
            },
            [onActiveChapterChange, paginated.pages]
        );

        const renderChapterPage = useCallback(
            (item: BookChapterPageItem) => {
                const isLeftPage = item.pageIndex % 2 === 1;
                return (
                    <article
                        key={`chapter-${item.chapter.id}-p-${item.chapterPageNumber}`}
                        className={styles.bookPageSheet}
                    >
                        <header className={styles.pageRunningHeader} aria-hidden="true">
                            <span className={styles.pageRunningTitle}>
                                {isLeftPage
                                    ? book.author
                                    : `Section ${item.chapterIndex + 1} · ${item.chapterPageNumber}/${item.chapterPageCount}`}
                            </span>
                            <span className={styles.pageRunningMeta}>
                                {book.isCustom ? 'CUSTOM' : book.level}
                            </span>
                        </header>

                        <div className={styles.pageBodyScroll}>
                            {item.isChapterStart && (
                                <h2 className={styles.pageChapterTitle}>{item.chapter.title}</h2>
                            )}

                            <div
                                className={styles.pageTextContent}
                                style={{ fontSize: `${fontSize}px` }}
                                data-no-flip="true"
                                onMouseUp={() => handleTextSelection(item.chapter.content)}
                                onTouchEnd={() => handleTextSelection(item.chapter.content)}
                            >
                                {item.paragraphs.map((para, pIdx) => {
                                    const tokens = para.split(/(\s+|[.,!?;:—“”"()]+)/);

                                    return (
                                        <p key={pIdx} className={styles.pageParagraph}>
                                            {tokens.map((token, tIdx) => {
                                                const clean = token.toLowerCase().trim();
                                                const entry =
                                                    clean.length >= 2
                                                        ? dictionaryMap.get(clean)
                                                        : undefined;
                                                const isWord =
                                                    clean.length >= 2 && /\p{L}/u.test(clean);

                                                if (entry) {
                                                    const tierClass =
                                                        entry.tier === 'mastered'
                                                            ? styles.highlightedMastered
                                                            : entry.tier === 'learning'
                                                              ? styles.highlightedLearning
                                                              : styles.highlightedNew;
                                                    return (
                                                        <span
                                                            key={tIdx}
                                                            className={`${styles.highlightedText} ${tierClass}`}
                                                            data-srs-tier={entry.tier}
                                                            data-translation={entry.text}
                                                            onClick={(e) =>
                                                                handleWordClick(
                                                                    e,
                                                                    token,
                                                                    para,
                                                                    item.chapter.content
                                                                )
                                                            }
                                                            onMouseEnter={(e) =>
                                                                handleWordMouseEnter(e, clean)
                                                            }
                                                            onMouseLeave={handleWordMouseLeave}
                                                        >
                                                            {token}
                                                        </span>
                                                    );
                                                }

                                                if (isWord) {
                                                    return (
                                                        <span
                                                            key={tIdx}
                                                            className={styles.wordToken}
                                                            onClick={(e) =>
                                                                handleWordClick(
                                                                    e,
                                                                    token,
                                                                    para,
                                                                    item.chapter.content
                                                                )
                                                            }
                                                        >
                                                            {token}
                                                        </span>
                                                    );
                                                }

                                                return <span key={tIdx}>{token}</span>;
                                            })}
                                        </p>
                                    );
                                })}
                            </div>
                        </div>

                        <footer className={styles.pageFolioFooter}>
                            <span className={styles.pageFolioNumber}>{item.displayPageNumber}</span>
                        </footer>
                    </article>
                );
            },
            [
                book.author,
                book.isCustom,
                book.level,
                dictionaryMap,
                fontSize,
                handleTextSelection,
                handleWordClick,
                handleWordMouseEnter,
                handleWordMouseLeave,
            ]
        );

        const pageNodes = useMemo(() => {
            return paginated.pages.map((item) => {
                if (item.kind === 'cover') {
                    const levelLabel = LEVEL_LABELS[book.level] || book.level;
                    return (
                        <div key="cover" className={styles.bookCoverSheet}>
                            <div className={styles.coverTopRow}>
                                <span className={styles.coverEditionPill}>
                                    {book.isCustom
                                        ? 'PERSONAL EDITION'
                                        : `${book.level} · ${levelLabel.toUpperCase()}`}
                                </span>
                                <span className={styles.coverBrandTag}>SubStreamEdu</span>
                            </div>

                            <div className={styles.coverCenterBlock}>
                                <span className={styles.coverAccentRule} aria-hidden="true" />
                                <p className={styles.coverBookTitle}>{book.title}</p>
                                <p className={styles.coverBookAuthor}>{book.author}</p>
                                <p className={styles.coverBookDescription}>{book.description}</p>
                            </div>

                            <div className={styles.coverBottomMeta}>
                                <div className={styles.coverTelemetryRow}>
                                    <span className={styles.coverTelemetryItem}>
                                        <FileText size={12} aria-hidden="true" />
                                        {book.chapters.length} chapters
                                    </span>
                                    <span className={styles.coverTelemetryItem}>
                                        <Clock size={12} aria-hidden="true" />
                                        {book.estimatedMinutes} min
                                    </span>
                                    <span className={styles.coverTelemetryItem}>
                                        <BookOpen size={12} aria-hidden="true" />
                                        {book.totalWords.toLocaleString()} words
                                    </span>
                                </div>
                                <span className={styles.coverTurnPrompt}>
                                    Click or drag corner to open
                                </span>
                            </div>
                        </div>
                    );
                }

                if (item.kind === 'back-cover') {
                    return (
                        <div key="back-cover" className={styles.bookBackCoverSheet}>
                            <span className={styles.coverAccentRule} aria-hidden="true" />
                            <p className={styles.backCoverEyebrow}>END OF EDITION</p>
                            <p className={styles.backCoverTitle}>{book.title}</p>
                            <p className={styles.backCoverAuthor}>{book.author}</p>
                            <p className={styles.backCoverSummary}>
                                {book.chapters.length} chapters ·{' '}
                                {book.totalWords.toLocaleString()} words · Click any word inside
                                to save vocabulary to your FSRS deck.
                            </p>
                            <div className={styles.backCoverActions}>
                                {onFinishBook && (
                                    <button
                                        type="button"
                                        className={styles.backCoverPrimaryBtn}
                                        onClick={onFinishBook}
                                    >
                                        <Check size={14} aria-hidden="true" />
                                        <span>Complete &amp; Return to Library</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className={styles.backCoverSecondaryBtn}
                                    onClick={() =>
                                        pageFlipRef.current?.goToPage(0, { animate: false })
                                    }
                                >
                                    <RotateCcw size={13} aria-hidden="true" />
                                    <span>Back to Cover</span>
                                </button>
                            </div>
                        </div>
                    );
                }

                return renderChapterPage(item);
            });
        }, [book, onFinishBook, paginated.pages, renderChapterPage]);

        return (
            <main className={styles.flipStageWrapper}>
                {/* Tooltip Portal for Underlined Words */}
                {tooltipState &&
                    createPortal(
                        <div
                            className={styles.wordTooltip}
                            style={{
                                left: tooltipState.x,
                                top: tooltipState.y,
                            }}
                            role="tooltip"
                        >
                            {tooltipState.text}
                        </div>,
                        document.body
                    )}

                <div className={styles.readingDeskMat}>
                    <PageFlip
                        ref={pageFlipRef}
                        pages={pageNodes}
                        initialPage={initialPage}
                        onPageRangeChange={handlePageRangeChange}
                        ariaLabel={`${book.title} interactive book`}
                    />
                    <p className={styles.flipInteractionHint}>
                        Drag any corner or use arrow keys to flip pages · Click any word to
                        translate and save to FSRS
                    </p>
                </div>

                {/* Translation Popover on Text Selection */}
                {isPopoverOpen && selectionPosition && (
                    <TranslationPopover
                        selectionPosition={selectionPosition}
                        isPopoverOpen={isPopoverOpen}
                        isLoading={isLoadingTranslation}
                        selectedText={selectedText}
                        selectedSentence={selectedSentence}
                        onChunkClick={term => {
                            if (!selectedSentence) return;
                            setSelectedText(term);
                            void fetchTranslation(term, selectedSentence);
                        }}
                        translationData={translationData || undefined}
                        onSaveToDict={handleSaveToDict}
                        onClose={() => setIsPopoverOpen(false)}
                        isSaving={saveWordMutation.isPending}
                        showSubmitButton={Boolean(translationData?.translation && translationData.translation !== 'Could not fetch translation')}
                    />
                )}

                {/* Toast Notification */}
                {notification && (
                    <div className={styles.notificationToast}>
                        <span>{notification}</span>
                    </div>
                )}
            </main>
        );
    }
);

BookContent.displayName = 'BookContent';

export default BookContent;
