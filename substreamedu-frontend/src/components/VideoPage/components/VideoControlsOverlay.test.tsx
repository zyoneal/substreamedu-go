import React from 'react';
import { screen, fireEvent, within } from '@testing-library/react';
import { render } from '../../../testUtils/intl';
import { VideoControlsOverlay, VideoControlsOverlayProps } from './VideoControlsOverlay';

jest.mock('lucide-react/dist/esm/icons/sparkles', () => () => <span data-testid="icon-sparkles" />);
jest.mock('lucide-react/dist/esm/icons/graduation-cap', () => () => <span data-testid="icon-graduation-cap" />);
jest.mock('lucide-react/dist/esm/icons/eye', () => () => <span data-testid="icon-eye" />);
jest.mock('lucide-react/dist/esm/icons/eye-off', () => () => <span data-testid="icon-eye-off" />);
jest.mock('lucide-react/dist/esm/icons/rotate-ccw', () => () => <span data-testid="icon-rotate-ccw" />);
jest.mock('lucide-react/dist/esm/icons/volume-1', () => () => <span data-testid="icon-volume-1" />);
jest.mock('lucide-react/dist/esm/icons/volume-2', () => () => <span data-testid="icon-volume-2" />);
jest.mock('lucide-react/dist/esm/icons/volume-x', () => () => <span data-testid="icon-volume-x" />);
jest.mock('lucide-react/dist/esm/icons/maximize', () => () => <span data-testid="icon-maximize" />);
jest.mock('lucide-react/dist/esm/icons/minimize', () => () => <span data-testid="icon-minimize" />);
jest.mock('lucide-react/dist/esm/icons/play', () => () => <span data-testid="icon-play" />);
jest.mock('lucide-react/dist/esm/icons/pause', () => () => <span data-testid="icon-pause" />);

