import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSaveWord, SaveWordData } from '../../hooks/useDictionary';
import { SubtitleService } from '../../services/SubtitleService';
import { readWordSelection, selectionOffset, sentenceOf, studyWord } from '../../utils/wordSelection';
import { LanguageContext } from '../LanguageContext';
import { popoverPosition } from '../shared/popoverPosition';
import { failureText, selectedMeaning, translationChoices } from '../shared/translationPopover.logic';
import type { SelectionPosition, TranslationOption } from '../VideoPage/types';

const RESOURCE = 'Pasted text';
/** On a phone the handles of the selection come a moment after the finger. */
const TOUCH_MS = 300;

interface Answer {
  translation: string | null;
  definition?: string | null;
  transcription?: string | null;
  imageUrl?: string | null;
  examples?: string[] | null;
  synonyms?: string[] | null;
  recommendedSelections?: string[] | null;
  translationOptions?: TranslationOption[];
  collocations?: string[] | null;
}
const NOTHING: Answer = { translation: null };

interface Options {
  isMobile: boolean;
  /** The text on the paper now. */
  readText: () => string;
  onNoLanguage: () => void;
  onSaving: (word: SaveWordData) => void;
  /** `isExplained`: a window about the limit or about signing in is already open. */
  onSaveFailed: (word: SaveWordData, isExplained: boolean) => void;
}

/** Selected words of the text: where they stand, what they mean and how they get into the dictionary. */
export function useWordTranslation({ isMobile, readText, onNoLanguage, onSaving, onSaveFailed }: Options) {
  const { learningLanguage, fluentLanguage } = useContext(LanguageContext);
  const [selected, setSelected] = useState<{ text: string; sentence: string } | null>(null);
  const [position, setPosition] = useState<SelectionPosition | null>(null);
  const [answer, setAnswer] = useState<Answer>(NOTHING);
  const [showImage, setShowImage] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [canSave, setCanSave] = useState(false);
  const range = useRef<Range | null>(null);
  const request = useRef(0);
  const touch = useRef(0);
  const isOpen = position !== null;

  const close = useCallback(() => {
    request.current += 1;
    window.clearTimeout(touch.current);
    range.current = null;
    setSelected(null);
    setPosition(null);
    setAnswer(NOTHING);
    setIsLoading(false);
    setCanSave(false);
  }, []);
  useEffect(() => () => { request.current += 1; window.clearTimeout(touch.current); }, []);

  const translate = async (text: string, sentence: string) => {
    request.current += 1;
    const current = request.current;
    setSelected({ text, sentence });
    setAnswer(NOTHING);
    setShowImage(true);
    setCanSave(false);
    if (!fluentLanguage) {
      close();
      onNoLanguage();
      return;
    }
    setIsLoading(true);
    try {
      const result = await SubtitleService.getTranslationProd({
        resourceName: RESOURCE, highlightedText: text, context: sentence, extendedContext: sentence, learningLanguage: learningLanguage || 'en', fluentLanguage,
      });
      if (current !== request.current) return;
      if (!result) {
        close();
        return;
      }
      setSelected({ text: studyWord(text, result, learningLanguage || 'en'), sentence });
      setAnswer({
        translation: result.translation || ' ',
        definition: result.definition,
        transcription: result.transcription,
        imageUrl: result.imageUrl,
        examples: result.examples,
        synonyms: result.synonyms,
        recommendedSelections: result.recommended_selections,
        translationOptions: translationChoices(result),
        collocations: result.context_analysis?.collocations,
      });
      const translation = result.translation?.trim();
      setCanSave(Boolean((translation && !translation.startsWith('You have reached')) || String(result.definition ?? '').trim()));
    } catch (error) {
      if (current !== request.current) return;
      // The window about the limit is already on the screen.
      if ((error as Error)?.message === 'GUEST_LIMIT_REACHED') {
        close();
        return;
      }
      setAnswer({ translation: failureText(error) });
    } finally {
      if (current === request.current) setIsLoading(false);
    }
  };

  const handleSelection = ({ currentTarget }: { currentTarget: HTMLElement }) => {
    const selection = readWordSelection();
    const text = selection?.toString().trim() ?? '';
    if (!selection || text.length < 2) {
      if (!isMobile) close();
      return;
    }
    const chosen = selection.getRangeAt(0);
    const open = () => {
      const sentence = sentenceOf(readText(), text, selectionOffset(currentTarget, chosen));
      const place = popoverPosition(chosen.getBoundingClientRect());
      if (!sentence || !place) return;
      range.current = chosen;
      setPosition(place);
      void translate(text, sentence);
    };
    window.clearTimeout(touch.current);
    if (isMobile) touch.current = window.setTimeout(open, TOUCH_MS);
    else open();
  };

  // The translation stays at its word while the page is scrolled.
  useEffect(() => {
    if (!isOpen) return undefined;
    const follow = () => {
      const word = range.current?.getBoundingClientRect();
      if (word) setPosition(previous => previous && (popoverPosition(word, { showBelow: previous.showBelow }) ?? previous));
    };
    window.addEventListener('scroll', follow, true);
    window.addEventListener('touchmove', follow, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('touchmove', follow, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || isMobile) return undefined;
    const handleOutside = (event: MouseEvent) => {
      const popover = document.getElementById('popover-id');
      if (!popover || popover.contains(event.target as Node)) return;
      close();
      window.getSelection()?.removeAllRanges();
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen, isMobile, close]);

  const saving = useSaveWord({
    onMutate: (word: SaveWordData) => {
      onSaving(word);
      return {};
    },
    onSuccess: (_saved: unknown, word: SaveWordData) => {
      // Another word may have been chosen while this one was being saved.
      if (word.highlightedText === selected?.text) close();
    },
    onError: (error: unknown, word: SaveWordData) => {
      const { status, message, response } = error as { status?: number; message?: string; response?: { status?: number; data?: { message?: string } } };
      const reason = (message || response?.data?.message || '').toLowerCase();
      onSaveFailed(word, (status || response?.status) === 403 || reason.includes('save limit') || reason.includes('word save') || message === 'GUEST_SAVE_REQUIRES_LOGIN');
    },
  });

  const save = () => {
    if (!selected) return;
    saving.mutate({
      resourceName: RESOURCE,
      highlightedText: selected.text,
      context: selected.sentence,
      translation: answer.translation || '',
      note: '',
      transcription: answer.transcription || '',
      definition: answer.definition || '',
      imageUrl: (showImage && answer.imageUrl) || '',
    });
  };

  return {
    handleSelection,
    close,
    popover: {
      ...answer,
      selectionPosition: position,
      isPopoverOpen: isOpen,
      isLoading,
      isMobile,
      selectedText: selected?.text ?? null,
      selectedSentence: selected?.sentence ?? null,
      showImage,
      isSaving: saving.isPending,
      showSubmitButton: canSave,
      onChunkClick: (term: string) => { if (selected) void translate(term, selected.sentence); },
      onSelectOption: (option: TranslationOption) => setAnswer(previous => ({ ...previous, ...selectedMeaning(option) })),
      onRemoveImage: () => setShowImage(false),
      onSaveToDict: save,
      onClose: close,
    },
  };
}
