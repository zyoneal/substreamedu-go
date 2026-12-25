import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StatusNotification } from '../VideoPage/components/StatusNotification';
import { AxiosError } from 'axios';
import { SubtitleService } from '../../services/SubtitleService';
import { LanguageContext } from "../LanguageContext";
import { useIntl } from 'react-intl';
import { translateKnown } from '../../locales/knownMessages';
import { debugLog, debugError } from '../../utils/debug';
import { parseDoTags } from '../../utils/textUtils';
import { readWordSelection } from '../../utils/wordSelection';
import styles from "./Songs.module.css";
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { createPortal } from 'react-dom';
import { TranslationPopover } from '../shared/TranslationPopover';
import { useSaveWord, SaveWordData, SaveWordContext, useUserDictionaryItems } from '../../hooks/useDictionary';
import { useQueryClient } from '@tanstack/react-query';
import { SongKeys } from './SongKeys';
import { SongRoom, Track } from './SongRoom';
import { SongSearch } from './SongSearch';
import { foundSet, Level, LEVELS, levelSet, selectWordAt, SongKey, SongSet, videoIdOf } from './songs.logic';
import { EnhancedSong, EnhancedSongSearchService } from '../../services/EnhancedSongSearchService';
import { findPhraseMatch, findWordMatch } from '../../utils/englishMorphology';
import { useEnglishLexicon } from '../../utils/englishLexicon';

/** The pressed key leaves the hall before the room of its song opens. */
const LEAVE_MS = 460;

interface DictionaryItem {
    id: number;
    resourceName: string;
    highlightedText: string;
    translatedText: string;
    context: string;
    definition: string;
    normalizedText?: string;
}

interface RawSongDictionaryItem {
    id: number;
    resourceName?: string;
    highlightedText?: string;
    translatedText?: string;
    context?: string;
    definition?: string;
}

interface SelectionPosition {
    x: number;
    y: number;
    showBelow?: boolean;
}

interface ErrorResponse {
    status: number;
    message: string;
    localDateTime: string;
}

interface MutationError {
    status?: number;
    message?: string;
    response?: {
        status?: number;
        data?: {
            message?: string;
        };
    };
}

