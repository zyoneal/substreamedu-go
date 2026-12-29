import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { DictionaryItem } from '../utils/dictionaryUtils';
import { DictionaryEditModal } from './DictionaryEditModal';

const mount = (translatedText: string) => {
    const onSave = jest.fn();
    const word = { id: 1, highlightedText: 'stem', translatedText, resourceName: 'film' } as DictionaryItem;
    render(<IntlProvider locale="en"><DictionaryEditModal word={word} isOpen onClose={jest.fn()} onSave={onSave} /></IntlProvider>);
    return onSave;
};
const save = () => screen.getByRole('button', { name: 'Save Changes' });

it('does not save a word whose translation was erased', () => {
    const onSave = mount('стебель');
    expect(save()).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Translation'), { target: { value: '  ' } });
    expect(screen.getByRole('alert')).toHaveTextContent('A word cannot be left without a translation.');
    expect(screen.getByLabelText('Translation')).toBeInvalid();
    expect(save()).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Translation'), { target: { value: 'стебло' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ translatedText: 'стебло' }));
});

it('still saves a note to a word that came without a translation', () => {
    const onSave = mount('');
    fireEvent.change(screen.getByLabelText('Personal Note / Mnemonic'), { target: { value: 'from class' } });
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ note: 'from class' }));
});

it('prevents duplicate saves and keeps the draft after a failed request', async () => {
    const onSave = mount('стебель');
    onSave.mockRejectedValueOnce(new Error('offline'));
    fireEvent.change(screen.getByLabelText('Translation'), { target: { value: 'основа' } });
    const submit = save();
    fireEvent.click(submit);
    expect(submit).toBeDisabled();
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not save/i);
    expect(screen.getByLabelText('Translation')).toHaveValue('основа');
    expect(save()).toBeEnabled();
});
