import { useEffect, useRef, useState } from 'react';
import { SubtitleService } from '../../services/SubtitleService';
import { failureText } from '../shared/translationPopover.logic';
import { CURATED_GUEST_CARDS } from '../LearningPage/utils/guestMiniSession';

export const scene = CURATED_GUEST_CARDS[0];

type Result = {
  text: string;
  translation: string;
  definition: string;
  example?: boolean;
};

export function useLessonSelection(language: string, meaning: string) {
  const line = useRef<HTMLParagraphElement>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const exampleRef = useRef<() => void>(() => {});

  useEffect(() => {
    const element = line.current;
    if (!element) return;
    let timer: number | undefined;
    let dragging = false;
    let version = 0;
    let selected = '';
    setResult(null);

    function update() {
      const selection = window.getSelection();
      const inside = selection && element?.contains(selection.anchorNode) && element.contains(selection.focusNode);
      const text = inside ? selection.toString().trim().replace(/^[^a-z]+|[^a-z]+$/gi, '') : '';
      if (text === selected) return;
      window.clearTimeout(timer);
      selected = text;
      const request = ++version;
      setPending(false);
      // Pressing a button may drop the selection; the answer and its buttons must not go away under the finger.
      if (!text) return;
      setFailure(null);
      setResult(null);

      if (text.toLowerCase() === scene.word) {
        setResult({ text, translation: meaning, definition: scene.definition });
        return;
      }

      // Touch selection handles and keyboard selection can produce several intermediate ranges.
      timer = window.setTimeout(async () => {
        setPending(true);
        try {
          const response = await SubtitleService.getTranslationProd({
            resourceName: scene.sourceLabel, context: scene.context, highlightedText: text,
            learningLanguage: 'en', fluentLanguage: language, disableLemmatization: true,
          });
          if (request !== version) return;
          const translation = (language === 'en' ? response.definition : response.translation)?.trim() ||
            response.translation?.trim();
          if (!translation || translation.startsWith('You have reached')) throw new Error('No translation');
          setResult({ text, translation, definition: response.definition || '' });
        } catch (error) {
          if (request === version) setFailure(failureText(error));
        } finally {
          if (request === version) setPending(false);
        }
      }, 350);
    }

    exampleRef.current = () => {
      window.clearTimeout(timer);
      ++version;
      selected = scene.word;
      const node = element.firstChild;
      const start = node?.textContent?.indexOf(scene.word) ?? -1;
      if (node && start >= 0) {
        window.getSelection()?.setBaseAndExtent(node, start, node, start + scene.word.length);
      }
      setPending(false);
      setFailure(null);
      setResult({ text: scene.word, translation: meaning, definition: scene.definition, example: true });
    };

    const down = (event: PointerEvent) => {
      dragging = event.pointerType === 'mouse';
      window.clearTimeout(timer);
      ++version;
      selected = '';
      setPending(false);
    };
    const up = () => {
      if (!dragging) return;
      dragging = false;
      update();
    };
    const change = () => { if (!dragging) update(); };
    const keyboard = (event: KeyboardEvent) => {
      const node = element.firstChild;
      const selection = window.getSelection();
      if (!node || !selection || event.metaKey || event.ctrlKey || event.altKey) return;
      const end = node.textContent?.length ?? 0;
      const start = selection.focusNode === node ? selection.focusOffset : 0;
      const offsets: Record<string, number> = {
        Home: 0, End: end, ArrowLeft: Math.max(0, start - 1), ArrowRight: Math.min(end, start + 1),
      };
      const offset = offsets[event.key];
      if (offset === undefined) return;
      event.preventDefault();
      const anchor = selection.anchorNode === node ? selection.anchorOffset : start;
      selection.setBaseAndExtent(node, event.shiftKey ? anchor : offset, node, offset);
    };
    element.addEventListener('keydown', keyboard);
    element.addEventListener('pointerdown', down);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
    document.addEventListener('selectionchange', change);
    return () => {
      ++version;
      window.clearTimeout(timer);
      element.removeEventListener('keydown', keyboard);
      element.removeEventListener('pointerdown', down);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      document.removeEventListener('selectionchange', change);
    };
  }, [language, meaning]);

  return { line, result, pending, failure, showExample: () => exampleRef.current() };
}
