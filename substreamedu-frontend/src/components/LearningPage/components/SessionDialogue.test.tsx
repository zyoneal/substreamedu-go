import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { getLocaleMessages } from '../../../locales/homeTranslations';
import { DictionaryService } from '../../../services/DictionaryService';
import { SessionDialogue } from './SessionDialogue';

jest.mock('../../../services/DictionaryService', () => ({
    DictionaryService: { evaluateSentencePair: jest.fn() },
}));
const evaluate = DictionaryService.evaluateSentencePair as jest.Mock;
const words = [
    { word: 'give up', translation: 'здатися', definition: '', context: 'Nobody wanted to give up.' },
    { word: 'try', translation: 'спробувати', definition: '', context: '' },
];
function start(items = words) {
    const exit = jest.fn();
    render(<IntlProvider locale="uk" messages={getLocaleMessages('uk')}>
        <SessionDialogue words={items} language="en" onExit={exit} />
    </IntlProvider>);
    return exit;
}
/** What is on the sides of the bars that face the reader. */
const visibleText = () => {
    const page = document.body.cloneNode(true) as HTMLElement;
    page.querySelectorAll('[data-front="false"]').forEach(side => side.remove());
    return page.textContent;
};
const input = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
beforeEach(() => evaluate.mockReset());

it('uses the session context, hides the model for independent writing and returns to the summary', async () => {
    evaluate.mockResolvedValueOnce({ feedback: 'Влучно.', partner_reply: 'That took courage!', is_correct: true })
        .mockResolvedValueOnce({ feedback: 'Зверніть увагу на час.', improved_version: 'They gave up.', is_correct: false });
    const exit = start();
    input("We didn't give up.");
    click('Відповісти');
    await screen.findByText('That took courage!');
    expect(evaluate).toHaveBeenCalledWith([{ word: 'give up', meaning: 'здатися', context: words[0].context }],
        "We didn't give up.", 'en', 'uk', expect.objectContaining({ practiceStep: 'dialogue', partnerLine: 'What happened next?' }));
    click('Власне речення');
    expect(screen.queryByText('That took courage!')).toBeNull();
    expect(visibleText()).not.toContain('give up');
    input("We didn't give up.");
    expect(screen.getByRole('button', { name: 'Перевірити' })).toBeDisabled();
    click('Показати слово');
    expect(screen.getByText('give up')).toBeVisible();
    input('They give up yesterday.');
    click('Перевірити');
    await screen.findByText('They gave up.');
    expect(evaluate.mock.calls[1][4]).toEqual({ practiceStep: 'independent' });
    click('Виправити');
    expect(screen.getByRole('textbox')).toHaveValue('They give up yesterday.');
    click('До підсумків');
    expect(exit).toHaveBeenCalledTimes(1);
});

it('retains the draft without marking it correct on outage and prevents duplicate submissions', async () => {
    let fail!: () => void;
    evaluate.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    start();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    input('I had to try.');
    click('Відповісти');
    expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(evaluate).toHaveBeenCalledTimes(1);
    fail();
    await screen.findByRole('alert');
    expect(screen.getByRole('textbox')).toHaveValue('I had to try.');
    evaluate.mockResolvedValueOnce({ feedback: 'Гаразд.', partner_reply: 'Good idea!', is_correct: true });
    click('Відповісти');
    await screen.findByText('Good idea!');
});

it('hides a definition that contains the answer during recall', async () => {
    evaluate.mockResolvedValueOnce({ feedback: 'Так.', partner_reply: 'Really?', is_correct: true });
    start([{ ...words[0], translation: '', definition: 'Give up — stop trying.' }]);
    input('I will never give up.');
    click('Відповісти');
    await screen.findByText('Really?');
    click('Власне речення');
    expect(visibleText()).not.toMatch(/give up/i);
});
