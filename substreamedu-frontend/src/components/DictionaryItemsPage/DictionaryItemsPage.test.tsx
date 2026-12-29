import React from 'react';
import fs from 'fs';
import path from 'path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import DictionaryItemsPage from './DictionaryItemsPage';
import { DictionaryService } from '../../services/DictionaryService';

const mockPlay = jest.fn();
jest.mock('../../services/DictionaryService', () => ({
  DictionaryService: {
    fetchDictionaryItemsPaginated: jest.fn(),
    fetchDictionaryItemsLight: jest.fn(),
    exportDictionaryByResourceAsAnki: jest.fn(),
    updateDictionaryItem: jest.fn(),
    deleteDictionaryItem: jest.fn(),
  },
}));
jest.mock('../../hooks/useTTS', () => ({ useTTS: () => ({ play: mockPlay, playingItemId: null }) }));

const service = DictionaryService as jest.Mocked<typeof DictionaryService>;
const word = (id: number, more = {}) => ({
  id, resourceName: 'Film 100%.srt', highlightedText: `word ${id}`, translatedText: `слово ${id}`, context: `This is word ${id}.`,
  definition: `meaning ${id}`, imageUrl: '', transcription: '/wɜːd/', ...more,
});
const page = (from: number, count: number, total = count) => {
  const next = from + count;
  return { items: Array.from({ length: count }, (_, i) => word(from + i + 1)), hasMore: next < total, nextCursor: next < total ? next : null, totalCount: total };
};
const open = () => render(
  <IntlProvider locale="en" onError={() => undefined}>
    <MemoryRouter initialEntries={[`/dictionary/resources/${encodeURIComponent('Film 100%.srt')}`]}>
      <Routes>
        <Route path="/dictionary/resources/:resourceName" element={<DictionaryItemsPage />} />
      </Routes>
    </MemoryRouter>
  </IntlProvider>,
);
const names = () => within(screen.getByRole('list')).getAllByRole('button').map(button => button.textContent);

