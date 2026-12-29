import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TextPasteHighlighter from './TextPasteHighlighter';
import { placeCaret, splitAtCaret } from './text.logic';
import { LanguageContext } from '../LanguageContext';
import { getLocaleMessages } from '../../locales/homeTranslations';
import { AuthService } from '../../services/AuthService';
import { DictionaryService } from '../../services/DictionaryService';
import { SubtitleService } from '../../services/SubtitleService';

jest.mock('../../services/DictionaryService', () => ({ DictionaryService: { fetchDictionaryItemsLight: jest.fn() } }));
jest.mock('../../services/AuthService', () => ({ AuthService: { getUserEmail: jest.fn() } }));
jest.mock('../../services/SubtitleService', () => ({ SubtitleService: { getTranslationProd: jest.fn(), generateTextByLevel: jest.fn() } }));
jest.mock('../shared/TranslationPopover', () => ({
  TranslationPopover: ({ isPopoverOpen, translation, selectedSentence }: { isPopoverOpen: boolean; translation: string | null; selectedSentence: string | null }) =>
    (isPopoverOpen ? <div data-testid="popover">{translation} / {selectedSentence}</div> : null),
}));

const show = (fluentLanguage = 'uk') => render(
  <QueryClientProvider client={new QueryClient()}>
    <IntlProvider locale="en" messages={getLocaleMessages('en')}>
      <LanguageContext.Provider value={{ fluentLanguage, setFluentLanguage: jest.fn(), learningLanguage: 'en', setLearningLanguage: jest.fn(), isPlayerActive: false, setIsPlayerActive: jest.fn() }}>
        <TextPasteHighlighter />
      </LanguageContext.Provider>
    </IntlProvider>
  </QueryClientProvider>,
);
const paper = () => screen.getByRole('textbox', { name: 'Text to study' });
const type = (text: string) => {
  paper().textContent = text;
  fireEvent.input(paper());
};
const select = (text: string) => {
  const node = paper().firstChild as Text;
  const start = node.data.lastIndexOf(text);
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + text.length);
  range.getBoundingClientRect = () => ({ left: 10, top: 400, bottom: 420, width: 40 }) as DOMRect;
  Range.prototype.getBoundingClientRect = range.getBoundingClientRect;
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
  fireEvent.mouseUp(paper());
};
const clipboard = (readText: () => Promise<string>) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText } });

