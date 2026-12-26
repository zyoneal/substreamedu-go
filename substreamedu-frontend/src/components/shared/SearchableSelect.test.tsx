import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { render } from '../../testUtils/intl';
import { SearchableSelect } from './SearchableSelect';

const files = ['Cars (2006).srt', 'Cars 2 [HD].srt', 'Up.srt'].map(name => ({ name }));

describe('SearchableSelect', () => {
    it('finds a name with brackets instead of breaking the page', () => {
        render(<SearchableSelect options={files} value="" onChange={jest.fn()} />);
        const field = screen.getByRole('combobox');
        fireEvent.focus(field);
        fireEvent.change(field, { target: { value: '(' } });
        expect(screen.getAllByRole('option')).toHaveLength(1);
        fireEvent.change(field, { target: { value: '[hd' } });
        expect(screen.getByRole('option')).toHaveTextContent('Cars 2 [HD].srt');
    });

    it('tells a screen reader which option the arrows chose', () => {
        const onChange = jest.fn();
        render(<SearchableSelect options={files} value="Up.srt" onChange={onChange} />);
        const field = screen.getByRole('combobox');
        fireEvent.focus(field);
        fireEvent.keyDown(field, { key: 'ArrowDown' });
        expect(field).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[1].id);
        fireEvent.keyDown(field, { key: 'Enter' });
        expect(onChange).toHaveBeenCalledWith('Cars 2 [HD].srt');
        expect(field).toHaveAttribute('aria-expanded', 'false');
    });
});
