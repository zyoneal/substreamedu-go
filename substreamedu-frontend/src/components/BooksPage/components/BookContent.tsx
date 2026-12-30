import React, {
    useState,
    useEffect,
    useCallback,
    useMemo,
    useRef,
    useImperativeHandle,
} from 'react';
import { useIntl } from 'react-intl';
import { Check, RotateCcw } from 'lucide-react';
import { SubtitleService, TranslationProdResponse } from '../../../services/SubtitleService';
import { useSaveWord, SaveWordData, useUserDictionaryItemsLight } from '../../../hooks/useDictionary';
import { TranslationPopover } from '../../shared/TranslationPopover';
import { popoverPosition } from '../../shared/popoverPosition';
import { failureText, selectedMeaning, translationChoices } from '../../shared/translationPopover.logic';
import { WordTooltip } from '../../shared/WordTooltip';
import { getSrsTier, SrsTier } from '../../../utils/srsStatusUtils';
import { SelectionPosition, TranslationData, INITIAL_TRANSLATION_DATA } from '../../VideoPage/types';
import { PageFlip, PageFlipHandle } from '../../ui/PageFlip';
import { BookBody } from '../reader/BookBody';
import { anchorPage, bookSize, pageRoom } from '../reader/reader.logic';
import { BookCover, shadeClass } from '../shelf/BookCover';
import { shadeOf } from '../shelf/shelf.logic';
import { Book } from '../types/book.types';
import { BookChapterPageItem, paginateBook } from '../utils/paginateBook';
import { getCanonicalLemmas } from '../../../utils/englishMorphology';
import { useEnglishLexicon } from '../../../utils/englishLexicon';
import { readWordSelection, selectionOffset, sentenceOf, studyWord } from '../../../utils/wordSelection';
import { translateKnown } from '../../../locales/knownMessages';
import room from '../../shared/RoomPage.module.css';
import styles from '../css/BookReader.module.css';

export interface BookContentHandle {
    goToChapter: (chapterIndex: number, options?: { animate?: boolean }) => void;
}

interface BookContentProps {
    book: Book;
    initialChapterIndex: number;
    initialChapterPage?: number;
    /** How many pages the chapter had when its page was saved. */
    initialChapterPages?: number;
    startOnCover: boolean;
    fontSize: number;
    learningLanguage: string;
    fluentLanguage: string;
    isKeyboardNavDisabled?: boolean;
    onActiveChapterChange?: (chapterIndex: number, page: number, pages: number) => void;
    onFinishBook?: () => void;
    onWordSaved?: (word: string) => void;
    activeChapter: number;
    /** Stand beside the buttons that turn the pages. */
    navStart?: React.ReactNode;
    navEnd?: React.ReactNode;
}

// PageFlip mounts only the current spread and the sheets involved in a turn.
const ChapterPage = ({ item, render }: { item: BookChapterPageItem; render: (item: BookChapterPageItem) => React.ReactElement }) => render(item);