describe('own texts on the typewriter', () => {
  beforeEach(() => {
    window.scrollTo = jest.fn();
    (AuthService.getUserEmail as jest.Mock).mockReturnValue('a@b.c');
    (DictionaryService.fetchDictionaryItemsLight as jest.Mock).mockReset().mockResolvedValue([{ highlightedText: 'flat', translatedText: 'квартира' }]);
    (SubtitleService.generateTextByLevel as jest.Mock).mockReset();
    (SubtitleService.getTranslationProd as jest.Mock).mockReset();
  });

  it('marks known words and asks for the dictionary once, however much is typed', async () => {
    show();
    type('A flat');
    await waitFor(() => expect(paper().querySelector('[data-translation="квартира"]')).toHaveTextContent('flat'));
    type('A flat and a flat');
    await waitFor(() => expect(paper().querySelectorAll('[data-translation]')).toHaveLength(2));
    expect(screen.getByText('1 known word')).toBeInTheDocument();
    expect(DictionaryService.fetchDictionaryItemsLight).toHaveBeenCalledTimes(1);
  });

  it('prints a text of the pressed level about the topic and gives the old one back', async () => {
    (SubtitleService.generateTextByLevel as jest.Mock).mockResolvedValue('A new story.');
    show();
    type('My own text');
    fireEvent.click(screen.getByRole('button', { name: 'Print a new text' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Topic (optional)' }), { target: { value: ' cats ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Intermediate (B1)' }));
    expect(screen.getByRole('button', { name: 'Advanced (C1)' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Generating…');
    await waitFor(() => expect(paper()).toHaveTextContent('A new story.'));
    expect(SubtitleService.generateTextByLevel).toHaveBeenCalledTimes(1);
    expect(SubtitleService.generateTextByLevel).toHaveBeenCalledWith('B1', 'en', 'cats');
    fireEvent.click(await screen.findByRole('button', { name: 'Return the previous text' }));
    expect(paper()).toHaveTextContent('My own text');
  });

  it('keeps the text when a new one could not be printed', async () => {
    (SubtitleService.generateTextByLevel as jest.Mock).mockRejectedValue(new Error('Rate limit exceeded. Please wait a minute and try again.'));
    show();
    type('My own text');
    fireEvent.click(screen.getByRole('button', { name: 'Print a new text' }));
    fireEvent.click(screen.getByRole('button', { name: 'Beginner (A1)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Rate limit exceeded');
    expect(paper()).toHaveTextContent('My own text');
    expect(screen.getByRole('button', { name: 'Beginner (A1)' })).toBeEnabled();
  });

  it('does not take an empty answer for a text', async () => {
    (SubtitleService.generateTextByLevel as jest.Mock).mockResolvedValue('  ');
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Beginner (A1)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to generate text');
  });

  it('asks before a pasted text takes the place of another one', async () => {
    clipboard(async () => 'Second');
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Paste text' }));
    await waitFor(() => expect(paper()).toHaveTextContent('Second'));
    clipboard(async () => 'Third');
    fireEvent.click(screen.getByRole('button', { name: 'Paste text' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Append' }));
    expect(paper().textContent).toBe('Second\n\nThird');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(paper().textContent).toBe('');
  });

  it('keeps the caret after pasted lines when known words are marked, and takes the paste back', async () => {
    show();
    type('We set off quiet now');
    placeCaret(paper(), 16);
    fireEvent.paste(paper(), { clipboardData: { getData: () => 'one\r\nflat\nriver' } });
    const pasted = 'We set off quietone\nflat\nriver now';
    await waitFor(() => expect(paper().querySelector('[data-translation]')).toHaveTextContent('flat'));
    expect(paper().textContent).toBe(pasted);
    expect(splitAtCaret(paper(), true)).toEqual(['We set off quietone\nflat\nriver', ' now']);
    fireEvent.keyDown(paper(), { key: 'я', code: 'KeyZ', ctrlKey: true });
    expect(paper().textContent).toBe('We set off quiet now');
    fireEvent.keyDown(paper(), { key: 'Z', code: 'KeyZ', metaKey: true, shiftKey: true });
    expect(paper().textContent).toBe(pasted);
  });

  it('says so when the clipboard is closed or empty', async () => {
    clipboard(() => Promise.reject(new Error('denied')));
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Paste text' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to access clipboard');
    clipboard(async () => ' ');
    fireEvent.click(screen.getByRole('button', { name: 'Paste text' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('There is no text in the clipboard'));
  });

  it('translates the selected words in their sentence', async () => {
    (SubtitleService.getTranslationProd as jest.Mock).mockResolvedValue({ translation: 'світанок' });
    show();
    type('It rained. We left at dawn.');
    act(() => select('dawn'));
    expect(await screen.findByText('світанок / We left at dawn.')).toBeInTheDocument();
  });

  it('translates the chosen part of a verb in the sentence that contains the selection', async () => {
    (SubtitleService.getTranslationProd as jest.Mock).mockResolvedValue({ translation: 'любить', partOfSpeech: 'verb' });
    show('ru');
    type('Their love was real. She loved him.');
    select('love');
    expect(SubtitleService.getTranslationProd).toHaveBeenCalledWith(expect.objectContaining({
      highlightedText: 'love', context: 'She loved him.', fluentLanguage: 'ru',
    }));
    expect(await screen.findByText('любить / She loved him.')).toBeInTheDocument();
  });

  it('tells a guest that the translations of the day are over', async () => {
    (SubtitleService.getTranslationProd as jest.Mock).mockRejectedValue({ response: { status: 429, data: { code: 'guest_quota_exceeded' } } });
    show();
    type('She runs a business.');
    select('runs');
    await waitFor(() => expect(screen.getByTestId('popover')).toHaveTextContent('Daily guest limit reached. Sign in to continue.'));
  });

  it('asks for a language when none is chosen', () => {
    show('');
    type('We left at dawn.');
    act(() => select('dawn'));
    expect(screen.getByRole('alert')).toHaveTextContent('Select a language in the header to translate');
    expect(screen.queryByTestId('popover')).toBeNull();
    expect(SubtitleService.getTranslationProd).not.toHaveBeenCalled();
  });
});
