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
import { readWordSelection } from '../../../utils/wordSelection';
import { translateKnown } from '../../../locales/knownMessages';
import { bookLevelName } from '../utils/bookLevelName';
import styles from '../css/BookReader.module.css';

export interface BookContentHandle {
    goToChapter: (chapterIndex: number, options?: { animate?: boolean }) => void;
    goToCover: () => void;
}

interface BookContentProps {
    book: Book;
    initialChapterIndex: number;
    initialChapterPage?: number;
    startOnCover: boolean;
    fontSize: number;
    learningLanguage: string;
    fluentLanguage: string;
    isKeyboardNavDisabled?: boolean;
    onActiveChapterChange?: (chapterIndex: number, page: number) => void;
    onFinishBook?: () => void;
    onWordSaved?: (word: string) => void;
}

export const BookContent = React.forwardRef<BookContentHandle, BookContentProps>(
    (
        {
            book,
            initialChapterIndex,
            initialChapterPage = 1,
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
            const start = paginated.chapterStartPageIndices[initialChapterIndex] ?? 1;
            const saved = paginated.pages[start + initialChapterPage - 1];
            return saved?.kind === 'chapter-page' && saved.chapterIndex === initialChapterIndex
                ? saved.pageIndex : start;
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
                        translation: intl.formatMessage({ id: 'books.translationFailed', defaultMessage: 'Could not fetch translation' }),
                        definition: '',
                        transcription: '',
                    });
                } finally {
                    if (request === translationRequest.current) setIsLoadingTranslation(false);
                }
            },
            [book.title, fluentLanguage, intl, learningLanguage]
        );

        // Text drag/selection lookup
        const handleTextSelection = useCallback(
            (chapterContent: string) => {
                const selection = readWordSelection();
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

                // A spread can straddle two chapters. Prefer the chapter selected in the drawer.
                const visible = [firstItem, lastItem].filter(
                    (item): item is BookChapterPageItem => item?.kind === 'chapter-page'
                );
                const page = visible.find(item => item.chapterIndex === activeChapterRef.current)
                    ?? visible[0];
                onCoverOrBackRef.current = !page;
                if (!page) return;
                activeChapterRef.current = page.chapterIndex;
                onActiveChapterChange?.(page.chapterIndex, page.chapterPageNumber);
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
                                    ? translateKnown(intl, book.author)
                                    : intl.formatMessage({ id: 'books.sectionPosition', defaultMessage: 'Section {section} · {page}/{pages}' }, {
                                        section: item.chapterIndex + 1,
                                        page: item.chapterPageNumber,
                                        pages: item.chapterPageCount,
                                    })}
                            </span>
                            <span className={styles.pageRunningMeta}>
                                {book.isCustom ? intl.formatMessage({ id: 'books.custom', defaultMessage: 'Custom' }).toUpperCase() : book.level}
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
                intl,
            ]
        );

        const pageNodes = useMemo(() => {
            return paginated.pages.map((item) => {
                if (item.kind === 'cover') {
                    const levelLabel = bookLevelName(intl, book.level);
                    return (
                        <div key="cover" className={styles.bookCoverSheet}>
                            <div className={styles.coverTopRow}>
                                <span className={styles.coverEditionPill}>
                                    {book.isCustom
                                        ? intl.formatMessage({ id: 'books.personalEdition', defaultMessage: 'Personal edition' }).toUpperCase()
                                        : `${book.level} · ${levelLabel.toUpperCase()}`}
                                </span>
                                <span className={styles.coverBrandTag}>SubStreamEdu</span>
                            </div>

                            <div className={styles.coverCenterBlock}>
                                <span className={styles.coverAccentRule} aria-hidden="true" />
                                <p className={styles.coverBookTitle}>{book.title}</p>
                                <p className={styles.coverBookAuthor}>{translateKnown(intl, book.author)}</p>
                                <p className={styles.coverBookDescription}>{book.description}</p>
                            </div>

                            <div className={styles.coverBottomMeta}>
                                <div className={styles.coverTelemetryRow}>
                                    <span className={styles.coverTelemetryItem}>
                                        <FileText size={12} aria-hidden="true" />
                                        {intl.formatMessage({ id: 'books.chapterCount', defaultMessage: '{count, plural, one {# chapter} other {# chapters}}' }, { count: book.chapters.length })}
                                    </span>
                                    <span className={styles.coverTelemetryItem}>
                                        <Clock size={12} aria-hidden="true" />
                                        {intl.formatMessage({ id: 'books.minutes', defaultMessage: '{count} min' }, { count: book.estimatedMinutes })}
                                    </span>
                                    <span className={styles.coverTelemetryItem}>
                                        <BookOpen size={12} aria-hidden="true" />
                                        {intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: book.totalWords })}
                                    </span>
                                </div>
                                <span className={styles.coverTurnPrompt}>
                                    {intl.formatMessage({ id: 'books.openPrompt', defaultMessage: 'Click or drag corner to open' })}
                                </span>
                            </div>
                        </div>
                    );
                }

                if (item.kind === 'back-cover') {
                    return (
                        <div key="back-cover" className={styles.bookBackCoverSheet}>
                            <span className={styles.coverAccentRule} aria-hidden="true" />
                            <p className={styles.backCoverEyebrow}>{intl.formatMessage({ id: 'books.endOfEdition', defaultMessage: 'End of edition' }).toUpperCase()}</p>
                            <p className={styles.backCoverTitle}>{book.title}</p>
                            <p className={styles.backCoverAuthor}>{translateKnown(intl, book.author)}</p>
                            <p className={styles.backCoverSummary}>
                                {intl.formatMessage({ id: 'books.chapterCount', defaultMessage: '{count, plural, one {# chapter} other {# chapters}}' }, { count: book.chapters.length })} ·{' '}
                                {intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: book.totalWords })} ·{' '}
                                {intl.formatMessage({ id: 'books.backCoverHint', defaultMessage: 'Click any word inside to save vocabulary to your FSRS deck.' })}
                            </p>
                            <div className={styles.backCoverActions}>
                                {onFinishBook && (
                                    <button
                                        type="button"
                                        className={styles.backCoverPrimaryBtn}
                                        onClick={onFinishBook}
                                    >
                                        <Check size={14} aria-hidden="true" />
                                        <span>{intl.formatMessage({ id: 'books.completeAndReturn', defaultMessage: 'Complete & Return to Library' })}</span>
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
                                    <span>{intl.formatMessage({ id: 'books.backToCover', defaultMessage: 'Back to Cover' })}</span>
                                </button>
                            </div>
                        </div>
                    );
                }

                return renderChapterPage(item);
            });
        }, [book, intl, onFinishBook, paginated.pages, renderChapterPage]);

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
                        ariaLabel={intl.formatMessage({ id: 'books.interactiveBook', defaultMessage: '{title} interactive book' }, { title: book.title })}
                        previousLabel={intl.formatMessage({ id: 'common.previousPage', defaultMessage: 'Previous page' })}
                        nextLabel={intl.formatMessage({ id: 'common.nextPage', defaultMessage: 'Next page' })}
                        formatPosition={(pages, total) => intl.formatMessage({ id: 'books.pagePosition', defaultMessage: '{pages} of {total}' }, { pages, total })}
                    />
                    <p className={styles.flipInteractionHint}>
                        {intl.formatMessage({ id: 'books.flipHint', defaultMessage: 'Drag any corner or use arrow keys to flip pages · Click any word to translate and save to FSRS' })}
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
                        showSubmitButton={Boolean(translationData?.translation && translationData.translation !== intl.formatMessage({ id: 'books.translationFailed', defaultMessage: 'Could not fetch translation' }))}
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
