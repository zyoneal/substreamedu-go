import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { StatusNotification } from '../VideoPage/components/StatusNotification';
import { AxiosError } from 'axios';
import { SubtitleService } from '../../services/SubtitleService';
import { LanguageContext } from "../LanguageContext";
import { useIntl } from 'react-intl';
import { translateKnown } from '../../locales/knownMessages';
import { debugLog, debugError } from '../../utils/debug';
import { Lightbulb, Music } from 'lucide-react';
import { readWordSelection } from '../../utils/wordSelection';
import styles from "./SongSearchPlayer.module.css";
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { createPortal } from 'react-dom';
import { Modal } from '../ui/modal';
import { TranslationPopover } from '../shared/TranslationPopover';
import MobileHint from '../shared/MobileHint';
import { MOBILE_HINT_STEPS } from '../shared/MobileHint.types';
import { useSaveWord, SaveWordData, SaveWordContext, useUserDictionaryItems } from '../../hooks/useDictionary';
import { useQueryClient } from '@tanstack/react-query';
import { SongSearchBar } from './SongSearchBar';
import { SongSearchResults } from './SongSearchResults';
import { EnhancedSongSearchService } from '../../services/EnhancedSongSearchService';
import { EnhancedSong } from '../../types/song.types';
import recommendedSongsData from '../../data/recommendedSongs.json';
import { findPhraseMatch, findWordMatch } from '../../utils/englishMorphology';
import { useEnglishLexicon } from '../../utils/englishLexicon';

