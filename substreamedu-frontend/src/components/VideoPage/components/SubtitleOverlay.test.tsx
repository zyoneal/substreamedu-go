import React from 'react';
import { act, screen, fireEvent } from '@testing-library/react';
import { render } from '../../../testUtils/intl';
import { SubtitleOverlay, SubtitleOverlayProps } from './SubtitleOverlay';
import { DetectedGrammarPoint } from '../../../utils/grammarDetector';

jest.mock('../../../services/AnalyticsService', () => ({
    AnalyticsService: { trackOnboardingHintShown: jest.fn() },
}));

jest.mock('lucide-react/dist/esm/icons/sparkles', () => () => <span data-testid="icon-sparkles" />);

describe('SubtitleOverlay Component', () => {
    const mockGrammarPoint: DetectedGrammarPoint = {
        tag: 'past_simple',
        name: 'Past Simple',
        shortLabel: 'Past Simple',
        cefrLevel: 'B1',
        formula: 'Subject + V2/ed',
        explanation: 'Used for completed actions in the past.',
        nativeExplanation: 'Используется для завершенных действий в прошлом.',
        matchedText: 'went',
        matchIndex: 2,
        matchLength: 4,
        miniQuiz: {
            question: 'What is the past simple of go?',
            options: ['goed', 'went', 'gone', 'going'],
            answer: 'went',
            hint: 'Irregular verb',
            explanation: 'Go is irregular: go -> went -> gone',
        },
    };

    const defaultProps: SubtitleOverlayProps = {
        isFullscreen: false,
        showSubtitles: true,
        currentSubtitle: 'I went to the store yesterday.',
        isLoadingSubtitles: false,
        hasNoSubtitlesForVideo: false,
        activeGrammarPoint: null,
        blurSubtitles: true,
        isMobile: false,
        isPopoverOpen: false,
        isLoadingTranslation: false,
        onTextSelection: jest.fn(),
        onExploreGrammar: jest.fn(),
        onPauseVideo: jest.fn(),
        onPlayVideo: jest.fn(),
        renderedSubtitle: <span>I went to the store yesterday.</span>,
    };

    it('shows a server message about subtitles in the interface language and keeps unknown ones', () => {
        const props = { ...defaultProps, currentSubtitle: null, subtitleLoadStatus: 'no_track' as const };
        const { rerender } = render(<SubtitleOverlay {...props} subtitleLoadMessage="No subtitles found for this video." />, 'uk');
        expect(screen.getByText('До цього відео немає субтитрів.')).toBeInTheDocument();

        rerender(<SubtitleOverlay {...props} subtitleLoadMessage="Captions quota 42" />);
        expect(screen.getByText('Captions quota 42')).toBeInTheDocument();
    });

    it('renders renderedSubtitle content when subtitles are loaded', () => {
        render(<SubtitleOverlay {...defaultProps} />);
        expect(screen.getByText('I went to the store yesterday.')).toBeInTheDocument();
    });

    it('renders loading indicator when isLoadingSubtitles is true', () => {
        render(<SubtitleOverlay {...defaultProps} isLoadingSubtitles={true} />);
        expect(screen.getByText(/loading subtitles.../i)).toBeInTheDocument();
    });

    it('renders empty message when hasNoSubtitlesForVideo is true', () => {
        render(<SubtitleOverlay {...defaultProps} hasNoSubtitlesForVideo={true} />);
        expect(screen.getByText(/no subtitles found for this video/i)).toBeInTheDocument();
    });

    it('renders demo animation when isOnboardingMode or showOnboardingPointer is true', () => {
        render(<SubtitleOverlay {...defaultProps} isOnboardingMode={true} />);
        expect(screen.getByTestId('selection-demo-overlay')).toBeInTheDocument();
    });

    it('renders grammar badge and triggers onExploreGrammar', () => {
        const onExploreGrammar = jest.fn();
        const onPauseVideo = jest.fn();

        render(
            <SubtitleOverlay
                {...defaultProps}
                activeGrammarPoint={mockGrammarPoint}
                onExploreGrammar={onExploreGrammar}
                onPauseVideo={onPauseVideo}
            />
        );

        expect(screen.getByText('Past Simple')).toBeInTheDocument();
        expect(screen.getByText('B1')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /explore grammar/i }));
        expect(onPauseVideo).toHaveBeenCalled();
        expect(onExploreGrammar).toHaveBeenCalledWith(mockGrammarPoint, 'I went to the store yesterday.');
    });

    it('pauses on touch, selects across highlighted words in reverse and cancels without a lookup', () => {
        const lookup = jest.fn();
        const pause = jest.fn();
        const original = Range.prototype.getClientRects;
        const positions: Record<string, number> = {I: 5, love: 40, movies: 100};
        Range.prototype.getClientRects = function () {
            const left = positions[this.toString()];
            return [{left, right:left+10, top:0, bottom:20}] as unknown as DOMRectList;
        };
        try {
            const {container} = render(<SubtitleOverlay {...defaultProps} isMobile blurSubtitles={false}
                onPauseVideo={pause} onTouchSelection={lookup} renderedSubtitle={<span>I <b>love</b><br/>movies</span>}/>);
            const line = container.querySelector('p')!;
            line.setPointerCapture = jest.fn();
            const touch = (type:string, x:number) => fireEvent(line, Object.assign(
                new MouseEvent(type, {bubbles:true, clientX:x, clientY:10}),
                {pointerId:1, pointerType:'touch', isPrimary:true}));
            touch('pointerdown', 103);
            expect(pause).toHaveBeenCalledTimes(1);
            touch('pointermove', 43);
            touch('pointerup', 43);
            expect(lookup).toHaveBeenCalledWith('love movies', expect.any(Range));
            touch('pointerdown', 6);
            touch('pointerup', 6);
            expect(lookup).toHaveBeenLastCalledWith('I', expect.any(Range));
            touch('pointerdown', 103);
            touch('pointercancel', 103);
            touch('pointerup', 103);
            expect(lookup).toHaveBeenCalledTimes(2);
        } finally {
            Range.prototype.getClientRects = original;
        }
    });

    it('triggers onTextSelection on mouseUp', () => {
        const onTextSelection = jest.fn();
        render(<SubtitleOverlay {...defaultProps} onTextSelection={onTextSelection} />);

        const container = screen.getByText('I went to the store yesterday.').closest('.currentSubtitleContainer');
        expect(container).toBeInTheDocument();
        fireEvent.mouseUp(container!);
        expect(onTextSelection).toHaveBeenCalled();
    });

    it('applies isBlurred class by default and removes it when blurSubtitles is false', () => {
        const { rerender } = render(<SubtitleOverlay {...defaultProps} blurSubtitles={true} />);
        const paragraph = screen.getByText('I went to the store yesterday.').closest('p');
        expect(paragraph).toHaveClass('isBlurred');

        rerender(<SubtitleOverlay {...defaultProps} blurSubtitles={false} />);
        expect(paragraph).not.toHaveClass('isBlurred');
    });

    it('applies fullscreenSubtitles class when isFullscreen is true', () => {
        const { container } = render(<SubtitleOverlay {...defaultProps} isFullscreen={true} />);
        const wrapper = container.querySelector('.fullscreenSubtitles');
        expect(wrapper).toBeInTheDocument();
    });

    it('remounts subtitle paragraph on currentSubtitle change to trigger entrance animation', () => {
        const { rerender } = render(<SubtitleOverlay {...defaultProps} currentSubtitle="First sentence." renderedSubtitle={<span>First sentence.</span>} />);
        const firstP = screen.getByText('First sentence.').closest('p');
        expect(firstP).toBeInTheDocument();

        rerender(<SubtitleOverlay {...defaultProps} currentSubtitle="Second sentence." renderedSubtitle={<span>Second sentence.</span>} />);
        const secondP = screen.getByText('Second sentence.').closest('p');
        expect(secondP).toBeInTheDocument();
        expect(secondP).not.toBe(firstP);
    });

    it('reveals blurred subtitles on touch interaction (Ghost-to-Ink reveal)', () => {
        render(<SubtitleOverlay {...defaultProps} blurSubtitles={true} isMobile={true} />);
        const paragraph = screen.getByText('I went to the store yesterday.').closest('p');
        expect(paragraph).toHaveClass('isBlurred');
        expect(paragraph).not.toHaveClass('isRevealed');

        fireEvent.touchStart(paragraph!);
        expect(paragraph).toHaveClass('isRevealed');
    });

    it('shows Retry action for transient_error and invokes onRetrySubtitles', () => {
        const onRetry = jest.fn();
        render(
            <SubtitleOverlay
                {...defaultProps}
                currentSubtitle={null}
                subtitleLoadStatus="transient_error"
                subtitleLoadMessage="Temporarily unable to load subtitles."
                onRetrySubtitles={onRetry}
            />,
        );

        expect(screen.getByText(/Temporarily unable to load subtitles/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('shows Upload SRT/VTT action for no_track and invokes onUploadSubtitles', () => {
        const onUpload = jest.fn();
        render(
            <SubtitleOverlay
                {...defaultProps}
                currentSubtitle={null}
                subtitleLoadStatus="no_track"
                onUploadSubtitles={onUpload}
            />,
        );

        expect(screen.getByText(/No subtitles found for this video/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Upload SRT\/VTT/i }));
        expect(onUpload).toHaveBeenCalledTimes(1);
    });

    it('shows Upload SRT/VTT and Retry actions for processing_error', () => {
        const onUpload = jest.fn();
        const onRetry = jest.fn();
        render(
            <SubtitleOverlay
                {...defaultProps}
                currentSubtitle={null}
                subtitleLoadStatus="processing_error"
                onUploadSubtitles={onUpload}
                onRetrySubtitles={onRetry}
            />,
        );

        expect(screen.getByText(/could not be processed/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Upload SRT\/VTT/i }));
        fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
        expect(onUpload).toHaveBeenCalledTimes(1);
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    describe('as the bar of the room', () => {
        const bar = { text: 'I went to the store yesterday.', size: 24, back: 'Учора я ходив до крамниці.', turned: false };
        const face = (container: HTMLElement) => container.querySelector('[data-face]')!;
        beforeEach(() => jest.useFakeTimers());
        afterEach(() => jest.useRealTimers());

        it('shows a hidden phrase to a moving mouse and lets the video go on afterwards', () => {
            const onPauseVideo = jest.fn();
            const onPlayVideo = jest.fn();
            const { container } = render(<SubtitleOverlay {...defaultProps} bar={bar} onPauseVideo={onPauseVideo} onPlayVideo={onPlayVideo} />);
            expect(face(container)).toHaveAttribute('data-face', 'hidden');
            const words = container.querySelector('.hidden > div')!;

            // The mouse only crosses the bar, or the bar appears under it.
            fireEvent.mouseEnter(words);
            fireEvent.mouseMove(words);
            fireEvent.mouseLeave(face(container));
            act(() => { jest.advanceTimersByTime(500); });
            expect(onPauseVideo).not.toHaveBeenCalled();

            fireEvent.mouseMove(words);
            act(() => { jest.advanceTimersByTime(60); });
            fireEvent.mouseMove(words);
            act(() => { jest.advanceTimersByTime(60); });
            expect(onPauseVideo).toHaveBeenCalledTimes(1);
            expect(face(container)).toHaveAttribute('data-face', 'front');
            fireEvent.mouseLeave(face(container));
            expect(onPlayVideo).toHaveBeenCalledTimes(1);
            expect(face(container)).toHaveAttribute('data-face', 'hidden');
        });

        it('lets the video go on when the translation is closed away from the phrase', () => {
            const onPlayVideo = jest.fn();
            const props = { ...defaultProps, bar, onPlayVideo };
            const { container, rerender } = render(<SubtitleOverlay {...props} isPopoverOpen />);
            fireEvent.mouseLeave(face(container));
            expect(onPlayVideo).not.toHaveBeenCalled();
            rerender(<SubtitleOverlay {...props} />);
            expect(onPlayVideo).toHaveBeenCalledTimes(1);
        });

        it('turns to the translation, leaves without subtitles and keeps its messages', () => {
            const { container, rerender } = render(<SubtitleOverlay {...defaultProps} bar={{ ...bar, turned: true }} />);
            expect(face(container)).toHaveAttribute('data-face', 'back');
            expect(screen.getByText('Учора я ходив до крамниці.')).toBeInTheDocument();
            rerender(<SubtitleOverlay {...defaultProps} bar={bar} showSubtitles={false} />);
            expect(face(container)).toHaveAttribute('data-off', 'true');
            rerender(<SubtitleOverlay {...defaultProps} bar={bar} hasNoSubtitlesForVideo currentSubtitle={null} />);
            expect(face(container)).toHaveAttribute('data-face', 'front');
            expect(screen.getByText(/no subtitles found for this video/i)).toBeInTheDocument();
        });
    });
});
