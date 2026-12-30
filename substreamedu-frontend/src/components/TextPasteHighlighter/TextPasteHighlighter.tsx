import React, { ClipboardEvent, KeyboardEvent, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { ClipboardPaste, Eraser, Undo2 } from 'lucide-react';
import { translateKnown } from '../../locales/knownMessages';
import { AuthService } from '../../services/AuthService';
import { DictionaryService } from '../../services/DictionaryService';
import { SubtitleService } from '../../services/SubtitleService';
import { createHighlightSelector } from '../../utils/dictionaryHighlights';
import { useEnglishLexicon } from '../../utils/englishLexicon';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { LanguageContext } from '../LanguageContext';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import MobileHint from '../shared/MobileHint';
import { MOBILE_HINT_STEPS } from '../shared/MobileHint.types';
import { TranslationPopover } from '../shared/TranslationPopover';
import { WordTooltip, WordTooltipState } from '../shared/WordTooltip';
import { changeEnd, countTerms, countWords, createHistory, findKnownWords, isMarked, KnownItem, Level, markedText, placeCaret, splitAtCaret, textOf } from './text.logic';
import { Notice, Typewriter } from './Typewriter';
import { useWordTranslation } from './useWordTranslation';
import styles from './TextPaste.module.css';

/** Known words are looked for when the typing stops. */
const SETTLE_MS = 300;
const NOTICE_MS = 5000;
const GHOST_LINES = [0.92, 0.78, 1, 0.64, 0.88, 0.97, 0.52];

const isPhone = () => window.innerWidth <= 768;

/** The caret stays between the header and the machine. */
const showCaret = (page: HTMLElement) => {
  const caret = window.getSelection()?.getRangeAt(0).getClientRects?.()[0];
  const machine = page.closest('section')?.querySelector('[data-lowered]')?.getBoundingClientRect();
  if (!caret || !machine) return;
  const lower = caret.bottom - (machine.top - 60);
  const upper = caret.top - 80;
  if (lower > 0) window.scrollBy(0, lower);
  else if (upper < 0) window.scrollBy(0, upper);
};

/** Own texts on the paper of a typewriter that prints new ones by itself (Spec 211, DESIGN.md §12). */
const TextPasteHighlighter: React.FC = () => {
  const intl = useIntl();
  usePixzenTheme();
  useRoomHeader('memory');
  const { learningLanguage } = useContext(LanguageContext);
  const isLexiconReady = useEnglishLexicon();

  const [isMobile, setIsMobile] = useState(isPhone);
  /** How to select on a phone is told once, over the first printed text: never while somebody is typing. */
  const [hint, setHint] = useState<'waiting' | 'open' | 'closed'>('waiting');
  useEffect(() => {
    const check = () => setIsMobile(isPhone());
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const [notice, setNotice] = useState<Notice | null>(null);
  const say = useCallback((text: string, isError = false) => setNotice({ text, isError }), []);
  useEffect(() => {
    // An error stays until the next step of the visitor.
    if (!notice || notice.isError) return undefined;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /* --- The text: the page of the editor is the source, `text` follows it --- */
  const sheet = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const latest = useRef('');
  const [history] = useState(() => createHistory());
  const [text, setText] = useState('');
  const [settled, setSettled] = useState({ text: '' });
  const [previous, setPrevious] = useState('');
  const [topic, setTopic] = useState('');
  const [printing, setPrinting] = useState<Level | null>(null);
  const [isRaised, setIsRaised] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);
  const hasText = Boolean(text.trim());

  const [items, setItems] = useState<KnownItem[]>([]);
  useEffect(() => {
    let isGone = false;
    if (AuthService.getUserEmail()) {
      // Without the dictionary the text is still there to read.
      DictionaryService.fetchDictionaryItemsLight().then(own => { if (!isGone) setItems(current => [...own, ...current]); }).catch(() => undefined);
    }
    return () => { isGone = true; };
  }, []);

  useEffect(() => {
    if (text === settled.text) return undefined;
    const timer = window.setTimeout(() => setSettled({ text }), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [text, settled]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the matcher reads the lexicon itself
  const select = useMemo(createHighlightSelector, [isLexiconReady]);
  const known = useMemo(() => findKnownWords(settled.text, items, select), [settled, items, select]);
  useLayoutEffect(() => {
    const page = editor.current;
    if (!page || latest.current !== settled.text || isMarked(page, known)) return;
    const caret = splitAtCaret(page, true)?.[0].length ?? null;
    page.replaceChildren(markedText(settled.text, known, styles.known));
    if (caret !== null) placeCaret(page, caret);
  }, [settled, known]);

  useEffect(() => {
    const page = editor.current;
    if (!page) return;
    // Pasted formatting never gets in and a new line is a letter, so the caret can be counted.
    try { page.contentEditable = 'plaintext-only'; } catch { page.contentEditable = 'true'; }
    if (!isPhone()) page.focus({ preventScroll: true });
  }, []);

  const words = useWordTranslation({
    isMobile,
    readText: () => latest.current,
    onNoLanguage: () => say(intl.formatMessage({ id: 'selectLanguageToTranslate', defaultMessage: 'Select a language in the header to translate' }), true),
    onSaving: word => setItems(current => [...current, { highlightedText: word.highlightedText, translatedText: word.translation ?? '', definition: word.definition ?? '' }]),
    onSaveFailed: (word, isExplained) => {
      setItems(current => {
        const index = current.map(({ highlightedText }) => highlightedText).lastIndexOf(word.highlightedText);
        return current.filter((_, place) => place !== index);
      });
      if (!isExplained) say(intl.formatMessage({ id: 'common.saveWordFailed', defaultMessage: 'Failed to save word. Please try again.' }), true);
    },
  });

  const setPage = (next: string) => {
    latest.current = next;
    setText(next);
    setSettled({ text: next });
    if (editor.current) editor.current.textContent = next;
  };

  /** The text is changed on the same sheet. */
  const edit = (next: string, caret: number) => {
    words.close();
    setTooltip(null);
    setNotice(null);
    setPage(next);
    if (!editor.current) return;
    placeCaret(editor.current, caret);
    showCaret(editor.current);
  };

  /** A new sheet comes out of the machine with this text. */
  const print = (next: string) => {
    if (latest.current.trim()) setPrevious(latest.current);
    if (latest.current !== next) history.add(latest.current);
    words.close();
    setTooltip(null);
    setAsked(null);
    setIsRaised(false);
    setPage(next);
    if (next) setHint(current => (current === 'waiting' ? 'open' : current));
    window.scrollTo(0, 0);
    if (!prefersReducedMotion()) {
      sheet.current?.animate?.([{ transform: 'translateY(min(100%, 90vh))' }, { transform: 'none' }], { duration: 760, easing: 'cubic-bezier(0.2, 0.75, 0.25, 1)' });
    }
  };

  const handleInput = () => {
    if (!editor.current) return;
    const typed = textOf(editor.current);
    if (typed !== latest.current) history.add(latest.current, true);
    latest.current = typed;
    setText(latest.current);
    setNotice(null);
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    const pasted = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    if (!pasted.trim()) return;
    setNotice(null);
    if (!hasText || !editor.current) {
      print(pasted.trim());
      return;
    }
    // Into a text it goes where the caret is.
    const before = latest.current;
    const [start, end] = splitAtCaret(editor.current) ?? [before, ''];
    history.add(before);
    edit(start + pasted + end, start.length + pasted.length);
  };

  const step = (isBack: boolean) => {
    const current = latest.current;
    const next = history.step(current, isBack);
    if (next !== null) edit(next, changeEnd(current, next));
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    // On a Cyrillic keyboard the same key gives another letter.
    const key = /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : event.code.replace('Key', '').toLowerCase();
    const isRedo = (key === 'z' && event.shiftKey) || (key === 'y' && event.ctrlKey);
    if (key !== 'z' && !isRedo) return;
    event.preventDefault();
    step(!isRedo);
  };
  // The same from the menu of the browser and from the gestures of a phone.
  const latestStep = useRef(step);
  useEffect(() => { latestStep.current = step; });
  useEffect(() => {
    const page = editor.current;
    const handleHistory = (event: InputEvent) => {
      if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
      event.preventDefault();
      latestStep.current(event.inputType === 'historyUndo');
    };
    page?.addEventListener('beforeinput', handleHistory);
    return () => page?.removeEventListener('beforeinput', handleHistory);
  }, []);

  const pasteFromClipboard = async () => {
    setNotice(null);
    if (!navigator.clipboard?.readText) {
      say(intl.formatMessage({ id: 'textPasteHighlighter.clipboardNotSupported', defaultMessage: 'Clipboard API is not supported. Use Ctrl+V to paste.' }), true);
      editor.current?.focus();
      return;
    }
    try {
      const pasted = (await navigator.clipboard.readText()).replace(/\r\n?/g, '\n').trim();
      if (!pasted) say(intl.formatMessage({ id: 'paper.emptyClipboard', defaultMessage: 'There is no text in the clipboard. Copy one and press again.' }), true);
      else if (latest.current.trim()) setAsked(pasted);
      else print(pasted);
    } catch {
      say(intl.formatMessage({ id: 'textPasteHighlighter.clipboardError', defaultMessage: 'Failed to access clipboard. Use Ctrl+V to paste or check browser permissions.' }), true);
      editor.current?.focus();
    }
  };

  const isGone = useRef(false);
  useEffect(() => {
    isGone.current = false;
    return () => { isGone.current = true; };
  }, []);
  const generate = async (level: Level) => {
    if (printing) return;
    words.close();
    setTooltip(null);
    setAsked(null);
    setNotice(null);
    setPrinting(level);
    window.scrollTo(0, 0);
    try {
      const generated = await SubtitleService.generateTextByLevel(level, learningLanguage || 'en', topic.trim() || undefined);
      if (isGone.current) return;
      if (typeof generated !== 'string' || !generated.trim()) throw new Error('Failed to generate text. Please try again.');
      print(generated.trim());
      say(intl.formatMessage({ id: 'textPasteHighlighter.generationSuccess', defaultMessage: 'Text generated successfully!' }));
    } catch (error) {
      if (isGone.current) return;
      // The machine stays up: the next press is on the same keys.
      setIsRaised(true);
      say(error instanceof Error && error.message
        ? translateKnown(intl, error.message)
        : intl.formatMessage({ id: 'textPasteHighlighter.generationFailed', defaultMessage: 'Failed to generate text. Please try again.' }), true);
    } finally {
      if (!isGone.current) {
        setPrinting(null);
        focusEditor.current = !isMobile;
      }
    }
  };

  // The pressed key is off while the text is printed and cannot keep the focus.
  const focusEditor = useRef(false);
  useEffect(() => {
    if (printing || !focusEditor.current) return;
    focusEditor.current = false;
    editor.current?.focus({ preventScroll: true });
  }, [printing]);

  /* --- The translation of a known word under the cursor or the finger --- */
  const [tooltip, setTooltip] = useState<WordTooltipState | null>(null);
  const showKnown = (target: EventTarget, lift = 0) => {
    const mark = (target as HTMLElement).closest?.<HTMLElement>('[data-translation]');
    if (!mark?.dataset.translation) {
      setTooltip(null);
      return;
    }
    const { left, width, top } = mark.getBoundingClientRect();
    setTooltip({ text: mark.dataset.translation, x: left + width / 2, y: top - lift });
  };

  const isLowered = hasText && !isRaised && !printing;
  const knownCount = countTerms(known);
  const editorLabel = intl.formatMessage({ id: 'text.editor', defaultMessage: 'Text to study' });
  const placeholder = intl.formatMessage({ id: 'paper.here', defaultMessage: 'Your text goes here' });
  return <>
    <section className={styles.page} aria-labelledby="text-title">
      <div className={styles.panel} data-reading={hasText}>
        <h1 id="text-title">
          {intl.formatMessage({ id: 'videoPage.learnFromText', defaultMessage: 'Learn from text' }).replace(/<\/?do>/g, '')}
        </h1>
        {hasText ? <>
          <p className={styles.numbers}>
            {intl.formatMessage({ id: 'text.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: countWords(text) })}
            {knownCount > 0 && <>
              {' · '}
              <span className={styles.ribbon}>{intl.formatMessage({ id: 'text.knownCount', defaultMessage: '{count, plural, one {# known word} other {# known words}}' }, { count: knownCount })}</span>
            </>}
          </p>
          <p className={styles.hint}>{intl.formatMessage({ id: 'common.selectToTranslate', defaultMessage: 'Select any word or phrase to translate' })}</p>
          {knownCount > 0 && <p className={styles.hint}>{intl.formatMessage({ id: 'paper.red', defaultMessage: 'Words from your dictionary are printed in red.' })}</p>}
        </> : (
          <p className={styles.hint}>{intl.formatMessage({ id: 'paper.hint', defaultMessage: 'Paste a text of your own or type it right on the paper.' })}</p>
        )}
        {asked !== null ? (
          <div className={styles.question} role="group" aria-labelledby="text-question" onKeyDown={event => { if (event.key === 'Escape') setAsked(null); }}>
            <p id="text-question">{intl.formatMessage({ id: 'paper.question', defaultMessage: 'Replace the text on the paper or add the new one at the end?' })}</p>
            <div className={styles.actions}>
              <button type="button" className={styles.boxButton} autoFocus onClick={() => print(asked)}>{intl.formatMessage({ id: 'textPasteHighlighter.modal.replace', defaultMessage: 'Replace' })}</button>
              <button type="button" className={styles.boxButton} onClick={() => print(`${latest.current.trimEnd()}\n\n${asked}`)}>{intl.formatMessage({ id: 'textPasteHighlighter.modal.append', defaultMessage: 'Append' })}</button>
              <button type="button" className={styles.textButton} onClick={() => setAsked(null)}>{intl.formatMessage({ id: 'textPasteHighlighter.modal.cancel', defaultMessage: 'Cancel' })}</button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            <button type="button" className={styles.boxButton} onClick={pasteFromClipboard} disabled={Boolean(printing)}>
              <ClipboardPaste size={24} aria-hidden="true" />
              {intl.formatMessage({ id: 'paper.paste', defaultMessage: 'Paste text' })}
            </button>
            {hasText && (
              <button type="button" className={styles.textButton} disabled={Boolean(printing)}
                onClick={() => { setNotice(null); print(''); if (!isMobile) editor.current?.focus({ preventScroll: true }); }}>
                <Eraser size={20} aria-hidden="true" />{intl.formatMessage({ id: 'text.clear', defaultMessage: 'Clear' })}
              </button>
            )}
            {previous && previous !== text && (
              <button type="button" className={styles.textButton} disabled={Boolean(printing)} onClick={() => { setNotice(null); print(previous); }}>
                <Undo2 size={20} aria-hidden="true" />{intl.formatMessage({ id: 'paper.restore', defaultMessage: 'Return the previous text' })}
              </button>
            )}
          </div>
        )}
      </div>

      <div className={styles.desk}>
        <div ref={sheet} className={styles.sheet} data-away={Boolean(printing)}>
          {!hasText && <p className={styles.placeholder} aria-hidden="true">{placeholder}</p>}
          <div
            ref={editor}
            className={styles.editor}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={editorLabel}
            lang="en"
            spellCheck
            aria-placeholder={placeholder}
            onContextMenu={event => { if (isMobile) event.preventDefault(); }}
            onInput={handleInput}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            onMouseUp={words.handleSelection}
            onTouchEnd={words.handleSelection}
            onMouseOver={event => showKnown(event.target)}
            onMouseLeave={() => setTooltip(null)}
            onTouchStart={event => showKnown(event.target, 24)}
          />
        </div>
        {printing && (
          <div className={styles.blank} aria-hidden="true">
            {GHOST_LINES.map((width, index) => <span key={index} style={{ '--i': index, '--long': width } as React.CSSProperties} />)}
          </div>
        )}
        <Typewriter
          topic={topic}
          onTopic={setTopic}
          onLevel={generate}
          printing={printing}
          notice={notice}
          canLower={hasText}
          isLowered={isLowered}
          onLower={isDown => { setNotice(null); setIsRaised(!isDown); }}
        />
      </div>
    </section>
    <WordTooltip tooltip={words.popover.isPopoverOpen ? null : tooltip} />
    <MobileHint isVisible={isMobile && hint === 'open'} onClose={() => setHint('closed')} steps={MOBILE_HINT_STEPS.SONGS_AND_TEXT} />
    <TranslationPopover {...words.popover} />
  </>;
};

export default TextPasteHighlighter;