export default function SongSearchPlayer() {
    usePixzenTheme();
    useRoomHeader('song');
    useEffect(() => {
        document.documentElement.dataset.songs = '';
        return () => { delete document.documentElement.dataset.songs; };
    }, []);
    const intl = useIntl();
    const { learningLanguage: contextLearningLanguage, fluentLanguage } = useContext(LanguageContext);

    const learningLanguage = contextLearningLanguage || 'en';

    const { data: userDictionaryItems } = useUserDictionaryItems();

    const [notification, setNotification] = useState<string | null>(null);

    const showNotification = (message: string) => {
        setNotification(message);
        setTimeout(() => setNotification(null), 3000);
    };

    useEffect(() => {
        debugLog('Language context values:', { learningLanguage, fluentLanguage });
    }, [learningLanguage, fluentLanguage]);

    const [track, setTrack] = useState<Track | null>(null);
    const [lyrics, setLyrics] = useState('');

    const [problem, setProblem] = useState<'missing' | 'failed' | null>(null);

    const [query, setQuery] = useState('');
    const [searchLoading, setSearchLoading] = useState(false);
    const [searchProblem, setSearchProblem] = useState<string | null>(null);
    const [level, setLevel] = useState<Level>('A1');
    const [found, setFound] = useState<SongSet | null>(null);
    const levelSongs = useMemo(() => levelSet(level), [level]);
    /** What the search has found for a song of a level: the same song in other videos. */
    const [versions, setVersions] = useState<SongSet | null>(null);
    const [leaving, setLeaving] = useState<string | null>(null);
    const [inRoom, setInRoom] = useState(false);
    /** Every new search or song makes the answers to the earlier ones late. */
    const songRequest = useRef(0);
    const hallScroll = useRef(0);

    const [translation, setTranslation] = useState<string | null>(null);
    const [definition, setDefinition] = useState<string | null>(null);
    const [imageUrl, setImageUrl] = useState<string | null>(null);
    const [showImage, setShowImage] = useState<boolean>(true);
    const [transcription, setTranscription] = useState<string | null>(null);
    // Enhanced translation fields
    const [examples, setExamples] = useState<string[] | null>(null);
    const [synonyms, setSynonyms] = useState<string[] | null>(null);
    const [recommendedSelections, setRecommendedSelections] = useState<string[] | null>(null);
    const [otherMeanings, setOtherMeanings] = useState<string[] | null>(null);
    const [collocations, setCollocations] = useState<string[] | null>(null);
    const [note, setNote] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [highlightedWords, setHighlightedWords] = useState<string[]>([]);
    const lexiconReady = useEnglishLexicon();


    const [selectedText, setSelectedText] = useState<string | null>(null);
    const [selectedSentence, setSelectedSentence] = useState<string | null>(null);
    const [showSubmitButton, setShowSubmitButton] = useState(false);
    const [selectionPosition, setSelectionPosition] = useState<SelectionPosition | null>(null);
    const [isPopoverOpen, setIsPopoverOpen] = useState(false);

    const [dictionaryItems, setDictionaryItems] = useState<DictionaryItem[]>([]);

    const [activeSelection, setActiveSelection] = useState<{ text: string; range: Range } | null>(null);

    const [isMobile, setIsMobile] = useState(false);
    const [tooltipState, setTooltipState] = useState<{
        text: string;
        x: number;
        y: number;
    } | null>(null);

    const popoverRef = useRef<HTMLDivElement | null>(null);
    const [measuredPopoverHeight, setMeasuredPopoverHeight] = useState<number>(200);


    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(window.innerWidth <= 768);
        };

        checkMobile();
        window.addEventListener('resize', checkMobile);

        return () => {
            window.removeEventListener('resize', checkMobile);
        };
    }, []);

    useEffect(() => {
        if (!track?.name) return;

        if (userDictionaryItems) {
            const rawContainer = userDictionaryItems as unknown as { items?: RawSongDictionaryItem[] } | RawSongDictionaryItem[];
            const actualItems: RawSongDictionaryItem[] = Array.isArray(rawContainer)
                ? rawContainer
                : (rawContainer && Array.isArray(rawContainer.items) ? rawContainer.items : []);
            const normalizedItems: DictionaryItem[] = actualItems.map((item: RawSongDictionaryItem) => ({
                id: item.id,
                resourceName: item.resourceName || '',
                highlightedText: item.highlightedText || '',
                translatedText: item.translatedText || '',
                context: item.context || '',
                definition: item.definition || '',
                normalizedText: item.highlightedText?.toLowerCase().trim() || ''
            }));
            setDictionaryItems(normalizedItems);
            setHighlightedWords(normalizedItems.map((item: DictionaryItem) => item.normalizedText || ''));
        }
    }, [userDictionaryItems, track?.name]);

    const highlightText = useCallback((text: string) => {
        if (!text) return text;

        const wordMap = new Map<string, { translations: string[], definitions: string[] }>();

        for (const item of dictionaryItems) {
            const searchTerm = item.normalizedText?.trim().toLowerCase() || item.highlightedText?.trim().toLowerCase();
            if (!searchTerm) continue;

            if (!wordMap.has(searchTerm)) {
                wordMap.set(searchTerm, { translations: [], definitions: [] });
            }

            const entry = wordMap.get(searchTerm)!;

            const translation = item.translatedText && item.translatedText.trim()
                ? item.translatedText.trim()
                : item.definition && item.definition.trim()
                    ? item.definition.trim()
                    : null;

            if (translation) {
                entry.translations.push(translation);
            }
        }

        const sortedSearchTerms = Array.from(wordMap.keys()).sort((a, b) => b.length - a.length);

        const allMatches: Array<{
            start: number;
            end: number;
            translation: string;
            definition: string;
            originalText: string;
        }> = [];

        for (const searchTerm of sortedSearchTerms) {
            const entry = wordMap.get(searchTerm)!;

            const filteredTranslations = entry.translations.filter(t => t && t.trim().length > 0);
            const uniqueTranslations = Array.from(new Set(filteredTranslations));

            const translations = uniqueTranslations.join(', ');

            const isPhrase = searchTerm.includes(' ');
            let searchIndex = 0;

            while (searchIndex < text.length) {
                const matchResult = isPhrase
                    ? findPhraseMatch(text, searchTerm, searchIndex)
                    : findWordMatch(text, searchTerm, searchIndex);

                if (!matchResult.found) break;

                if (matchResult.isValid && matchResult.start !== undefined && matchResult.end !== undefined && !isRangeOverlapping(matchResult.start, matchResult.end, allMatches)) {
                    const originalWord = text.slice(matchResult.start, matchResult.end);
                    allMatches.push({
                        start: matchResult.start,
                        end: matchResult.end,
                        translation: translations,
                        definition: '',
                        originalText: originalWord
                    });
                }

                searchIndex = matchResult.nextSearchIndex;
            }
        }

        allMatches.sort((a, b) => a.start - b.start);

        // The words come from outside services, so everything that is not our own markup is escaped.
        const escapeHtml = (str: string) => str
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#x27;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        let result = '';
        let end = 0;
        for (const match of allMatches) {
            result += `${escapeHtml(text.slice(end, match.start))}<span class="${styles.highlightedText}" data-translation="${escapeHtml(match.translation)}">${escapeHtml(match.originalText)}</span>`;
            end = match.end;
        }
        result += escapeHtml(text.slice(end));

        return result;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dictionaryItems, lexiconReady]);

    const highlightedLyricsHtml = useMemo(() => highlightText(lyrics), [lyrics, highlightText]);

    function isRangeOverlapping(
        start: number,
        end: number,
        existingRanges: Array<{ start: number, end: number }>
    ): boolean {
        return existingRanges.some(range =>
            start < range.end && end > range.start
        );
    }

    const search = async (text: string) => {
        const request = ++songRequest.current;
        setLeaving(null);
        setSearchLoading(true);
        setSearchProblem(null);
        try {
            const songs = await EnhancedSongSearchService.searchSongs({ query: text, limit: 6 });
            if (request !== songRequest.current) return;
            if (songs.length) setFound(foundSet(`search-${request}`, songs));
            else setSearchProblem(`${intl.formatMessage({ id: 'songs.notFound', defaultMessage: 'No songs found' })}. ${intl.formatMessage({ id: 'keys.notFoundHint', defaultMessage: 'Try another search.' })}`);
        } catch (error) {
            if (request !== songRequest.current) return;
            debugError('Song search error:', error);
            setSearchProblem(intl.formatMessage({ id: 'songs.searchFailed', defaultMessage: 'Error searching for songs. Please try again.' }));
        }
        setSearchLoading(false);
    };

    const chooseLevel = (next: Level) => {
        songRequest.current++;
        setLeaving(null);
        setSearchLoading(false);
        setSearchProblem(null);
        setFound(null);
        setLevel(next);
    };

    const loadLyrics = async (request: number, song: { title: string; artist: string }, known?: string) => {
        const text = known || (await EnhancedSongSearchService.getLyrics(song.artist, song.title))?.text;
        if (request !== songRequest.current) return;
        if (text) setLyrics(text);
        else setProblem('missing');
    };

    const openSong = (key: SongKey) => {
        const request = ++songRequest.current;
        const { title, artist } = key;
        hallScroll.current = window.scrollY;
        setLeaving(key.id);
        setVersions(null);
        setSearchProblem(null);
        setProblem(null);
        setLyrics('');
        setTrack({ id: videoIdOf(key.found?.audio?.youtubeUrl) ?? '', name: title, artist });
        window.setTimeout(() => {
            if (request !== songRequest.current) return;
            setLeaving(null);
            setInRoom(true);
        }, prefersReducedMotion() ? 0 : LEAVE_MS);

        // A song of a level is known by its name only: the best match is its video.
        const findVideo = async () => {
            const songs: EnhancedSong[] = await EnhancedSongSearchService.searchSongs({ query: `${artist} ${title}`, limit: 6 });
            if (request !== songRequest.current) return;
            const video = videoIdOf(songs[0]?.audio?.youtubeUrl);
            if (!video) throw new Error('NO_VIDEO');
            setTrack({ id: video, name: title, artist });
            if (songs.length > 1) setVersions(foundSet(`versions-${request}`, songs));
        };
        // Each answer is shown as soon as it comes: a slow lyrics service must not hide a failed search.
        if (!key.found) {
            findVideo().catch(error => {
                if (request !== songRequest.current) return;
                debugError('Song video error:', error);
                backToHall();
                setSearchProblem(intl.formatMessage({ id: 'songs.searchFailed', defaultMessage: 'Error searching for songs. Please try again.' }));
            });
        }
        loadLyrics(request, key, key.found?.lyrics?.text).catch(error => {
            if (request !== songRequest.current) return;
            debugError('Song lyrics error:', error);
            setProblem('failed');
        });
    };

    const backToHall = () => {
        songRequest.current++;
        setLeaving(null);
        setInRoom(false);
        setTrack(null);
        setLyrics('');
        setTooltipState(null);
    };

    // The room starts from its top, the hall is found where it was left.
    const wasInRoom = useRef(false);
    useLayoutEffect(() => {
        if (inRoom === wasInRoom.current) return;
        wasInRoom.current = inRoom;
        window.scrollTo({ top: inRoom ? 0 : hallScroll.current, behavior: 'instant' as ScrollBehavior });
    }, [inRoom]);

    useEffect(() => () => { songRequest.current++; }, []);

    const findSentenceForText = (text: string, selected: string) => {
        if (!selected || !text) return null;

        const lines = text.split('\n');

        for (const line of lines) {
            if (line.includes(selected)) {
                return line.trim();
            }
        }

        const cleanedText = text.replace(/\s+/g, ' ').trim();
        const regex = new RegExp(`[^.!?]*${selected}[^.!?]*[.!?]*`, 'g');
        const sentences = cleanedText.match(regex);

        if (sentences && sentences.length > 0) {
            return sentences[0].trim();
        }

        const textIndex = cleanedText.indexOf(selected);
        if (textIndex >= 0) {
            const startIndex = Math.max(0, textIndex - 40);
            const endIndex = Math.min(cleanedText.length, textIndex + selected.length + 40);
            return cleanedText.substring(startIndex, endIndex).trim();
        }

        return null;
    };

    // Get extended context (previous + current + next line) for better translation quality
    const getExtendedContext = (text: string, selected: string): string => {
        if (!text || !selected) return '';

        const lines = text.split('\n').filter(line => line.trim());
        const currentLineIndex = lines.findIndex(line => line.includes(selected));

        if (currentLineIndex === -1) return selected;

        const contextParts: string[] = [];

        // Add previous line
        if (currentLineIndex > 0) {
            contextParts.push(lines[currentLineIndex - 1].trim());
        }

        // Add current line
        contextParts.push(lines[currentLineIndex].trim());

        // Add next line
        if (currentLineIndex < lines.length - 1) {
            contextParts.push(lines[currentLineIndex + 1].trim());
        }

        return contextParts.join(' ');
    };

    /** The selection that already has its translation: a finger lifted over another word still finds it here. */
    const handledRange = useRef<Range | null>(null);
    const justSelected = useRef(false);
    const isHandled = (range: Range) => {
        const last = handledRange.current;
        return last?.startContainer === range.startContainer && last.startOffset === range.startOffset
            && last.endContainer === range.endContainer && last.endOffset === range.endOffset;
    };

    const handleTextSelection = () => {
        justSelected.current = false;
        const selection = readWordSelection();
        if (!selection || selection.toString().trim().length < 2) {
            if (!isMobile) {
                setActiveSelection(null);
                setIsPopoverOpen(false);
            }
            return;
        }

        const selectedText = selection.toString().trim();
        debugLog('Selected text:', selectedText);
        const range = selection.getRangeAt(0);
        if (isHandled(range)) return;
        handledRange.current = range.cloneRange();
        justSelected.current = true;

        if (isMobile) {
            setTimeout(() => {
                processSelection(selectedText, range);
            }, 300);
        } else {
            processSelection(selectedText, range);
        }
    };

    const handleWordPress = (event: React.MouseEvent) => {
        // The click that ends a selection made by hand must not replace it with one word.
        if (justSelected.current) {
            justSelected.current = false;
            return;
        }
        if (!selectWordAt(event.clientX, event.clientY)) return;
        const selection = window.getSelection();
        if (!selection?.rangeCount) return;
        const range = selection.getRangeAt(0);
        handledRange.current = range.cloneRange();
        processSelection(selection.toString(), range);
    };

    const processSelection = (selectedText: string, range: Range) => {
        if (!selectedText) {
            debugError('processSelection called with null/undefined selectedText');
            return;
        }

        const wordCount = selectedText.split(/\s+/).length;
        const isSingleWord = wordCount === 1;

        setTranslation(null);
        setDefinition(null);
        setImageUrl(null);
        setTranscription(null);
        setNote('');
        setIsLoading(true);

        setActiveSelection({ text: selectedText, range });

        setSelectedText(selectedText);

        showSelectionTooltip(range);
        const sentence = findSentenceForText(lyrics, selectedText);
        debugLog('Found sentence:', sentence);
        if (sentence) {
            setSelectedSentence(sentence);
            const extendedCtx = getExtendedContext(lyrics, selectedText);
            fetchTranslation(selectedText, sentence, isSingleWord, extendedCtx);
        }
    };

    const getPopoverPosition = useCallback((range: Range) => {
        const rect = range.getBoundingClientRect();
        if (!rect || rect.width === 0) return null;

        let x = rect.left + (rect.width / 2);
        let y: number;
        let transform: string;

        const popoverWidth = 300;
        const margin = 10;
        const windowHeight = window.innerHeight;
        const screenMiddle = windowHeight / 2;

        if (x < popoverWidth / 2) {
            x = popoverWidth / 2;
        } else if (x > window.innerWidth - popoverWidth / 2) {
            x = window.innerWidth - popoverWidth / 2;
        }

        let showBelow = false;
        if (rect.top >= screenMiddle) {
            y = rect.top - margin;
            transform = 'translate(-50%, -100%)';
            if (y < 0) y = margin;
            showBelow = false;
        } else {
            y = rect.bottom + margin;
            transform = 'translateX(-50%)';
            showBelow = true;
        }

        return { x, y, transform, showBelow };
    }, []);

    const showSelectionTooltip = useCallback((range: Range) => {
        try {
            const position = getPopoverPosition(range);
            if (position) {
                setSelectionPosition({ x: position.x + window.pageXOffset, y: position.y + window.pageYOffset, showBelow: position.showBelow });
                setIsPopoverOpen(true);
            }
        } catch (err) {
            debugError('Error showing selection tooltip:', err);
        }
    }, [getPopoverPosition]);

    useEffect(() => {
        const handleScroll = () => {
            if (activeSelection) {
                const position = getPopoverPosition(activeSelection.range);
                if (position) {
                    setSelectionPosition({
                        x: position.x + window.pageXOffset,
                        y: position.y + window.pageYOffset,
                        showBelow: position.showBelow
                    });
                }
            }
        };

        if (isPopoverOpen) {
            window.addEventListener('scroll', handleScroll, true);
            window.addEventListener('touchmove', handleScroll, { passive: true, capture: true } as AddEventListenerOptions);
        }

        return () => {
            window.removeEventListener('scroll', handleScroll, true);
            window.removeEventListener('touchmove', handleScroll, true);
        };
    }, [isPopoverOpen, activeSelection, getPopoverPosition]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (isMobile) return;

            const popover = document.getElementById("popover-id");
            if (popover && !popover.contains(event.target as Node)) {
                if (isPopoverOpen) {
                    setIsPopoverOpen(false);
                    resetPopoverState();
                    if (window.getSelection) {
                        window.getSelection()?.removeAllRanges();
                    }
                    event.stopPropagation();
                }
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isPopoverOpen, isMobile]);

    const resetPopoverState = () => {
        setSelectedText(null);
        setSelectedSentence(null);
        setTranslation(null);
        setDefinition(null);
        setImageUrl(null);
        setShowImage(true);
        setTranscription(null);
        // Reset enhanced fields
        setExamples(null);
        setSynonyms(null);
        setRecommendedSelections(null);
        setOtherMeanings(null);
        setCollocations(null);
        setNote('');
        setIsLoading(false);
        setShowSubmitButton(false);
        setSelectionPosition(null);
        setActiveSelection(null);
        handledRange.current = null;
    };

    useEffect(() => {
        setIsPopoverOpen(false);
        resetPopoverState();
    }, [track?.name]);

    const translationRequest = useRef(0);
    const selectionContext = useRef<string>();
    const fetchTranslation = async (text: string, sentence: string, isSingleWord: boolean, extended?: string) => {
        const request = ++translationRequest.current;
        selectionContext.current = extended;
        debugLog('Starting fetchTranslation for:', { text, sentence, isSingleWord });
        setIsLoading(true);
        setShowSubmitButton(false);

        if (isMobile) {
            setActiveSelection(null);
        }

        if (!fluentLanguage) {
            setNotification(intl.formatMessage({ id: 'selectLanguageToTranslate', defaultMessage: 'Select a language in the header to translate' }));
            setIsLoading(false);
            return;
        }

        const originalPromise = SubtitleService.getTranslationProd({
            resourceName: track?.name || 'Unknown Song',
            highlightedText: text,
            context: sentence,
            extendedContext: extended,
            learningLanguage: learningLanguage,
            fluentLanguage: fluentLanguage,
        }).catch(error => {
            if (request !== translationRequest.current) return null;
            if (error?.message === 'GUEST_LIMIT_REACHED') {
                setIsLoading(false);
                return null;
            }
            debugError('Error in original translation:', error);
            const axiosError = error as AxiosError;
            if (axiosError.response?.status === 404) {
                setTranslation('Try selecting a nearby phrase — we could not translate the selected word.');
            } else {
                setTranslation('Error fetching translation.');
            }
            return null;
        });

        try {
            const originalResult = await originalPromise;
            if (request !== translationRequest.current) return;

            if (originalResult) {
                debugLog('Original translation result:', originalResult);
                setTranslation(originalResult.translation || ' ');
                setDefinition(originalResult.definition);
                setTranscription(originalResult.transcription);
                setImageUrl(originalResult.imageUrl);
                setShowImage(true);
                // Set enhanced fields
                setExamples(originalResult.examples || null);
                setSynonyms(originalResult.synonyms || null);
                setRecommendedSelections(originalResult.recommended_selections || null);
                setOtherMeanings(originalResult.other_meanings || null);
                setCollocations(originalResult.context_analysis?.collocations || null);
            }

            const hasValidOriginal = originalResult &&
                originalResult.translation &&
                originalResult.translation.trim() !== "" &&
                !originalResult.translation.startsWith("You have reached");

            const hasValidDefinition = originalResult &&
                originalResult.definition !== null &&
                originalResult.definition !== undefined &&
                String(originalResult.definition).trim() !== "";

            if (hasValidOriginal || hasValidDefinition) {
                setShowSubmitButton(true);
            } else {
                setShowSubmitButton(false);
            }
        } catch (error) {
            debugError('Error in fetchTranslation:', error);
            setShowSubmitButton(false);
        } finally {
            if (request === translationRequest.current) setIsLoading(false);
        }
    };

    useEffect(() => {
        if (!isPopoverOpen) {
            setShowSubmitButton(false);
        }
    }, [isPopoverOpen]);

    const queryClient = useQueryClient();

    const saveWordMutation = useSaveWord({
        onMutate: (newData: SaveWordData) => {
            void queryClient.cancelQueries({ queryKey: ['dictionaryItems', 'user'] });

            const previousItems = dictionaryItems;
            const previousHighlightedWords = highlightedWords;

            const optimisticItem: DictionaryItem = {
                id: Date.now(),
                resourceName: newData.resourceName,
                highlightedText: newData.highlightedText,
                translatedText: newData.translation || '',
                context: newData.context,
                definition: newData.definition || '',
                normalizedText: newData.highlightedText.toLowerCase().trim()
            };

            React.startTransition(() => {
                setDictionaryItems((prevItems) => [...prevItems, optimisticItem]);
                setHighlightedWords((prev) => [...prev, newData.highlightedText]);
            });

            return { previousItems, previousHighlightedWords };
        },
        onError: (err: unknown, _variables: SaveWordData, context: SaveWordContext | undefined) => {
            if (context?.previousItems) {
                setDictionaryItems(context.previousItems);
            }
            if (context?.previousHighlightedWords) {
                setHighlightedWords(context.previousHighlightedWords);
            }
            const errorResponse = err as ErrorResponse;
            const mutErr = err as MutationError;
            const status = mutErr?.status || mutErr?.response?.status;
            const message = (mutErr?.message || mutErr?.response?.data?.message || '').toLowerCase();

            if (status === 403 || message.includes('save limit') || message.includes('word save')) {
                window.dispatchEvent(new CustomEvent('substreamedu:premium_limit_reached', { detail: { type: 'save' } }));
            } else if (errorResponse?.status === 503 && errorResponse?.message) {
                setTranslation(errorResponse.message);
                setShowSubmitButton(false);
            } else {
                showNotification(intl.formatMessage({ id: 'common.saveWordFailed', defaultMessage: 'Failed to save word. Please try again.' }));
            }
            debugError("Mutation failed", err);
        }
    });

    const saveToDict = () => {
        if (!selectedText || !selectedSentence) {
            return;
        }

        const payload: SaveWordData = {
            resourceName: track?.name || 'Unknown Song',
            highlightedText: selectedText,
            context: selectedSentence,
            translation: translation || '',
            note: note,
            transcription: transcription || '',
            definition: definition || '',
            imageUrl: (showImage ? imageUrl : null) || ''
        };

        // Close popover immediately on the current frame before running optimistic lyric re-highlighting
        setIsPopoverOpen(false);
        resetPopoverState();

        saveWordMutation.mutate(payload);
    };

    useEffect(() => {
        let activeTarget: HTMLElement | null = null;

        const handleMouseOver = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (!target?.classList?.contains(styles.highlightedText)) {
                return;
            }
            if (activeTarget === target) {
                return;
            }
            activeTarget = target;

            const translation = (target.getAttribute('data-translation') || '').trim();
            const word = target.textContent;
            if (!word) return;

            const finalTranslation = translation || (word.length > 2 ? intl.formatMessage({ id: 'common.clickToTranslate', defaultMessage: 'Click to translate "{word}"' }, { word }) : '');
            if (!finalTranslation) return;

            const rect = target.getBoundingClientRect();
            const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
            const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;

            setTooltipState({
                text: finalTranslation,
                x: rect.left + scrollLeft + rect.width / 2,
                y: rect.top + scrollTop - 6
            });
        };

        const handleMouseOut = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (target?.classList?.contains(styles.highlightedText)) {
                activeTarget = null;
                setTooltipState(null);
            }
        };

        document.addEventListener('mouseover', handleMouseOver);
        document.addEventListener('mouseout', handleMouseOut);
        return () => {
            document.removeEventListener('mouseover', handleMouseOver);
            document.removeEventListener('mouseout', handleMouseOut);
        };
    }, [intl]);

    useEffect(() => {
        if (popoverRef.current) {
            setMeasuredPopoverHeight(popoverRef.current.offsetHeight);
        }
    }, [translation, definition, imageUrl, isLoading]);

    useEffect(() => {
        if ((translation || definition) && activeSelection) {
            showSelectionTooltip(activeSelection.range);
        }
    }, [translation, definition, imageUrl, measuredPopoverHeight, activeSelection, showSelectionTooltip]);

    const status = searchLoading
        ? intl.formatMessage({ id: 'songs.searching', defaultMessage: 'Searching...' })
        : searchProblem ?? intl.formatMessage({ id: 'keys.hint', defaultMessage: 'Press a song and it starts to play.' });

    return (
        <div className={styles.page}>
            {notification && (
                <StatusNotification
                    type="info"
                    message={notification}
                    onClose={() => setNotification(null)}
                />
            )}

            {inRoom && track ? (
                <SongRoom
                    track={track}
                    onBack={backToHall}
                    onVersions={versions ? () => { backToHall(); setFound(versions); } : undefined}
                >
                    {problem ? (
                        <div className={styles.message} role="status">
                            <h2>{problem === 'missing'
                                ? intl.formatMessage({ id: 'songs.noLyricsFor', defaultMessage: 'We couldn\'t find lyrics for "{title}" by {artist}.' }, { title: track.name, artist: translateKnown(intl, track.artist) })
                                : intl.formatMessage({ id: 'songs.loadFailed', defaultMessage: 'Error loading song. Please try again.' })}</h2>
                            <p>{intl.formatMessage({ id: 'songs.noLyricsHint', defaultMessage: 'Try another song, or come back to this one in a few minutes.' })}</p>
                        </div>
                    ) : lyrics ? <>
                        <h2 className="sr-only">{intl.formatMessage({ id: 'songs.lyrics', defaultMessage: 'Lyrics' })}</h2>
                        <p className={styles.hint}>{intl.formatMessage({ id: 'keys.wordHint', defaultMessage: 'Press a word or select a phrase to see its translation.' })}</p>
                        <div
                            className={styles.lyrics}
                            lang="en"
                            onMouseUp={handleTextSelection}
                            onTouchEnd={handleTextSelection}
                            onClick={handleWordPress}
                            onContextMenu={(e) => e.preventDefault()}
                            dangerouslySetInnerHTML={{ __html: highlightedLyricsHtml }}
                        />
                    </> : (
                        <p className={styles.hint} role="status">{intl.formatMessage({ id: 'songs.loadingLyrics', defaultMessage: 'Loading lyrics...' })}</p>
                    )}
                </SongRoom>
            ) : (
                <section className={styles.hall} aria-labelledby="songs-title">
                    <div className={styles.panel}>
                        <h1 id="songs-title">{parseDoTags(intl.formatMessage({ id: 'songs.learnFromSongs', defaultMessage: 'Learn from <do>songs</do>' }))}</h1>
                        <SongSearch value={query} onChange={setQuery} onSearch={search} searching={searchLoading} />
                        <div className={styles.levels} role="tablist" aria-label={intl.formatMessage({ id: 'songs.levels', defaultMessage: 'CEFR difficulty level' })}>
                            {LEVELS.map(name => (
                                <button
                                    key={name}
                                    type="button"
                                    role="tab"
                                    aria-selected={!found && level === name}
                                    aria-label={intl.formatMessage({ id: 'keys.level', defaultMessage: 'Songs for level {level}' }, { level: name })}
                                    onClick={() => chooseLevel(name)}
                                >
                                    {name}
                                </button>
                            ))}
                        </div>
                        <p className={styles.status} role="status" data-alert={Boolean(searchProblem)}>{status}</p>
                    </div>
                    <SongKeys songs={found ?? levelSongs} searching={searchLoading} leaving={leaving} still={prefersReducedMotion()} onChoose={openSong} />
                </section>
            )}

            {tooltipState && createPortal(
                <div className={styles.wordTooltip} style={{ left: tooltipState.x, top: tooltipState.y }} role="tooltip">
                    {tooltipState.text}
                </div>,
                document.body
            )}

            <TranslationPopover
                selectionPosition={selectionPosition}
                isPopoverOpen={isPopoverOpen}
                isLoading={isLoading}
                isMobile={isMobile}
                selectedText={selectedText}
                selectedSentence={selectedSentence}
                onChunkClick={term => {
                    if (!selectedSentence) return;
                    setSelectedText(term);
                    setTranslation(null);
                    setDefinition(null);
                    setImageUrl(null);
                    setTranscription(null);
                    setRecommendedSelections(null);
                    setOtherMeanings(null);
                    setExamples(null);
                    setSynonyms(null);
                    setCollocations(null);
                    void fetchTranslation(term, selectedSentence, !term.includes(' '), selectionContext.current);
                }}
                translation={translation}
                definition={definition}
                transcription={transcription}
                imageUrl={imageUrl}
                showImage={showImage}
                synonyms={synonyms}
                otherMeanings={otherMeanings}
                collocations={collocations}
                examples={examples}
                recommendedSelections={recommendedSelections}
                isSaving={saveWordMutation.isPending}
                showSubmitButton={showSubmitButton}
                onSaveToDict={saveToDict}
                onSelectMeaning={(meaning) => setTranslation(meaning)}
                onClose={() => {
                    setIsPopoverOpen(false);
                    resetPopoverState();
                }}
                onRemoveImage={() => setShowImage(false)}
            />
        </div>
    );
}