export const BookContent = React.forwardRef<BookContentHandle, BookContentProps>(
    (
        {
            book,
            initialChapterIndex,
            initialChapterPage = 1,
            initialChapterPages,
            startOnCover,
            fontSize,
            learningLanguage,
            fluentLanguage,
            isKeyboardNavDisabled = false,
            onActiveChapterChange,
            onFinishBook,
            onWordSaved,
            activeChapter,
            navStart,
            navEnd,
        },
        ref
    ) => {
        const intl = useIntl();
        const { data: userDictionaryItems } = useUserDictionaryItemsLight();

        const pageFlipRef = useRef<PageFlipHandle>(null);
        const activeChapterRef = useRef<number>(initialChapterIndex);
        const onCoverOrBackRef = useRef<boolean>(startOnCover);
        /** The page that is read, kept when the window or the letters change. */
        const pageRef = useRef({ page: initialChapterPage, pages: initialChapterPages });

        const [selectedText, setSelectedText] = useState<string | null>(null);
        const [selectedSentence, setSelectedSentence] = useState<string | null>(null);
        const [selectionPosition, setSelectionPosition] = useState<SelectionPosition | null>(null);
        const [isPopoverOpen, setIsPopoverOpen] = useState(false);
        const [isLoadingTranslation, setIsLoadingTranslation] = useState(false);
        const [translationData, setTranslationData] = useState<TranslationData | null>(null);
        const [notification, setNotification] = useState<string | null>(null);

        // Floating hover tooltip for underlined words
        const [tooltipState, setTooltipState] = useState<{
            text: string;
            x: number;
            y: number;
        } | null>(null);

        const [size, setSize] = useState(() => bookSize(window.innerWidth, window.innerHeight));
        useEffect(() => {
            const measure = () => setSize(before => {
                const next = bookSize(window.innerWidth, window.innerHeight);
                return next.width === before.width && next.height === before.height ? before : next;
            });
            window.addEventListener('resize', measure);
            return () => window.removeEventListener('resize', measure);
        }, []);

        const paginated = useMemo(() => paginateBook(book, fontSize, pageRoom(size, fontSize)), [book, fontSize, size]);

        const initialPage = useMemo(() => (
            startOnCover ? 0 : anchorPage(paginated, initialChapterIndex, initialChapterPage, initialChapterPages)
            // Only computed on initial mount of this book
            // eslint-disable-next-line react-hooks/exhaustive-deps
        ), [book.id]);

        const shownPages = useRef(paginated);
        useEffect(() => {
            if (shownPages.current === paginated) return;
            shownPages.current = paginated;
            if (!onCoverOrBackRef.current) {
                const { page, pages } = pageRef.current;
                pageFlipRef.current?.goToPage(anchorPage(paginated, activeChapterRef.current, page, pages), { animate: false });
            }
        }, [paginated]);

        const goToChapter = useCallback((chapterIndex: number, options?: { animate?: boolean }) => {
            const targetPage = paginated.chapterStartPageIndices[chapterIndex];
            if (targetPage === undefined) return;
            activeChapterRef.current = chapterIndex;
            pageRef.current = { page: 1, pages: undefined };
            onCoverOrBackRef.current = false;
            setIsPopoverOpen(false);
            setTooltipState(null);
            pageFlipRef.current?.goToPage(targetPage, options);
        }, [paginated.chapterStartPageIndices]);

        useImperativeHandle(ref, () => ({ goToChapter }), [goToChapter]);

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
            return map;
        }, [userDictionaryItems]);

        const ready = useEnglishLexicon();
        const dictionaryEntry = useCallback((token: string) => {
            const exact = dictionaryMap.get(token);
            if (exact || !ready || learningLanguage !== 'en') return exact;
            for (const lemma of getCanonicalLemmas(token)) {
                const entry = dictionaryMap.get(lemma);
                if (entry) return entry;
            }
            return undefined;
        }, [dictionaryMap, learningLanguage, ready]);

        const showNotification = (msg: string) => {
            setNotification(msg);
            setTimeout(() => setNotification(null), 3000);
        };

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
                        setSelectedText(studyWord(text, res, learningLanguage || 'en'));
                        setTranslationData({
                            ...INITIAL_TRANSLATION_DATA,
                            translation: res.translation,
                            definition: res.definition,
                            transcription: res.transcription,
                            imageUrl: res.imageUrl,
                            examples: res.examples || [],
                            synonyms: res.synonyms || [],
                            recommendedSelections: res.recommended_selections || [],
                            translationOptions: translationChoices(res),
                            collocations: res.context_analysis?.collocations || [],
                        });
                    }
                } catch (error) {
                    if (request !== translationRequest.current) return;
                    setTranslationData({
                        ...INITIAL_TRANSLATION_DATA,
                        translation: failureText(error),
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
                const selection = readWordSelection();
                if (!selection || selection.isCollapsed) return;

                const rawSelected = selection.toString().trim();
                if (rawSelected.length < 2) return;

                const range = selection.getRangeAt(0);
                const position = popoverPosition(range.getBoundingClientRect());
                if (!position) return;

                const paragraph = range.startContainer.parentElement?.closest('p') ?? null;
                const sentence = sentenceOf(paragraph?.textContent ?? '', rawSelected, selectionOffset(paragraph, range))
                    ?? sentenceOf(chapterContent, rawSelected) ?? rawSelected;
                setSelectedText(rawSelected);
                setSelectedSentence(sentence);
                setSelectionPosition(position);
                setIsPopoverOpen(true);

                fetchTranslation(rawSelected, sentence);
            },
            [fetchTranslation]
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
                const position = popoverPosition(target.getBoundingClientRect());
                if (!position) return;

                const start = document.createRange();
                start.selectNodeContents(target);
                const sentence = sentenceOf(paragraphText || chapterContent, cleanWord, selectionOffset(target.closest('p'), start)) ?? cleanWord;
                setSelectedText(cleanWord);
                setSelectedSentence(sentence);
                setSelectionPosition(position);
                setIsPopoverOpen(true);

                fetchTranslation(cleanWord, sentence);
            },
            [fetchTranslation]
        );

        // Tooltip mouse handlers for underlined dictionary items
        const handleWordMouseEnter = useCallback(
            (e: React.MouseEvent, word: string) => {
                const clean = word.toLowerCase().trim();
                const entry = dictionaryEntry(clean);

                if (entry) {
                    const target = e.currentTarget as HTMLElement;
                    const rect = target.getBoundingClientRect();

                    setTooltipState({
                        text: entry.text,
                        x: rect.left + rect.width / 2,
                        y: rect.top,
                    });
                }
            },
            [dictionaryEntry]
        );

        const handleWordMouseLeave = useCallback(() => {
            setTooltipState(null);
        }, []);

        const saveWordMutation = useSaveWord({
            onSuccess: (_saved, word) => {
                onWordSaved?.(word.highlightedText);
                if (word.highlightedText !== selectedText || word.context !== selectedSentence) return;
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
                imageUrl: (translationData?.showImage && translationData.imageUrl) || '',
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
                pageRef.current = { page: page.chapterPageNumber, pages: page.chapterPageCount };
                onActiveChapterChange?.(page.chapterIndex, page.chapterPageNumber, page.chapterPageCount);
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
                                {!book.isCustom && book.level}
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
                                                        ? dictionaryEntry(clean)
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
                dictionaryEntry,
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
                    return (
                        <div key="cover" className={styles.frontCover} aria-label={intl.formatMessage({ id: 'books.openPrompt', defaultMessage: 'Click or drag corner to open' })} role="img">
                            <BookCover book={book} className={styles.coverSheet} />
                        </div>
                    );
                }

                if (item.kind === 'back-cover') {
                    return (
                        <div key="back-cover" className={`${shadeClass} ${styles.backCover}`} data-shade={shadeOf(book)}>
                            <p className={styles.backCoverTitle}>{intl.formatMessage({ id: 'books.endOfEdition', defaultMessage: 'End of edition' })}</p>
                            <p className={styles.backCoverSummary}>
                                {[
                                    book.title,
                                    intl.formatMessage({ id: 'books.chapterCount', defaultMessage: '{count, plural, one {# chapter} other {# chapters}}' }, { count: book.chapters.length }),
                                    intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: book.totalWords }),
                                ].join(' · ')}
                            </p>
                            <div className={styles.backCoverActions}>
                                {onFinishBook && (
                                    <button
                                        type="button"
                                        className={styles.backCoverPrimaryBtn}
                                        onClick={onFinishBook}
                                    >
                                        <Check size={20} aria-hidden="true" />
                                        <span>{intl.formatMessage({ id: 'books.completeAndReturn', defaultMessage: 'Complete & Return to Library' })}</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className={room.textButton}
                                    onClick={() =>
                                        pageFlipRef.current?.goToPage(0, { animate: false })
                                    }
                                >
                                    <RotateCcw size={18} aria-hidden="true" />
                                    <span>{intl.formatMessage({ id: 'books.backToCover', defaultMessage: 'Back to Cover' })}</span>
                                </button>
                            </div>
                        </div>
                    );
                }

                return <ChapterPage key={item.pageIndex} item={item} render={renderChapterPage} />;
            });
        }, [book, intl, onFinishBook, paginated.pages, renderChapterPage]);

        return (
            <main className={styles.flipStageWrapper}>
                {/* Tooltip Portal for Underlined Words */}
                <WordTooltip tooltip={tooltipState} />

                <div className={`${shadeClass} ${styles.desk}`} data-shade={shadeOf(book)} data-single={size.single}
                    style={{ '--book-width': `${size.width}px`, '--flip-height': `${size.height}px` } as React.CSSProperties}>
                    <PageFlip
                        ref={pageFlipRef}
                        pages={pageNodes}
                        initialPage={initialPage}
                        base={state => (
                            <BookBody {...state} chapters={book.chapters} active={activeChapter}
                                onChapter={index => { goToChapter(index); onActiveChapterChange?.(index, 1, paginated.pages.filter(page => page.kind === 'chapter-page' && page.chapterIndex === index).length); }} />
                        )}
                        navStart={navStart}
                        navEnd={navEnd}
                        onPageRangeChange={handlePageRangeChange}
                        ariaLabel={intl.formatMessage({ id: 'books.interactiveBook', defaultMessage: '{title} interactive book' }, { title: book.title })}
                        previousLabel={intl.formatMessage({ id: 'common.previousPage', defaultMessage: 'Previous page' })}
                        nextLabel={intl.formatMessage({ id: 'common.nextPage', defaultMessage: 'Next page' })}
                        formatPosition={(pages, total) => intl.formatMessage({ id: 'books.pagePosition', defaultMessage: '{pages} of {total}' }, { pages, total })}
                    />
                </div>

                {/* Translation Popover on Text Selection */}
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
                    translationOptions={translationData?.translationOptions}
                    onRemoveImage={() => setTranslationData(data => data && { ...data, showImage: false })}
                    onSelectOption={option => setTranslationData(data => data && { ...data, ...selectedMeaning(option) })}
                    onClose={() => setIsPopoverOpen(false)}
                    isSaving={saveWordMutation.isPending}
                    showSubmitButton={Boolean(translationData?.translation)}
                />

                {/* Toast Notification */}
                {notification && (
                    <div className={styles.notificationToast} role="status">
                        <span>{notification}</span>
                    </div>
                )}
            </main>
        );
    }
);

BookContent.displayName = 'BookContent';

export default BookContent;
