import React from 'react';
import { screen } from '@testing-library/react';
import { SessionFilterBar } from './SessionFilterBar';
import { DictionaryService } from '../../../services/DictionaryService';
import { render } from '../../../testUtils/intl';

jest.mock('lucide-react/dist/esm/icons/rotate-ccw', () => () => null);
jest.mock('../../../services/DictionaryService', () => ({
    DictionaryService: { fetchDictionaryResources: jest.fn(), fetchDictionaryCategories: jest.fn() },
}));

it('translates category names but filters by the original ones', async () => {
    (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue([{ groupName: 'Class: 7-B', numberOfWords: 2 }]);
    (DictionaryService.fetchDictionaryCategories as jest.Mock).mockResolvedValue([
        { categoryName: 'Uncategorized', numberOfWords: 3 },
        { categoryName: 'My own list', numberOfWords: 1 },
    ]);
    render(<SessionFilterBar filters={{}} hasActiveFilters={false} onApplyFilters={() => {}} onResetFilters={() => {}} />, 'uk');
    expect(await screen.findByRole('option', { name: /Без (теми|категорії).*\(3\)/ })).toHaveValue('Uncategorized');
    expect(screen.getByRole('option', { name: 'Клас: 7-B (2)' })).toHaveValue('Class: 7-B');
    expect(screen.getByRole('option', { name: 'My own list (1)' })).toHaveValue('My own list');
});