type Track = {
    id: string;
    name: string;
    artist: string;
    embedUrl: string;
};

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
    const intl = useIntl();
    const { learningLanguage: contextLearningLanguage, fluentLanguage } = useContext(LanguageContext);

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.08,
                delayChildren: 0.05
            }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 16 },
        visible: {
            opacity: 1,
            y: 0,
            transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] }
        }
    };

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

    const [loading, setLoading] = useState(false);
    const [selectedLevel, setSelectedLevel] = useState<'A1' | 'A2' | 'B1' | 'B2' | 'C1'>('A1');
    const [selectedRecommendedSong, setSelectedRecommendedSong] = useState<{ title: string, artist: string } | null>(null);

    // Enhanced search states
    const [enhancedSearchResults, setEnhancedSearchResults] = useState<EnhancedSong[]>([]);
    const [searchLoading, setSearchLoading] = useState(false);
    const [selectedEnhancedSong, setSelectedEnhancedSong] = useState<EnhancedSong | null>(null);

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

    const lyricsContainerRef = useRef<HTMLDivElement>(null);
    const playerContainerRef = useRef<HTMLDivElement>(null);
    const searchAreaRef = useRef<HTMLDivElement>(null);

    const [activeSelection, setActiveSelection] = useState<{ text: string; range: Range } | null>(null);

    const [isMobile, setIsMobile] = useState(false);
    const [showMobileHint, setShowMobileHint] = useState(true);

    const [tooltipState, setTooltipState] = useState<{
        text: string;
        x: number;
        y: number;
    } | null>(null);

    const popoverRef = useRef<HTMLDivElement | null>(null);
    const [measuredPopoverHeight, setMeasuredPopoverHeight] = useState<number>(200);

    const [showLanguageOverlay, setShowLanguageOverlay] = useState(false);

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

        allMatches.sort((a, b) => b.start - a.start);

        const escapeHtmlAttribute = (str: string) => {
            if (!str) return '';
            return str
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#x27;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        };

        let result = text;
        for (const match of allMatches) {
            const escapedTranslation = escapeHtmlAttribute(match.translation);
            const escapedOriginalText = match.originalText
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');

            const spanHtml = `<span class="${styles.highlightedText}" data-translation="${escapedTranslation}" data-definition="">${escapedOriginalText}</span>`;
            result = result.slice(0, match.start) + spanHtml + result.slice(match.end);
        }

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

    const handleEnhancedSearch = async (searchQuery: string) => {
        debugLog('handleEnhancedSearch called with:', searchQuery);
        setSearchLoading(true);
        setEnhancedSearchResults([]);

        try {
            const results = await EnhancedSongSearchService.searchSongs({
                query: searchQuery,
                limit: 6
            });

            debugLog('Search completed, results:', results.length, results);
            setEnhancedSearchResults(results);
        } catch (error) {
            debugError('Enhanced search error:', error);
            setNotification(intl.formatMessage({ id: 'songs.searchFailed', defaultMessage: 'Error searching for songs. Please try again.' }));
        } finally {
            setSearchLoading(false);
        }
    };

    const handleRecommendedSongClick = async (title: string, artist: string) => {
        const searchQuery = `${artist} ${title}`;
        debugLog('Loading recommended song:', searchQuery);

        // Mark this song as selected
        setSelectedRecommendedSong({ title, artist });

        // Clear current song and results to reset UI
        setTrack(null);
        setLyrics('');
        setSelectedEnhancedSong(null);
        setEnhancedSearchResults([]);

        // Scroll to search area to show results
        setTimeout(() => {
            searchAreaRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }, 100);

        await handleEnhancedSearch(searchQuery);
    };

    const handleEnhancedSongSelect = async (song: EnhancedSong) => {
        debugLog('Selected song:', song);
        setSelectedEnhancedSong(song);
        setLoading(true);
        setLyrics('');
        setTrack(null);

        // Scroll to player immediately when song is selected
        setTimeout(() => {
            playerContainerRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }, 100);

        try {
            // Set track info first for faster UI update
            if (song.audio?.youtubeUrl) {
                // Extract video ID and create YouTube embed
                const videoId = song.audio.youtubeUrl.split('v=')[1]?.split('&')[0] ||
                    song.audio.youtubeUrl.split('youtu.be/')[1]?.split('?')[0];

                if (videoId) {
                    setTrack({
                        id: videoId,
                        name: song.title,
                        artist: song.artist,
                        embedUrl: `https://www.youtube.com/embed/${videoId}`
                    });
                }
            }

            // Then fetch lyrics
            if (song.lyrics?.text) {
                debugLog('Using existing lyrics from song object');
                setLyrics(song.lyrics.text);
            } else {
                debugLog('Fetching lyrics...');

                const lyricsResult = await EnhancedSongSearchService.getLyrics(song.artist, song.title);
                if (lyricsResult) {
                    debugLog(`Lyrics loaded from ${lyricsResult.source}`);
                    setLyrics(lyricsResult.text);
                } else {
                    debugLog('No lyrics found');
                    setLyrics([
                        intl.formatMessage({ id: 'songs.noLyrics', defaultMessage: 'Lyrics not available right now' }),
                        intl.formatMessage({ id: 'songs.noLyricsFor', defaultMessage: 'We couldn\'t find lyrics for "{title}" by {artist}.' }, { title: song.title, artist: translateKnown(intl, song.artist) }),
                        intl.formatMessage({ id: 'songs.noLyricsHint', defaultMessage: 'Try another song, or come back to this one in a few minutes.' }),
                    ].join('\n\n'));
                }
            }

            // Clear loading state as soon as data is ready
            setLoading(false);
        } catch (error) {
            debugError('Error loading enhanced song:', error);
            setLyrics(intl.formatMessage({ id: 'songs.loadFailed', defaultMessage: 'Error loading song. Please try again.' }));
            setLoading(false);
        }
    };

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

    const handleTextSelection = () => {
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

        if (isMobile) {
            setTimeout(() => {
                processSelection(selectedText, range);
            }, 300);
        } else {
            processSelection(selectedText, range);
        }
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
                y: rect.top + scrollTop - 30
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

    // Re-apply highlighting when dictionaryItems or lyrics change.
    // React skips re-rendering dangerouslySetInnerHTML inside contentEditable containers,
    // so we must manually update innerHTML when the dictionary data arrives.
    useEffect(() => {
        if (lyrics && lyricsContainerRef.current) {
            const lyricsDiv = lyricsContainerRef.current.querySelector(`.${styles.lyrics}`);
            if (lyricsDiv && lyricsDiv.innerHTML !== highlightedLyricsHtml) {
                lyricsDiv.innerHTML = highlightedLyricsHtml;
            }
        }
    }, [lyrics, highlightedLyricsHtml]);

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

    const stripDoTags = (message: string): string => {
        return message.replace(/<\/?do>/g, '');
    };

    return (
        <motion.div className={styles.container} initial="hidden" animate="visible" variants={containerVariants}>
            <div className="pixzenGrain" aria-hidden="true" />
            <div className={styles.content}>
                {notification && (
                    <div>
                        <StatusNotification
                            type="info"
                            message={notification}
                            onClose={() => setNotification(null)}
                        />
                    </div>
                )}

                <motion.div className={styles.topBar} variants={itemVariants} ref={searchAreaRef}>
                    <h1 className={styles.pageTitle}>
                        {stripDoTags(intl.formatMessage({
                            id: 'songs.learnFromSongs',
                            defaultMessage: 'Learn from songs'
                        }))}
                    </h1>
                </motion.div>

                {/* Unified Widescreen Search Bar */}
                <motion.div className={styles.searchSection} variants={itemVariants}>
                    <SongSearchBar
                        onSearch={handleEnhancedSearch}
                        loading={searchLoading}
                    />
                </motion.div>

                {/* Enhanced Search Results */}
                {(searchLoading || enhancedSearchResults.length > 0) && (
                    <motion.div variants={itemVariants}>
                        <SongSearchResults
                            songs={enhancedSearchResults}
                            onSongSelect={handleEnhancedSongSelect}
                            selectedSongId={selectedEnhancedSong?.id}
                            loading={searchLoading}
                        />
                    </motion.div>
                )}

                {/* Active Song Studio Workspace (2-Column Widescreen Split: Player + Lyrics) */}
                {(track || lyrics || loading) && (
                    <motion.div
                        className={styles.workspaceGrid}
                        variants={itemVariants}
                        ref={playerContainerRef}
                    >
                        {track && (
                            <div className={styles.trackInfoCard}>
                                <div className={styles.trackHeader}>
                                    <div className={styles.songIconBox}>
                                        <Music size={18} />
                                    </div>
                                    <div className={styles.trackMeta}>
                                        <h2 className={styles.trackTitle}>{track.name}</h2>
                                        <div className={styles.trackArtist}>{translateKnown(intl, track.artist)}</div>
                                    </div>
                                </div>

                                <iframe
                                    src={track.embedUrl}
                                    width="100%"
                                    height="260"
                                    frameBorder="0"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                    className={styles.songPlayer}
                                    title={intl.formatMessage({ id: 'songs.playerTitle', defaultMessage: 'YouTube player for {name}' }, { name: track.name })}
                                />
                                <div className={styles.playerNotice}>
                                    <p className={styles.playerNoticeText}>
                                        <Lightbulb size={14} className={styles.noticeIcon} />
                                        <span><strong className={styles.playerNoticeStrong}>{intl.formatMessage({ id: 'songs.playerName', defaultMessage: 'YouTube Player:' })}</strong> {intl.formatMessage({ id: 'songs.playerNotice', defaultMessage: 'Full songs available for free.' })}</span>
                                    </p>
                                </div>
                            </div>
                        )}

                        <div className={styles.lyricsCard}>
                            <div className={styles.lyricsHeader}>
                                <h2 className={styles.lyricsTitle}>{intl.formatMessage({ id: 'songs.lyrics', defaultMessage: 'Lyrics' })}</h2>
                                <span className={styles.lyricsHint}>{intl.formatMessage({ id: 'common.selectToTranslate', defaultMessage: 'Select any word or phrase to translate' })}</span>
                            </div>
                            {loading ? (
                                <div className={styles.loading}>{intl.formatMessage({ id: 'songs.loadingLyrics', defaultMessage: 'Loading lyrics...' })}</div>
                            ) : lyrics ? (
                                <div
                                    ref={lyricsContainerRef}
                                    className={styles.lyricsContainer}
                                    contentEditable={true}
                                    suppressContentEditableWarning={true}
                                    onMouseUp={handleTextSelection}
                                    onTouchEnd={handleTextSelection}
                                    onContextMenu={(e) => e.preventDefault()}
                                    onBeforeInput={(e) => e.preventDefault()}
                                    onKeyDown={(e) => e.preventDefault()}
                                    onPaste={(e) => e.preventDefault()}
                                    onCut={(e) => e.preventDefault()}
                                    onDrop={(e) => e.preventDefault()}
                                    style={{ cursor: 'text', userSelect: 'text', WebkitUserSelect: 'text' }}
                                >
                                    <div
                                        className={styles.lyrics}
                                        dangerouslySetInnerHTML={{ __html: highlightedLyricsHtml }}
                                    />
                                </div>
                            ) : null}
                        </div>
                    </motion.div>
                )}

                {tooltipState && createPortal(
                    <div
                        className={styles.wordTooltip}
                        style={{
                            left: tooltipState.x,
                            top: tooltipState.y
                        }}
                        role="tooltip"
                    >
                        {tooltipState.text}
                    </div>,
                    document.body
                )}
                <MobileHint
                    isVisible={isMobile && showMobileHint}
                    onClose={() => setShowMobileHint(false)}
                    steps={MOBILE_HINT_STEPS.SONGS_AND_TEXT}
                />

                {/* Curated Songs by CEFR Level (Widescreen 4-Column Bento) */}
                <motion.div className={styles.recommendedSection} variants={itemVariants}>
                    <div className={styles.recommendedHeader}>
                        <h2 className={styles.recommendedTitle}>
                            {intl.formatMessage({
                                id: 'songs.recommendedByLevel',
                                defaultMessage: 'Recommended Songs by Level'
                            })}
                        </h2>
                        <div className={styles.levelSelectorRow} role="tablist" aria-label={intl.formatMessage({ id: 'songs.levels', defaultMessage: 'CEFR difficulty level' })}>
                            {(['A1', 'A2', 'B1', 'B2', 'C1'] as const).map(lvl => (
                                <button
                                    key={lvl}
                                    type="button"
                                    role="tab"
                                    aria-selected={selectedLevel === lvl}
                                    onClick={() => setSelectedLevel(lvl)}
                                    className={`${styles.levelSelectorButton} ${selectedLevel === lvl ? styles.levelSelectorButtonActive : ''}`}
                                    aria-label={intl.formatMessage({ id: 'songs.selectLevel', defaultMessage: 'Select recommended songs for level {level}' }, { level: lvl })}
                                >
                                    {lvl}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className={styles.songList}>
                        {(recommendedSongsData[selectedLevel] as Array<{ title: string, artist: string, reason: string }>).map((song, idx) => {
                            const isSelected = selectedRecommendedSong?.title === song.title && selectedRecommendedSong?.artist === song.artist;
                            return (
                                <div
                                    key={`${song.title}-${song.artist}-${idx}`}
                                    className={`${styles.songItemCard} ${isSelected ? styles.songItemCardActive : ''}`}
                                    onClick={() => handleRecommendedSongClick(song.title, song.artist)}
                                    role="button"
                                    aria-label={intl.formatMessage({ id: 'songs.selectSong', defaultMessage: 'Select recommended song: {title} by {artist}' }, { title: song.title, artist: song.artist })}
                                    tabIndex={0}
                                    onKeyDown={(e: React.KeyboardEvent) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            handleRecommendedSongClick(song.title, song.artist);
                                        }
                                    }}
                                >
                                    <div className={styles.songIconBox}>
                                        <Music size={17} />
                                    </div>
                                    <div className={styles.songItemMeta}>
                                        <h3 className={styles.recommendedSongTitle}>
                                            {song.title}
                                        </h3>
                                        <p className={styles.recommendedSongArtist}>{song.artist}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </motion.div>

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

                <Modal
                    isOpen={showLanguageOverlay}
                    onClose={() => setShowLanguageOverlay(false)}
                    size="sm"
                >
                    <Modal.Body className={styles.languageOverlayBody}>
                        <p className={styles.languageOverlayText}>
                            {intl.formatMessage({ id: 'selectLanguageToTranslate', defaultMessage: 'Select a language in the header to translate' })}
                        </p>
                        <button
                            type="button"
                            onClick={() => setShowLanguageOverlay(false)}
                            className={styles.languageOverlayButton}
                            aria-label={intl.formatMessage({ id: 'songs.dismissOverlay', defaultMessage: 'Dismiss language overlay' })}
                        >
                            {intl.formatMessage({ id: 'common.ok', defaultMessage: 'OK' })}
                        </button>
                    </Modal.Body>
                </Modal>
            </div>
        </motion.div>
    );
}