import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import DictionaryPage from './DictionaryPage';
import { DictionaryService } from '../../services/DictionaryService';
import { AuthService } from '../../services/AuthService';
import enMessages from '../../locales/en.json';

jest.mock('../../services/DictionaryService', () => ({
  DictionaryService: {
    fetchDictionaryResources: jest.fn(),
    fetchDictionaryCategories: jest.fn(),
    fetchDictionaryItemsByCategory: jest.fn(),
    categorizeUserVocabulary: jest.fn(),
    fetchDictionaryItemsByUser: jest.fn(),
    fetchDictionaryItemsLight: jest.fn(),
    importDictionaryWords: jest.fn(),
    deleteDictionaryResource: jest.fn(),
    deleteDictionaryItem: jest.fn(),
    exportAllDictionaryAsAnki: jest.fn(),
  },
}));

describe('DictionaryPage Empty State (0 words)', () => {
  beforeEach(() => {
    (DictionaryService.fetchDictionaryItemsLight as jest.Mock).mockResolvedValue([]);
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  const renderComponent = () => {
    return render(
      <IntlProvider locale="en" messages={enMessages}>
        <MemoryRouter>
          <DictionaryPage />
        </MemoryRouter>
      </IntlProvider>
    );
  };

  it('renders empty state properly without crashing when backend returns empty list', async () => {
    (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue([]);
    (DictionaryService.fetchDictionaryItemsByUser as jest.Mock).mockResolvedValue([]);

    renderComponent();

    expect(await screen.findByText(/This is an example/)).toBeInTheDocument();

    // Verify empty state UI is rendered after loading completes
    const emptyHeading = await screen.findByText(/Word lists not found|No collections yet/i);
    expect(emptyHeading).toBeInTheDocument();
    expect(screen.getByText(/Save new words while watching videos/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /explore videos/i })).toBeInTheDocument();
  });

  it('handles null/undefined backend response gracefully without throwing', async () => {
    (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue(null);
    (DictionaryService.fetchDictionaryItemsByUser as jest.Mock).mockResolvedValue(null);

    renderComponent();

    // Should NOT crash, the city and the empty state must render
    expect(screen.getByRole('heading', { level: 1, name: 'My dictionary' })).toBeInTheDocument();

    const emptyHeading = await screen.findByText(/Word lists not found|No collections yet/i);
    expect(emptyHeading).toBeInTheDocument();
  });

  it('renders Apple-minimalist collection cards without bracketed technical tags or noisy badges', async () => {
    jest.spyOn(AuthService, 'getUserEmail').mockReturnValue('test@example.com');
    (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue([
      {
        groupName: 'Inception.srt',
        numberOfWords: 14,
        sampleWords: ['subconscious', 'paradox', 'totem'],
      },
    ]);

    renderComponent();

    const collectionTitle = await screen.findByText('Inception.srt');
    expect(collectionTitle).toBeInTheDocument();
    expect(screen.getByText('14 words')).toBeInTheDocument();
    expect(screen.getByText('subconscious')).toBeInTheDocument();

    // Ensure bracketed technical tags and noisy pill badges are not rendered
    expect(screen.queryByText('[MOVIES]')).not.toBeInTheDocument();
    expect(screen.queryByText('[YOUTUBE]')).not.toBeInTheDocument();
    expect(screen.queryByText('SAVED')).not.toBeInTheDocument();
    expect(screen.queryByText('SOURCES')).not.toBeInTheDocument();
    expect(screen.queryByText('Vocabulary Preview')).not.toBeInTheDocument();
  });

  it('offers the source filter next to the collections', () => {
    renderComponent();
    expect(screen.getByRole('tablist', { name: /source category filter/i })).toBeInTheDocument();
  });

  it('confirms collection deletion and abandons it on cancel', async () => {
    jest.spyOn(AuthService, 'getUserEmail').mockReturnValue('test@example.com');
    (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue([{groupName:'My list',numberOfWords:2}]);
    const confirm = jest.spyOn(window,'confirm').mockReturnValue(false);
    try {
      renderComponent();
      fireEvent.click(await screen.findByLabelText('Delete collection'));
      expect(confirm).toHaveBeenCalledWith(expect.stringContaining('all its words'));
      expect(DictionaryService.deleteDictionaryResource).not.toHaveBeenCalled();
    } finally {
      confirm.mockRestore();
    }
  });

  it('counts input duplicates and clears the previous import on reopen', async () => {
    jest.spyOn(AuthService, 'getUserEmail').mockReturnValue('test@example.com');
    (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue([]);
    (DictionaryService.importDictionaryWords as jest.Mock).mockResolvedValue({importedCount:1,skippedCount:0});
    renderComponent();
    const open = screen.getByLabelText('Import words from CSV or TXT');
    fireEvent.click(open);
    fireEvent.change(await screen.findByLabelText('Collection Name'), {target:{value:'My list'}});
    fireEvent.change(screen.getByLabelText(/Or paste words/), {target:{value:'oak,tree\noak,tree'}});
    fireEvent.click(screen.getByText('Import 1 Word'));
    expect(await screen.findByText(/Imported 1 word.*1 duplicate/)).toBeInTheDocument();
    expect(DictionaryService.importDictionaryWords).toHaveBeenCalledWith('Import: My list',expect.any(Array));
    fireEvent.click(screen.getByText('Close'));
    fireEvent.click(open);
    expect(await screen.findByLabelText('Collection Name')).toHaveValue('Imported Vocabulary');
    expect(screen.queryByText(/Imported 1 word/)).toBeNull();
  });

  it('loads subsequent theme pages and clears the title query', async () => {
    jest.spyOn(AuthService, 'getUserEmail').mockReturnValue('test@example.com');
    (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue([]);
    (DictionaryService.fetchDictionaryCategories as jest.Mock).mockResolvedValue([
      { categoryName: 'Nature', numberOfWords: 101 },
    ]);
    const load = DictionaryService.fetchDictionaryItemsByCategory as jest.Mock;
    load.mockResolvedValueOnce({
      items: Array.from({length:100}, (_,i) => ({id:i+1, word:'tree'+i})), hasMore:true,
    }).mockResolvedValueOnce({items:[{id:101,word:'oak'}],hasMore:false});
    renderComponent();
    fireEvent.click(within(screen.getByRole('tablist', {name:'View mode'})).getByRole('tab', {name:/themes/i}));
    const input = screen.getByLabelText('Search dictionary');
    fireEvent.change(input, {target:{value:'Nature'}});
    fireEvent.click(await screen.findByText('Nature'));
    expect(input).toHaveValue('');
    fireEvent.click(await screen.findByText(/Show more .*100 of 101/i));
    expect(screen.getByText('oak')).toBeInTheDocument();
    expect(load).toHaveBeenLastCalledWith('Nature',100,200);
  });

  it('hides Categorize Vocabulary button and shows up-to-date completion status when categorization finishes', async () => {
    jest.spyOn(AuthService, 'getUserEmail').mockReturnValue('test@example.com');
    (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue([]);
    (DictionaryService.fetchDictionaryCategories as jest.Mock).mockResolvedValue([
      { categoryName: 'Daily Life', numberOfWords: 12 },
    ]);
    (DictionaryService.categorizeUserVocabulary as jest.Mock).mockResolvedValue({
      categorized: 12,
      remaining: 0,
      total: 12,
    });

    renderComponent();

    const viewModeTabs = screen.getByRole('tablist', { name: 'View mode' });
    const themesTab = within(viewModeTabs).getByRole('tab', { name: /themes|categories/i });
    fireEvent.click(themesTab);

    const categorizeBtn = await screen.findByRole('button', { name: /categorize vocabulary/i });
    fireEvent.click(categorizeBtn);

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/up to date/i);
    });

    expect(screen.queryByRole('button', { name: /categorize/i })).not.toBeInTheDocument();
    expect(screen.getByText(/all 12 words categorized/i)).toBeInTheDocument();
  });

  describe('city of words', () => {
    const light = [
      { id: 1, highlightedText: 'on the fence', translatedText: 'undecided', definition: '', status: 'review', repetitionLevel: 6 },
      { id: 2, highlightedText: 'fence', translatedText: 'a barrier', definition: '', status: 'learning', repetitionLevel: 1 },
      { id: 3, highlightedText: 'oak', translatedText: '', definition: 'a tree', status: 'new', repetitionLevel: 0 },
    ];
    beforeEach(() => {
      jest.spyOn(AuthService, 'getUserEmail').mockReturnValue('test@example.com');
      (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue([]);
      (DictionaryService.fetchDictionaryItemsLight as jest.Mock).mockResolvedValue(light);
    });

    it('opens a level from the city and carries the filter into the word list', async () => {
      (DictionaryService.fetchDictionaryItemsByUser as jest.Mock).mockResolvedValue(light);
      renderComponent();
      fireEvent.click(await screen.findByRole('button', { name: /1 Mastered/i }));
      expect(await screen.findByRole('article')).toHaveTextContent('on the fence');
      const filter = screen.getByRole('combobox', { name: 'Learning status' });
      expect(filter).toHaveValue('mastered');
      fireEvent.change(filter, { target: { value: 'new' } });
      expect(screen.getByRole('article')).toHaveTextContent('oak');
    });

    it('offers all three matches on small screens and restores search focus on Escape', async () => {
      renderComponent();
      await screen.findByText('3');
      const input = screen.getByLabelText('Find a word');
      fireEvent.change(input, { target: { value: 'e' } });
      expect(await screen.findByRole('button', { name: /all matches: 3/i })).toBeVisible();
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(input).toHaveValue('');
      expect(input).toHaveFocus();
    });

    it('resets pagination on filtering and searches context and notes', async () => {
      const many = Array.from({ length: 21 }, (_, i) => ({
        id: i + 1, highlightedText: 'term' + i, resourceName: i ? 'yt:news' : 'Pasted Text',
        context: i ? '' : 'A quiet evening', note: i ? '' : 'From class',
      }));
      (DictionaryService.fetchDictionaryItemsByUser as jest.Mock).mockResolvedValue(many);
      renderComponent();
      fireEvent.click(screen.getByRole('tab', { name: 'All words' }));
      await screen.findByText('term0');
      fireEvent.click(screen.getByRole('button', { name: '2' }));
      expect(screen.getAllByRole('article')).toHaveLength(1);
      fireEvent.click(screen.getByRole('tab', { name: /^text/i }));
      expect(screen.getByRole('article')).toHaveTextContent('term0');
      const input = screen.getByLabelText('Search dictionary');
      for (const value of [' QUIET ', 'class']) {
        fireEvent.change(input, { target: { value: 'zzz' } });
        await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
        fireEvent.change(input, { target: { value } });
        expect(await screen.findByRole('article')).toHaveTextContent('term0');
      }
    });

    it('never reports success when an Anki export fails', async () => {
      (DictionaryService.exportAllDictionaryAsAnki as jest.Mock).mockRejectedValueOnce(new Error('offline'));
      renderComponent();
      await screen.findByText('3');
      fireEvent.click(screen.getByRole('button', { name: /export entire dictionary/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/could not export/i);
      expect(screen.queryByText('Exported')).toBeNull();
    });

    it('counts the words by how well they are known', async () => {
      renderComponent();
      expect(await screen.findByText('3')).toBeInTheDocument();
      const legend = screen.getAllByRole('listitem').map(item => item.textContent);
      expect(legend).toEqual([expect.stringMatching(/^1 Mastered/i), expect.stringMatching(/^1 learning/i), expect.stringMatching(/^1 New/i)]);
    });

    it('shows the best answer after typing and opens it in the list', async () => {
      (DictionaryService.fetchDictionaryItemsByUser as jest.Mock).mockResolvedValue([
        { id: 1, resourceName: 'yt:a', highlightedText: 'on the fence', translatedText: 'undecided' },
        { id: 3, resourceName: 'yt:a', highlightedText: 'oak', translatedText: '' },
      ]);
      renderComponent();
      await screen.findByText('3');
      fireEvent.change(screen.getByLabelText('Find a word'), { target: { value: 'unde' } });
      fireEvent.click(await screen.findByRole('button', { name: 'Show in the list' }));
      expect(await screen.findByRole('article')).toHaveTextContent('on the fence');
      expect(await screen.findByLabelText('Search dictionary')).toHaveValue('on the fence');
      // The list knows from the city that the word is mastered: its own data has no repetition level.
      await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1));
      expect(screen.getByRole('article')).toHaveTextContent('Mastered');
    });

    it('says that there is no such word', async () => {
      renderComponent();
      await screen.findByText('3');
      fireEvent.change(screen.getByLabelText('Find a word'), { target: { value: 'zebra' } });
      expect(await screen.findByText('No words found for "zebra"')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Clear Search' }));
      expect(screen.getByLabelText('Find a word')).toHaveValue('');
    });

    it('does not call a failed list empty', async () => {
      (DictionaryService.fetchDictionaryResources as jest.Mock).mockRejectedValueOnce(new Error('offline'));
      renderComponent();
      const alert = await screen.findByRole('alert');
      expect(screen.queryByText('No collections yet')).toBeNull();
      fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
      expect(await screen.findByText('No collections yet')).toBeInTheDocument();
    });

    it('offers another try when the words did not load', async () => {
      (DictionaryService.fetchDictionaryItemsLight as jest.Mock).mockRejectedValueOnce(new Error('offline'));
      renderComponent();
      fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
      expect(await screen.findByText('3')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });
});
