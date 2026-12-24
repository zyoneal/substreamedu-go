import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { AuthContext } from '../../store/AuthContext';
import { DictionaryService } from '../../services/DictionaryService';
import { getLocaleMessages } from '../../locales/homeTranslations';
import { TranslationPopover } from './TranslationPopover';
import { INITIAL_TRANSLATION_DATA, TranslationData } from '../VideoPage/types';

jest.mock('lucide-react/dist/esm/icons/x', () => () => <span data-testid="icon-x" />);
jest.mock('lucide-react/dist/esm/icons/smartphone', () => () => <span data-testid="icon-smartphone" />);
jest.mock('lucide-react/dist/esm/icons/lightbulb', () => () => <span data-testid="icon-lightbulb" />);
jest.mock('lucide-react/dist/esm/icons/book-open', () => () => <span data-testid="icon-book-open" />);
jest.mock('lucide-react/dist/esm/icons/layers', () => () => <span data-testid="icon-layers" />);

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
        expect(screen.getByText('мир')).toBeInTheDocument();
        expect(screen.getByText('[wɜːrld]')).toBeInTheDocument();
        expect(screen.getByText('the earth or globe')).toBeInTheDocument();
    });

    it('renders with structured translationData', () => {
        renderPopover();

        expect(screen.getByText('hello')).toBeInTheDocument();
        expect(screen.getByText('привет')).toBeInTheDocument();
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

        const saveButton = screen.getByText('SAVE').closest('button');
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

    it('keeps action buttons pinned outside the scrollable popoverContent container', () => {
        renderPopover({
            selectionPosition: { x: 100, y: 150, maxHeight: 320, isConstrained: true },
            showSubmitButton: true,
            translationData: {
                ...defaultTranslationData,
                chunks: ['welcome back to', 'welcome back everyone'],
                typicalContexts: ['YouTube videos', 'podcasts', 'casual greetings'],
            },
            translationOptions: [
                { text: 'С возвращением', source: 'contextual' },
                { text: 'Добро пожаловать обратно', source: 'also' },
            ],
        });

        const popoverEl = document.getElementById('popover-id');
        expect(popoverEl).not.toBeNull();

        const contentEl = popoverEl!.querySelector('.popoverContent');
        const actionsEl = popoverEl!.querySelector('.popoverActions');
        const saveButton = screen.getByText('SAVE').closest('button');
        const closeButton = screen.getByRole('button', { name: /close translation/i });

        expect(contentEl).not.toBeNull();
        expect(actionsEl).not.toBeNull();
        expect(actionsEl!.parentElement).toBe(popoverEl);
        expect(contentEl!.contains(actionsEl)).toBe(false);
        expect(actionsEl!.contains(saveButton)).toBe(true);
        expect(actionsEl!.contains(closeButton)).toBe(true);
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
        fireEvent.click(screen.getByText('Сохранить'));
        expect(saved).toHaveBeenCalledWith('put up with');
        fetch.mockRejectedValueOnce(new Error('offline'));
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'put' })); });
        expect(screen.queryByRole('button', { name: /История сохранений/ })).toBeNull();
        expect(screen.queryByText('I put up with rain.')).toBeNull();
        fireEvent.click(screen.getByText('Сохранить'));
        expect(saved).toHaveBeenLastCalledWith('put');
    } finally { fetch.mockRestore(); }
});
