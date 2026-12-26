import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../store/AuthContext';
import { DictionaryService } from '../../services/DictionaryService';
import { getLocaleMessages } from '../../locales/homeTranslations';
import { TranslationPopover } from './TranslationPopover';
import { failureText } from './translationPopover.logic';
import { INITIAL_TRANSLATION_DATA, TranslationData } from '../VideoPage/types';


describe('TranslationPopover Component', () => {
    const defaultPosition = { x: 100, y: 150 };
    const defaultTranslationData: TranslationData = {
        ...INITIAL_TRANSLATION_DATA,
        translation: 'привет',
        definition: 'used as a greeting',
        transcription: 'həˈloʊ',
    };

    const renderPopover = (props = {}) => {
        return render(
            <IntlProvider locale="en" messages={{}}>
                <TranslationPopover
                    selectionPosition={defaultPosition}
                    isPopoverOpen={true}
                    isLoading={false}
                    isMobile={false}
                    selectedText="hello"
                    translationData={defaultTranslationData}
                    translationOptions={[]}
                    isSaving={false}
                    showSubmitButton={true}
                    onSelectOption={jest.fn()}
                    onChunkClick={jest.fn()}
                    onSaveToDict={jest.fn()}
                    onClose={jest.fn()}
                    {...props}
                />
            </IntlProvider>
        );
    };

    it('keeps rejected names out of both recommendation and chunk controls', () => {
        renderPopover({ selectedText: 'York', selectedSentence: 'New York is busy.',
            recommendedSelections: ['New York'], chunks: ['New York'] });
        expect(screen.queryByText('New York')).toBeNull();
    });

    it('is centered in a narrow window instead of leaving it at the edge', () => {
        const width = window.innerWidth;
        window.innerWidth = 390;
        try {
            renderPopover({ selectionPosition: { x: 380, y: 150 } });
            expect(document.getElementById('popover-id')).toHaveStyle({ left: '195px' });
        } finally {
            window.innerWidth = width;
        }
    });

    it('returns null if isPopoverOpen is false or selectionPosition is null', () => {
        const { container: closedContainer } = render(
            <IntlProvider locale="en" messages={{}}>
                <TranslationPopover
                    selectionPosition={defaultPosition}
                    isPopoverOpen={false}
                    isLoading={false}
                    isMobile={false}
                    selectedText="hello"
                    translation="привет"
                    onClose={jest.fn()}
                />
            </IntlProvider>
        );
        expect(closedContainer).toBeEmptyDOMElement();

        const { container: noPosContainer } = render(
            <IntlProvider locale="en" messages={{}}>
                <TranslationPopover
                    selectionPosition={null}
                    isPopoverOpen={true}
                    isLoading={false}
                    isMobile={false}
                    selectedText="hello"
                    translation="привет"
                    onClose={jest.fn()}
                />
            </IntlProvider>
        );
        expect(noPosContainer).toBeEmptyDOMElement();
    });

    it('renders with flat translation props', () => {
        render(
            <IntlProvider locale="en" messages={{}}>
                <TranslationPopover
                    selectionPosition={defaultPosition}
                    isPopoverOpen={true}
                    isLoading={false}
                    selectedText="world"
                    translation="мир"
                    transcription="wɜːrld"
                    definition="the earth or globe"
                    onClose={jest.fn()}
                />
            </IntlProvider>
        );

        expect(screen.getByText('world')).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('мир');
        expect(screen.getByText('[wɜːrld]')).toBeInTheDocument();
        expect(screen.getByText('the earth or globe')).toBeInTheDocument();
    });

    it('renders with structured translationData', () => {
        renderPopover();

        expect(screen.getByText('hello')).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('привет');
        expect(screen.getByText('[həˈloʊ]')).toBeInTheDocument();
        expect(screen.getByText('used as a greeting')).toBeInTheDocument();
    });

    it('strips redundant outer slashes and brackets from AI transcription', () => {
        renderPopover({
            selectedText: 'prattle',
            translationData: {
                ...defaultTranslationData,
                transcription: "//'prætl//",
                translation: 'болтать',
            },
        });

        expect(screen.getByText("['prætl]")).toBeInTheDocument();
        expect(screen.queryByText("[//'prætl//]")).not.toBeInTheDocument();
    });

    it('calls onSaveToDict when SAVE button is clicked', () => {
        const onSaveToDict = jest.fn();
        renderPopover({ onSaveToDict, showSubmitButton: true });

        const saveButton = screen.getByRole('button', { name: 'Save' });
        expect(saveButton).toBeInTheDocument();
        fireEvent.click(saveButton!);
        expect(onSaveToDict).toHaveBeenCalledTimes(1);
    });

    it('calls onClose when close button is clicked', () => {
        const onClose = jest.fn();
        renderPopover({ onClose });

        const closeButton = screen.getByRole('button', { name: /close translation/i });
        expect(closeButton).toBeInTheDocument();
        fireEvent.click(closeButton);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('renders admin reel button and calls onOpenReelModal', () => {
        const onOpenReelModal = jest.fn();
        renderPopover({ isAdmin: true, onOpenReelModal });

        const reelButton = screen.getByRole('button', { name: /REEL/i });
        expect(reelButton).toBeInTheDocument();
        fireEvent.click(reelButton);
        expect(onOpenReelModal).toHaveBeenCalledTimes(1);
    });

    it('shows the word on the bar while it is translated and can be closed', () => {
        const onClose = jest.fn();
        renderPopover({ isLoading: true, translationData: INITIAL_TRANSLATION_DATA, onClose });
        expect(screen.getByText('hello')).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('Translating…');
        expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
        fireEvent.click(screen.getByRole('button', { name: /close translation/i }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on Escape and leaves the page behind it alone', () => {
        const onClose = jest.fn();
        const page = jest.fn();
        window.addEventListener('keydown', page);
        renderPopover({ onClose });
        fireEvent.keyDown(document.body, { key: 'Escape' });
        window.removeEventListener('keydown', page);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(page).not.toHaveBeenCalled();
    });

    it('offers to repeat a failed translation instead of saving it', () => {
        const onChunkClick = jest.fn();
        renderPopover({ onChunkClick, translationData: { ...INITIAL_TRANSLATION_DATA, translation: 'Error fetching translation.' } });
        expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(onChunkClick).toHaveBeenCalledWith('hello');
    });

    it('leads to the subscription when the free translations are over', () => {
        renderPopover({ translationData: { ...INITIAL_TRANSLATION_DATA, translation: 'You have reached your free limit of 100 translations' } });
        expect(screen.getByRole('link', { name: 'Subscribe' })).toHaveAttribute('href', '/subscribe');
        expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    });

    it.each(['en', 'uk', 'ru', 'pl', 'es', 'de', 'pt', 'tr'] as const)('asks a guest to sign in when the translations of the day are over (%s)', locale => {
        const messages = getLocaleMessages(locale);
        render(
            <MemoryRouter>
                <IntlProvider locale={locale} messages={messages}>
                    <TranslationPopover selectionPosition={defaultPosition} isPopoverOpen isLoading={false} selectedText="hello"
                        translation={failureText({ response: { status: 429, data: { code: 'guest_quota_exceeded' } } })}
                        onSaveToDict={jest.fn()} onChunkClick={jest.fn()} onClose={jest.fn()} />
                </IntlProvider>
            </MemoryRouter>,
        );
        expect(screen.getByRole('alert')).toHaveTextContent(messages['popup.guestLimit']);
        expect(screen.getByRole('link', { name: messages['popup.signIn'] })).toHaveAttribute('href', '/login');
        [messages['popup.retry'], messages['selection.save']].forEach(name => expect(screen.queryByRole('button', { name })).toBeNull());
    });

    it('returns to the first translation after another meaning', () => {
        function Page() {
            const [translation, setTranslation] = React.useState('бежать');
            return <TranslationPopover selectionPosition={defaultPosition} isPopoverOpen isLoading={false} selectedText="run"
                translation={translation} otherMeanings={['управлять (бизнесом)']} onSelectMeaning={setTranslation} onClose={jest.fn()} />;
        }
        render(<IntlProvider locale="en" messages={{}}><Page /></IntlProvider>);
        fireEvent.click(screen.getByRole('button', { name: 'управлять' }));
        expect(screen.getByRole('button', { name: 'управлять' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('status')).toHaveTextContent('управлять');
        fireEvent.click(screen.getByRole('button', { name: 'бежать' }));
        expect(screen.getByRole('status')).toHaveTextContent('бежать');
    });

    describe('when the page closes it', () => {
        const page = (props: object) => (
            <IntlProvider locale="en" messages={{}}>
                <TranslationPopover selectionPosition={defaultPosition} isPopoverOpen isLoading={false} selectedText="hello" translation="привет"
                    onSaveToDict={jest.fn()} onClose={jest.fn()} {...props} />
            </IntlProvider>
        );
        const closed = { isPopoverOpen: false, selectionPosition: null, selectedText: null, translation: null };

        it('says that the word is saved', () => {
            const { rerender } = render(page({ isSaving: true }));
            rerender(page(closed));
            expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
        });

        it('says so when the browser paints the end of saving before the page closes it', () => {
            const { rerender } = render(page({ isSaving: true }));
            rerender(page({ isSaving: false }));
            rerender(page(closed));
            expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
        });

        it('says nothing if it is closed long after a failed save', () => {
            const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
            const { rerender } = render(page({ isSaving: true }));
            rerender(page({ isSaving: false }));
            now.mockReturnValue(3000);
            rerender(page(closed));
            expect(screen.queryByRole('button', { name: 'Saved' })).toBeNull();
            now.mockRestore();
        });

        it('says nothing if the visitor left before the answer', () => {
            const { rerender } = render(page({ isSaving: true }));
            fireEvent.mouseDown(document.body);
            rerender(page(closed));
            expect(screen.queryByRole('button', { name: 'Saved' })).toBeNull();
        });
    });

    it('shows synonyms, collocations, an example and contexts', () => {
        renderPopover({ translationData: { ...defaultTranslationData, synonyms: ['hi', 'hey'], collocations: ['say hello'],
            examples: ['She said hello.'], typicalContexts: ['Daily life'] } });
        ['hi, hey', 'say hello', 'She said hello.', 'Daily life'].forEach(text => expect(screen.getByText(text)).toBeInTheDocument());
    });
});

it('shows history only for a selection with saved encounters', async () => {
    const fetch = jest.spyOn(DictionaryService, 'fetchEncounters').mockResolvedValueOnce([]).mockResolvedValueOnce([
        { source: 'Film', createdAt: '2026-05-02T00:00:00Z', context: 'I put up with rain.', translation: 'терплю' },
        { source: 'Book', createdAt: '2026-03-01T00:00:00Z', context: 'Put up with it.', translation: 'смирись' },
    ]);
    const saved = jest.fn();
    function Example() {
        const [term, setTerm] = React.useState('put');
        return <TranslationPopover selectionPosition={{ x: 120, y: 250 }} isPopoverOpen isLoading={false}
            selectedText={term} selectedSentence="We put up with this." translation={term === 'put' ? 'класть' : 'терпеть'}
            onChunkClick={setTerm} onSaveToDict={() => saved(term)} onClose={jest.fn()} />;
    }
    try {
        render(<IntlProvider locale="ru" messages={getLocaleMessages('ru')}>
            <AuthContext.Provider value={{ isLoggedIn: true, authorities: [], setAuthorities: jest.fn(), setIsLoggedIn: jest.fn() }}>
                <Example />
            </AuthContext.Provider>
        </IntlProvider>);
        expect(screen.queryByRole('button', { name: /История сохранений/ })).toBeNull();
        await act(async () => { await fetch.mock.results[0].value; });
        expect(screen.queryByRole('button', { name: /История сохранений/ })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'put up with' }));
        expect(screen.getByRole('button', { name: 'put up with' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.queryByRole('button', { name: /История сохранений/ })).toBeNull();
        fireEvent.click(await screen.findByRole('button', { name: /История сохранений/ }));
        await waitFor(() => expect(screen.getByText('I put up with rain.')).toBeVisible());
        expect(screen.getByText('Put up with it.')).toBeVisible();
        expect(screen.getByText(/Film/)).toHaveTextContent('02.05.2026');
        expect(fetch).toHaveBeenCalledWith('put up with');
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(saved).toHaveBeenCalledWith('put up with');
        fetch.mockRejectedValueOnce(new Error('offline'));
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'put' })); });
        expect(screen.queryByRole('button', { name: /История сохранений/ })).toBeNull();
        expect(screen.queryByText('I put up with rain.')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(saved).toHaveBeenLastCalledWith('put');
    } finally { fetch.mockRestore(); }
});