describe('VideoControlsOverlay Component', () => {
    const defaultProps: VideoControlsOverlayProps = {
        showControls: true,
        isPlaying: false,
        currentTime: 75, // 1:15
        duration: 300, // 5:00
        progress: 25,
        volume: 0.8,
        isMuted: false,
        isFullscreen: false,
        isMobile: false,
        showSubtitles: true,
        blurSubtitles: true,
        delay: 0,
        onVideoClick: jest.fn(),
        onTogglePlayPause: jest.fn(),
        onOpenGrammarIndex: jest.fn(),
        onOpenLessonStudio: jest.fn(),
        onToggleSubtitles: jest.fn(),
        onToggleBlur: jest.fn(),
        onDelayChange: jest.fn(),
        onRepeatCurrentSubtitle: jest.fn(),
        onToggleMute: jest.fn(),
        onVolumeChange: jest.fn(),
        onSeek: jest.fn(),
        onTouchSeek: jest.fn(),
        onToggleFullscreen: jest.fn(),
    };

    it('names the player controls in the interface language', () => {
        render(<VideoControlsOverlay {...defaultProps} />, 'ru');
        expect(screen.getByRole('button', { name: 'Включить' })).toHaveAttribute('data-tip', 'Включить (пробел)');
        expect(screen.getByRole('switch', { name: 'Размытие субтитров' })).toBeInTheDocument();
        expect(screen.getByRole('slider', { name: 'Перемотка видео' })).toBeInTheDocument();
    });

    it('renders time, icons, and progress correctly', () => {
        render(<VideoControlsOverlay {...defaultProps} />);

        expect(screen.getByText('1:15')).toBeInTheDocument();
        expect(screen.getByText('5:00')).toBeInTheDocument();
        expect(screen.getByTestId('icon-sparkles')).toBeInTheDocument();
        expect(screen.getByTestId('icon-graduation-cap')).toBeInTheDocument();
        expect(screen.getByTestId('icon-eye-off')).toBeInTheDocument();
        expect(screen.getByTestId('icon-volume-2')).toBeInTheDocument();
        expect(screen.getByTestId('icon-maximize')).toBeInTheDocument();
        expect(screen.getByTestId('icon-play')).toBeInTheDocument();
    });

    it('triggers action callbacks when clicking buttons', () => {
        const onOpenGrammarIndex = jest.fn();
        const onOpenLessonStudio = jest.fn();
        const onToggleSubtitles = jest.fn();
        const onToggleBlur = jest.fn();
        const onRepeatCurrentSubtitle = jest.fn();
        const onToggleMute = jest.fn();
        const onToggleFullscreen = jest.fn();
        const onTogglePlayPause = jest.fn();

        render(
            <VideoControlsOverlay
                {...defaultProps}
                onOpenGrammarIndex={onOpenGrammarIndex}
                onOpenLessonStudio={onOpenLessonStudio}
                onToggleSubtitles={onToggleSubtitles}
                onToggleBlur={onToggleBlur}
                onRepeatCurrentSubtitle={onRepeatCurrentSubtitle}
                onToggleMute={onToggleMute}
                onToggleFullscreen={onToggleFullscreen}
                onTogglePlayPause={onTogglePlayPause}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /play/i }));
        expect(onTogglePlayPause).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: /grammar in this video/i }));
        expect(onOpenGrammarIndex).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: /teacher studio/i }));
        expect(onOpenLessonStudio).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: /hide subtitles/i }));
        expect(onToggleSubtitles).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('switch', { name: /toggle blur subtitles/i }));
        expect(onToggleBlur).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: /repeat subtitle 3 times/i }));
        expect(onRepeatCurrentSubtitle).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: /enter fullscreen/i }));
        expect(onToggleFullscreen).toHaveBeenCalledTimes(1);
    });

    it('renders 2x Gap toggle switch with aria-checked and fires callback', () => {
        const onToggleSkipSilence = jest.fn();

        render(
            <VideoControlsOverlay
                {...defaultProps}
                skipSilence={true}
                onToggleSkipSilence={onToggleSkipSilence}
            />
        );

        const skipSilenceSwitch = screen.getByRole('switch', { name: /toggle 2x speed during silent gaps/i });
        const repeatBtn = screen.getByRole('button', { name: /repeat subtitle 3 times/i });
        expect(skipSilenceSwitch).toHaveAttribute('aria-checked', 'true');
        expect(
            skipSilenceSwitch.compareDocumentPosition(repeatBtn) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();

        fireEvent.click(skipSilenceSwitch);
        expect(onToggleSkipSilence).toHaveBeenCalledTimes(1);
    });

    it('renders Pause icon when isPlaying is true and Play icon when false', () => {
        const { rerender } = render(<VideoControlsOverlay {...defaultProps} isPlaying={false} />);
        expect(screen.getByTestId('icon-play')).toBeInTheDocument();
        expect(screen.queryByTestId('icon-pause')).not.toBeInTheDocument();

        rerender(<VideoControlsOverlay {...defaultProps} isPlaying={true} />);
        expect(screen.getByTestId('icon-pause')).toBeInTheDocument();
        expect(screen.queryByTestId('icon-play')).not.toBeInTheDocument();
    });

    it('triggers delay toggle switch correctly between 0s and -2s', () => {
        const onDelayChange = jest.fn();
        const { rerender } = render(
            <VideoControlsOverlay {...defaultProps} delay={0} onDelayChange={onDelayChange} />
        );

        const delaySwitch = screen.getByRole('switch', { name: /toggle subtitle delay/i });
        expect(delaySwitch).toHaveTextContent('Delay');
        expect(delaySwitch).toHaveAttribute('aria-checked', 'false');
        fireEvent.click(delaySwitch);
        expect(onDelayChange).toHaveBeenCalledWith(-2);

        rerender(
            <VideoControlsOverlay {...defaultProps} delay={-2} onDelayChange={onDelayChange} />
        );
        expect(delaySwitch).toHaveTextContent('-2s');
        expect(delaySwitch).toHaveAttribute('aria-checked', 'true');
        fireEvent.click(delaySwitch);
        expect(onDelayChange).toHaveBeenCalledWith(0);
    });

    it('hides desktop-only controls on mobile viewports', () => {
        render(<VideoControlsOverlay {...defaultProps} isMobile={true} />);

        expect(screen.queryByTestId('icon-graduation-cap')).not.toBeInTheDocument();
        expect(screen.queryByLabelText(/volume slider/i)).not.toBeInTheDocument();
    });

    it('handles seek and volume events when opening upward volume popup', () => {
        const onSeek = jest.fn();
        const onVolumeChange = jest.fn();

        render(
            <VideoControlsOverlay
                {...defaultProps}
                onSeek={onSeek}
                onVolumeChange={onVolumeChange}
            />
        );

        // Volume slider is hidden by default inside the upward popup
        expect(screen.queryByLabelText(/volume slider/i)).not.toBeInTheDocument();

        // Click sound icon to open upward volume popup
        const volumeBtn = screen.getByRole('button', { name: /volume/i });
        fireEvent.click(volumeBtn);

        const volumeSlider = screen.getByLabelText(/volume slider/i);
        expect(volumeSlider).toBeInTheDocument();
        fireEvent.change(volumeSlider, { target: { value: '0.4' } });
        expect(onVolumeChange).toHaveBeenCalled();

        const seekBar = volumeSlider.closest('.bottomControls')!.querySelector('.seekBarWrapper');
        expect(seekBar).toBeInTheDocument();
        fireEvent.click(seekBar!);
        expect(onSeek).toHaveBeenCalledTimes(1);
    });

    it('toggles vertical volume popup on sound icon click, closes on Escape, and allows muting', () => {
        const onToggleMute = jest.fn();
        render(<VideoControlsOverlay {...defaultProps} onToggleMute={onToggleMute} />);

        const volumeBtn = screen.getByRole('button', { name: /volume/i });
        // Initially closed
        expect(screen.queryByLabelText(/volume slider/i)).not.toBeInTheDocument();

        // Click to open
        fireEvent.click(volumeBtn);
        expect(screen.getByLabelText(/volume slider/i)).toBeInTheDocument();
        expect(screen.getByText('80%')).toBeInTheDocument();

        // Click mute button inside popup
        const miniMuteBtn = screen.getByRole('button', { name: /mute/i });
        fireEvent.click(miniMuteBtn);
        expect(onToggleMute).toHaveBeenCalled();

        // Close on Escape
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByLabelText(/volume slider/i)).not.toBeInTheDocument();
    });

    it('renders Blur toggle switch with checked state when blurSubtitles is true and unchecked when false', () => {
        const { rerender } = render(<VideoControlsOverlay {...defaultProps} blurSubtitles={true} />);
        const blurSwitch = screen.getByRole('switch', { name: /toggle blur subtitles/i });
        expect(blurSwitch).toHaveAttribute('aria-checked', 'true');
        expect(blurSwitch).toHaveClass('checked');

        rerender(<VideoControlsOverlay {...defaultProps} blurSubtitles={false} />);
        expect(blurSwitch).toHaveAttribute('aria-checked', 'false');
        expect(blurSwitch).not.toHaveClass('checked');
    });

    it('hides all top controls during onboarding when hideTopControls is true', () => {
        render(<VideoControlsOverlay {...defaultProps} hideTopControls={true} />);
        expect(screen.queryByTestId('icon-sparkles')).not.toBeInTheDocument();
        expect(screen.queryByTestId('icon-graduation-cap')).not.toBeInTheDocument();
        expect(screen.queryByRole('switch', { name: /toggle blur subtitles/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /repeat subtitle 3 times/i })).not.toBeInTheDocument();
        // Bottom controls like play button should still be present
        expect(screen.getByTestId('icon-play')).toBeInTheDocument();
    });

    it('performs 1:1 direct manipulation scrubbing with pointer events and shows floating time badge', () => {
        const onSeekTo = jest.fn();
        render(<VideoControlsOverlay {...defaultProps} duration={200} onSeekTo={onSeekTo} />);

        const seekBarWrapper = document.querySelector('[class*="seekBarWrapper"]') as HTMLElement;
        expect(seekBarWrapper).toBeInTheDocument();

        // Mock bounding client rect: width 200px, left 0
        jest.spyOn(seekBarWrapper, 'getBoundingClientRect').mockReturnValue({
            left: 0,
            top: 0,
            right: 200,
            bottom: 32,
            width: 200,
            height: 32,
            x: 0,
            y: 0,
            toJSON: () => { },
        });

        // 1. Pointer Down at 50px (25% -> 50s)
        const downEvent = new MouseEvent('pointerdown', { bubbles: true, clientX: 50 });
        fireEvent(seekBarWrapper, downEvent);
        expect(seekBarWrapper).toHaveClass('scrubbing');

        // Floating badge appears showing "0:50"
        const badge = document.querySelector('[class*="scrubBadge"]');
        expect(badge).toBeInTheDocument();
        expect(badge).toHaveTextContent('0:50');

        // 2. Pointer Move to 100px (50% -> 100s = 1:40)
        const moveEvent = new MouseEvent('pointermove', { bubbles: true, clientX: 100 });
        fireEvent(seekBarWrapper, moveEvent);
        expect(badge).toHaveTextContent('1:40');

        // 3. Pointer Up commits seekTo(100)
        const upEvent = new MouseEvent('pointerup', { bubbles: true, clientX: 100 });
        fireEvent(seekBarWrapper, upEvent);
        expect(seekBarWrapper).not.toHaveClass('scrubbing');
        expect(onSeekTo).toHaveBeenCalledWith(100);
    });

    it('exposes aria-checked state on Blur and Delay switches and aria-pressed on Subtitle visibility', () => {
        render(
            <VideoControlsOverlay
                {...defaultProps}
                showSubtitles={true}
                blurSubtitles={true}
                delay={-2}
            />
        );

        expect(screen.getByRole('switch', { name: /toggle blur subtitles/i })).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByRole('switch', { name: /toggle subtitle delay -2s/i })).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByRole('button', { name: /hide subtitles/i })).toHaveAttribute('aria-pressed', 'true');
    });

    it('puts the controls into the room and names every tool', () => {
        const deck = document.body.appendChild(document.createElement('div'));
        const studyBar = document.body.appendChild(document.createElement('div'));
        const onTogglePlayPause = jest.fn();
        render(<VideoControlsOverlay {...defaultProps} deck={deck} studyBar={studyBar} marks={[7, 20]} onToggleSkipSilence={jest.fn()} onTogglePlayPause={onTogglePlayPause} />);
        const play = within(deck).getByRole('button', { name: 'Play' });
        expect(play).toHaveAttribute('data-playing', 'false');
        fireEvent.click(play);
        expect(onTogglePlayPause).toHaveBeenCalledTimes(1);
        expect(deck.querySelectorAll('.mark')).toHaveLength(2);
        ['Subtitles', 'Hide phrases', '2 s later', 'Shorter pauses', 'Grammar', 'Make a lesson', 'Repeat 3 times'].forEach(name =>
            expect(within(studyBar).getByText(name)).toBeInTheDocument());
        deck.remove();
        studyBar.remove();
    });

    it('seeks once for a pointer gesture followed by native click and touch events', () => {
        const onSeekTo = jest.fn(), onSeek = jest.fn(), onTouchSeek = jest.fn();
        render(<VideoControlsOverlay {...defaultProps} onSeek={onSeek} onTouchSeek={onTouchSeek} onSeekTo={onSeekTo} />);
        const timeline = screen.getByRole('slider');
        fireEvent(timeline, new MouseEvent('pointerdown', { bubbles: true, clientX: 0 }));
        fireEvent.touchStart(timeline);
        fireEvent(timeline, new MouseEvent('pointerup', { bubbles: true, clientX: 0 }));
        fireEvent.touchEnd(timeline);
        fireEvent.click(timeline);
        expect(onSeekTo).toHaveBeenCalledTimes(1);
        expect(onSeek).not.toHaveBeenCalled();
        expect(onTouchSeek).not.toHaveBeenCalled();
    });

    it('announces time, clamps five-second steps, and supports Home and End', () => {
        const onSeekTo = jest.fn();
        render(<VideoControlsOverlay {...defaultProps} currentTime={3} onSeekTo={onSeekTo} />);
        const timeline = screen.getByRole('slider');
        expect(timeline).toHaveAttribute('aria-valuetext', '0:03 / 5:00');
        for (const key of ['ArrowLeft', 'ArrowRight', 'End', 'Home']) fireEvent.keyDown(timeline, { key });
        expect(onSeekTo.mock.calls).toEqual([[0], [8], [300], [0]]);
    });

    it('keeps both jump buttons within the clip and disables seeking until duration is known', () => {
        const onSeekTo = jest.fn();
        const deck = document.body.appendChild(document.createElement('div'));
        try {
            const onVideoClick = jest.fn();
            const { rerender } = render(<div onClick={onVideoClick}>
                <VideoControlsOverlay {...defaultProps} deck={deck} currentTime={298} onSeekTo={onSeekTo} />
            </div>);
            fireEvent.click(within(deck).getByRole('button', { name: 'Back 5 seconds' }));
            fireEvent.click(within(deck).getByRole('button', { name: 'Forward 5 seconds' }));
            expect(onSeekTo.mock.calls).toEqual([[293], [300]]);
            expect(onVideoClick).not.toHaveBeenCalled();
            rerender(<VideoControlsOverlay {...defaultProps} deck={deck} duration={0} onSeekTo={onSeekTo} />);
            expect(within(deck).getByRole('slider')).toHaveAttribute('aria-disabled', 'true');
            expect(within(deck).getByRole('button', { name: 'Forward 5 seconds' })).toBeDisabled();
        } finally { deck.remove(); }
    });

    it('returns focus to the sound button on Escape from its slider', () => {
        render(<VideoControlsOverlay {...defaultProps} />);
        const volume = screen.getByRole('button', { name: 'Volume' });
        fireEvent.click(volume);
        expect(volume).toHaveAttribute('aria-expanded', 'true');
        const range = screen.getByRole('slider', { name: 'Volume slider' });
        range.focus();
        fireEvent.keyDown(range, { key: 'Escape' });
        expect(volume).toHaveFocus();
        expect(volume).toHaveAttribute('aria-expanded', 'false');
    });
});
