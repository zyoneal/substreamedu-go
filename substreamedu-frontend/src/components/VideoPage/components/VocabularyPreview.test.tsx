import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { getLocaleMessages } from '../../../locales/homeTranslations';
import { VocabularyPreview } from './VocabularyPreview';

const items = [{ highlightedText: 'walk', status: 'review', repetitionLevel: 4 }, { highlightedText: 'home' }];
const cues = [{ text: 'We walked home.', startTimeMs: 3000 }, { text: 'We walk home.', startTimeMs: 5000 },
    { text: 'We walk home.', startTimeMs: 8000 }];

function show(words = items, lines = cues, error = false) {
    const onPlay = jest.fn();
    const onPause = jest.fn();
    const { container } = render(<IntlProvider locale="uk" messages={getLocaleMessages('uk')}>
        <VocabularyPreview items={words} cues={lines} onPlay={onPlay} onPause={onPause} error={error} />
    </IntlProvider>);
    const dialog = container.querySelector('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    fireEvent.click(screen.getByRole('button', { name: 'Лексика' }));
    expect(onPause).toHaveBeenCalledTimes(1);
    return { onPlay, dialog };
}

it('shows Ukrainian coverage and plays a phrase from its first occurrence', async () => {
    const { dialog, onPlay } = show();
    await screen.findByText('Засвоєні');
    expect(dialog).toHaveTextContent('Унікальних лем · 3');
    expect(screen.getAllByText(/33,3/)).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: /we walk home/ }));
    expect(onPlay).toHaveBeenCalledWith(5);
    expect(dialog.open).toBe(false);
});

it('does not report zero coverage for a new dictionary', async () => {
    show([]);
    await screen.findByText(/Додайте окремі слова/);
    expect(screen.queryByText(/%/)).toBeNull();
});

it('explains a missing subtitle track', async () => {
    show(items, []);
    await screen.findByText(/Завантажте англійські/);
});

it('does not interpret non-English subtitles as uncovered words', async () => {
    show(items, [{ text: 'Ми йдемо додому.', startTimeMs: 0 }]);
    await screen.findByText(/Завантажте англійські/);
});

it('distinguishes a failed request from an empty dictionary', async () => {
    show([], cues, true);
    await screen.findByText(/Не вдалося/);
});