describe('DictionaryItemsPage', () => {
  let confirm: jest.SpyInstance;
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    window.scrollTo = jest.fn();
    window.scrollBy = jest.fn();
    confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    service.fetchDictionaryItemsPaginated.mockResolvedValue(page(0, 3));
    service.fetchDictionaryItemsLight.mockResolvedValue([]);
  });
  afterEach(() => jest.restoreAllMocks());

  it('shows the collection in the room of its format', async () => {
    const { container, unmount } = open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Film 100%' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'word 1' })).toBeInTheDocument();
    expect(screen.getByText('3 words')).toBeInTheDocument();
    expect(container.querySelector('[data-room="film"]')).toBeInTheDocument();
    expect(document.documentElement.dataset.practiceRoom).toBe('dark');
    expect(screen.getByRole('link', { name: 'Practice these words' })).toHaveAttribute('href', '/learning?resource=Film%20100%25.srt');
    unmount();
    expect(document.documentElement.dataset.practiceRoom).toBeUndefined();
  });

  it('keeps the answer to itself until the word is pressed', async () => {
    open();
    const button = await screen.findByRole('button', { name: 'word 2' });
    expect(screen.queryByRole('button', { name: 'слово 2' })).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'слово 2', pressed: true })).toBeInTheDocument();
    const details = screen.getByRole('region', { name: 'word 2' });
    expect(within(details).getByText('meaning 2')).toBeInTheDocument();
    expect(within(details).getByText('[wɜːd]')).toBeInTheDocument();
    fireEvent.click(within(details).getByRole('button', { name: 'Listen' }));
    expect(mockPlay).toHaveBeenCalledWith('word 2', 2);
    fireEvent.click(screen.getByRole('button', { name: 'слово 2' }));
    expect(screen.queryByRole('region', { name: 'word 2' })).not.toBeInTheDocument();
    expect(names()).toEqual(['word 1', 'word 2', 'word 3']);
  });

  it('turns the whole wall and back', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn to the translations' }));
    expect(names()).toEqual(['слово 1', 'слово 2', 'слово 3']);
    fireEvent.click(screen.getByRole('button', { name: 'слово 1' }));
    expect(names()).toEqual(['word 1', 'слово 2', 'слово 3']);
    fireEvent.click(screen.getByRole('button', { name: 'Turn to English' }));
    expect(names()).toEqual(['word 1', 'word 2', 'word 3']);
  });

  it('walks through the words with the arrows', async () => {
    open();
    await screen.findByRole('button', { name: 'word 1' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('region', { name: 'word 1' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('region', { name: 'word 3' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
    expect(screen.getByRole('region', { name: 'word 1' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
    expect(screen.getByRole('region', { name: 'word 1' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: /^word/ })).not.toBeInTheDocument();
  });

  it('moves the keyboard focus with the word and shows no frame after a mouse press', async () => {
    open();
    const first = await screen.findByRole('button', { name: 'word 1' });
    first.focus();
    fireEvent.click(first);
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    const second = screen.getByRole('button', { name: 'слово 2' });
    expect(second).toHaveFocus();
    fireEvent.click(second, { detail: 1 });
    expect(document.body).toHaveFocus();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'слово 1' })).not.toHaveFocus();
  });

  it('deletes a word only after a confirmation', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'word 2' }));
    confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete word' }));
    await act(async () => undefined);
    expect(service.deleteDictionaryItem).not.toHaveBeenCalled();

    service.deleteDictionaryItem.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete word' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete the word');
    expect(names()).toHaveLength(3);

    service.deleteDictionaryItem.mockResolvedValueOnce(undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Delete word' }));
    await waitFor(() => expect(names()).toEqual(['word 1', 'word 3']));
    expect(service.deleteDictionaryItem).toHaveBeenLastCalledWith('Film 100%.srt', 2);
    expect(screen.getByText('2 words')).toBeInTheDocument();
  });

  it('asks for the next page once and does not repeat a failed request by itself', async () => {
    service.fetchDictionaryItemsPaginated.mockResolvedValueOnce(page(0, 5, 8)).mockRejectedValueOnce(new Error('offline'));
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load more words');
    expect(service.fetchDictionaryItemsPaginated).toHaveBeenCalledTimes(2);
    expect(screen.getByText('8 words')).toBeInTheDocument();
    service.fetchDictionaryItemsPaginated.mockResolvedValueOnce({ ...page(5, 3), items: [word(5), word(6), word(7), word(8)], hasMore: false, nextCursor: null });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(names()).toHaveLength(8));
    expect(service.fetchDictionaryItemsPaginated).toHaveBeenLastCalledWith('Film 100%.srt', 5, 100);
  });

  it('shuffles every word of the collection and restores the order', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Shuffle' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore the order' }));
    expect(names()).toEqual(['word 1', 'word 2', 'word 3']);
    fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));
    await screen.findByRole('button', { name: 'Restore the order' });
    expect(names()).toEqual(['word 2', 'word 3', 'word 1']);
  });

  it('shows how well a word is known the way the dictionary does', async () => {
    service.fetchDictionaryItemsLight.mockResolvedValue([
      { id: 1, highlightedText: '', translatedText: '', definition: '', repetitionLevel: 5 },
      { id: 2, highlightedText: '', translatedText: '', definition: '', repetitionLevel: 1 },
    ]);
    open();
    await waitFor(() => expect(screen.getByRole('button', { name: 'word 1' }).closest('li')).toHaveAttribute('data-level', 'mastered'));
    expect(screen.getByRole('button', { name: 'word 2' }).closest('li')).toHaveAttribute('data-level', 'learning');
  });

  it('does not pass a loading error off as an empty collection', async () => {
    service.fetchDictionaryItemsPaginated.mockRejectedValueOnce(new Error('offline'));
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your words');
    expect(screen.queryByText('There are no words in this collection.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'word 1' })).toBeInTheDocument();
  });

  it('says that a collection is empty', async () => {
    service.fetchDictionaryItemsPaginated.mockResolvedValueOnce(page(0, 0));
    open();
    expect(await screen.findByText('There are no words in this collection.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore Videos' })).toHaveAttribute('href', '/videos');
  });

  it('lets keyboard users tab from the turned word to its controls and back with Escape', async () => {
    open();
    const first = await screen.findByRole('button', { name: 'word 1' });
    first.focus();
    fireEvent.click(first);
    fireEvent.keyDown(first, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Previous word' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(first).toHaveFocus();
  });

  it('never runs markup saved in a context', async () => {
    service.fetchDictionaryItemsPaginated.mockResolvedValueOnce({ ...page(0, 1), items: [word(1, { context: '<img src=x onerror=alert(1)> word 1' })] });
    const { container } = open();
    fireEvent.click(await screen.findByRole('button', { name: 'word 1' }));
    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByText(/<img src=x/)).toBeInTheDocument();
  });

  it('hides a picture that cannot be loaded', async () => {
    service.fetchDictionaryItemsPaginated.mockResolvedValueOnce({ ...page(0, 1), items: [word(1, { imageUrl: 'https://example.com/a.png' })] });
    const { container } = open();
    fireEvent.click(await screen.findByRole('button', { name: 'word 1' }));
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });

  it('searches every saved field, combines levels and resets without revealing answers', async () => {
    service.fetchDictionaryItemsPaginated.mockResolvedValueOnce({ ...page(0, 3), items: [
      word(1, { note: 'rare expression' }), word(2, { context: 'Rare birds' }), word(3, { definition: 'rare' }),
    ] });
    service.fetchDictionaryItemsLight.mockResolvedValue([1, 2, 3].map(id => ({ ...word(id), repetitionLevel: [0, 5, 1][id - 1] })));
    open();
    const input = await screen.findByRole('searchbox');
    const find = (value: string) => fireEvent.change(input, { target: { value } });
    find(' RARE  ');
    expect(names()).toEqual(['word 1', 'word 2', 'word 3']);
    fireEvent.click(screen.getByRole('button', { name: /Mastered/ }));
    expect(names()).toEqual(['word 2']);
    find('слово 3');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(input).toHaveFocus();
    find('СЛОВО 3');
    expect(names()).toEqual(['word 3']);
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(screen.queryByRole('region', { name: 'word 3' })).not.toBeInTheDocument();
    fireEvent.submit(screen.getByRole('search'));
    expect(screen.getByRole('region', { name: 'word 3' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close the word' }));
    expect(screen.getByRole('button', { name: 'word 3' })).toHaveFocus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveValue('');
    expect(names()).toHaveLength(3);
  });

  it('loads later matches, stops on failure and keeps the query through retry', async () => {
    service.fetchDictionaryItemsPaginated.mockResolvedValueOnce(page(0, 100, 150))
      .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page(100, 50, 150));
    open();
    const input = await screen.findByRole('searchbox');
    expect(service.fetchDictionaryItemsPaginated).toHaveBeenCalledTimes(1);
    fireEvent.change(input, { target: { value: 'word 129' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load more words');
    expect(service.fetchDictionaryItemsPaginated).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('No matches for these filters')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'word 129' })).toBeInTheDocument();
    expect(names()).toHaveLength(1);
    expect(service.fetchDictionaryItemsPaginated).toHaveBeenLastCalledWith('Film 100%.srt', 100, 100);
  });

  it('takes a single step across a page boundary', async () => {
    let resolve!: (value: ReturnType<typeof page>) => void;
    service.fetchDictionaryItemsPaginated.mockResolvedValueOnce(page(0, 3, 6))
      .mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'word 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
    await act(async () => resolve(page(3, 3, 6)));
    expect(screen.getByRole('region', { name: 'word 4' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'word 4' })).not.toBeInTheDocument();
  });

  it('edits in place and uses the new translation on the turned wall', async () => {
    service.updateDictionaryItem.mockResolvedValue({});
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'word 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit word' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Translation'), { target: { value: 'замена' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByRole('button', { name: 'замена', pressed: true })).toBeInTheDocument();
    expect(service.updateDictionaryItem).toHaveBeenCalledWith(2, { translatedText: 'замена', definition: 'meaning 2', context: 'This is word 2.', note: '' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cancels a pending step on dismiss and stops on a repeated cursor', async () => {
    let resolve!: (value: ReturnType<typeof page>) => void;
    service.fetchDictionaryItemsPaginated.mockResolvedValueOnce(page(0, 3, 6))
      .mockImplementationOnce(() => new Promise(done => { resolve = done; }))
      .mockResolvedValueOnce(page(0, 5, 6));
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'word 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    await act(async () => resolve(page(3, 2, 6)));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load more words');
    expect(service.fetchDictionaryItemsPaginated).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('region', { name: 'word 4' })).not.toBeInTheDocument();
  });

  it('keeps the practice link and export scoped to the collection while filtering', async () => {
    service.exportDictionaryByResourceAsAnki.mockRejectedValueOnce(new Error('offline'));
    open();
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'word 2' } });
    expect(screen.getByRole('link', { name: 'Practice the whole collection' })).toHaveAttribute('href', '/learning?resource=Film%20100%25.srt');
    fireEvent.click(screen.getByRole('button', { name: 'Export Anki' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not export the collection');
    expect(service.exportDictionaryByResourceAsAnki).toHaveBeenCalledWith('Film 100%.srt');
  });

  it('takes its colors from the tokens and respects reduced motion', () => {
    const css = fs.readFileSync(path.resolve(__dirname, 'DictionaryItemsPage.module.css'), 'utf-8');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
    expect(css).not.toMatch(/infinite/);
  });

  it('brings every shadow in together with its bar', () => {
    const css = fs.readFileSync(path.resolve(__dirname, 'DictionaryItemsPage.module.css'), 'utf-8');
    // One rule for both, so they share the duration, the curve and the delay.
    expect(css).toMatch(/\[data-entering='true'\] \.bar, \.wall\[data-entering='true'\] \.row::before \{ animation: roll-in [^}]*var\(--delay\) backwards; \}/);
    const start = (name: string) => css.match(new RegExp(`@keyframes ${name} \\{ from \\{ transform: translate3d\\((?:calc\\()?(\\d+vw)`))?.[1];
    expect(start('slide-in')).toBeDefined();
    expect(start('slide-in')).toBe(start('roll-in'));
  });
});
