import React from 'react';
import { IntlProvider } from 'react-intl';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { getLocaleMessages } from '../../../locales/homeTranslations';
import { DictionaryService } from '../../../services/DictionaryService';
import { DictionaryImportModal } from './DictionaryImportModal';

jest.mock('../../../services/DictionaryService');

it('sends the default collection under its server name whatever the interface language', async () => {
    (DictionaryService.importDictionaryWords as jest.Mock).mockResolvedValue({ importedCount: 1, skippedCount: 0 });
    render(
        <IntlProvider locale="uk" messages={getLocaleMessages('uk')}>
            <DictionaryImportModal isOpen onClose={jest.fn()} onImportComplete={jest.fn()} />
        </IntlProvider>
    );

    expect(screen.getByLabelText('Назва добірки')).toHaveValue('Імпортовані слова');
    fireEvent.change(screen.getByLabelText(/Або вставте слова/), { target: { value: 'oak,дуб' } });
    fireEvent.click(screen.getByText('Імпортувати 1 слово'));

    await waitFor(() => expect(DictionaryService.importDictionaryWords)
        .toHaveBeenCalledWith('Imported Vocabulary', expect.any(Array)));
});

it('tells about a failed import in the interface language and keeps the words', async () => {
    (DictionaryService.importDictionaryWords as jest.Mock).mockRejectedValue(new Error('Request failed with status code 500'));
    render(
        <IntlProvider locale="uk" messages={getLocaleMessages('uk')}>
            <DictionaryImportModal isOpen onClose={jest.fn()} onImportComplete={jest.fn()} />
        </IntlProvider>
    );

    fireEvent.change(screen.getByLabelText(/Або вставте слова/), { target: { value: 'oak,дуб' } });
    fireEvent.click(screen.getByText('Імпортувати 1 слово'));

    expect(await screen.findByText('Не вдалося імпортувати слова.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Або вставте слова/)).toHaveValue('oak,дуб');
});
