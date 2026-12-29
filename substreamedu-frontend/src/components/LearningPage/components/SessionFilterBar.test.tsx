import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { SessionFilterBar } from './SessionFilterBar';
import { DictionaryService } from '../../../services/DictionaryService';
import { render } from '../../../testUtils/intl';

jest.mock('lucide-react/dist/esm/icons/rotate-ccw', () => () => null);
jest.mock('lucide-react/dist/esm/icons/sliders-horizontal', () => () => null);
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

it('hides the filters behind a button in narrow windows and keeps them open while one is active', () => {
    (DictionaryService.fetchDictionaryResources as jest.Mock).mockResolvedValue([]);
    (DictionaryService.fetchDictionaryCategories as jest.Mock).mockResolvedValue([]);
    const bar = (active: boolean) => <SessionFilterBar filters={{}} hasActiveFilters={active} onApplyFilters={() => {}} onResetFilters={() => {}} />;
    const { unmount } = render(bar(false), 'en');
    const toggle = screen.getByRole('button', { name: 'Filters' });
    expect(screen.getByRole('region')).toHaveAttribute('data-open', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region')).toHaveAttribute('data-open', 'true');
    const kind = screen.getByRole('button', { name: 'Words' });
    kind.focus();
    fireEvent.keyDown(kind, { key: 'Escape' });
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    unmount();
    render(bar(true), 'en');
    expect(screen.getByRole('region')).toHaveAttribute('data-open', 'true');
});
