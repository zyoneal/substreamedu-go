import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import {
  HomePromoSection,
  PROMO_CHAPTERS,
  getActiveChapterIndex,
  getChapterProgressPercent,
  formatPromoTime,
} from './HomePromoSection';

describe('HomePromoSection helpers', () => {
  it('resolves active chapter index from playback timestamp', () => {
    expect(getActiveChapterIndex(0)).toBe(0);
    expect(getActiveChapterIndex(3.0)).toBe(0);
    expect(getActiveChapterIndex(8.2)).toBe(1);
    expect(getActiveChapterIndex(14.5)).toBe(2);
    expect(getActiveChapterIndex(20.0)).toBe(3);
  });

  it('clamps chapter progress percentage between 0 and 100', () => {
    const ch = PROMO_CHAPTERS[0];
    expect(getChapterProgressPercent(0, ch)).toBe(0);
    expect(getChapterProgressPercent((ch.startSec + ch.endSec) / 2, ch)).toBe(50);
    expect(getChapterProgressPercent(99, ch)).toBe(100);
  });

  it('formats promo timestamps as m:ss', () => {
    expect(formatPromoTime(0)).toBe('0:00');
    expect(formatPromoTime(7.9)).toBe('0:07');
    expect(formatPromoTime(25.4)).toBe('0:25');
  });
});

describe('HomePromoSection component', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
      configurable: true,
      value: jest.fn(),
    });
  });

  it('renders promo video and all four interactive chapters', () => {
    render(
      <IntlProvider locale="en" messages={{}}>
        <MemoryRouter>
          <HomePromoSection />
        </MemoryRouter>
      </IntlProvider>
    );

    const video = screen.getByLabelText(/25-second product promo video/i) as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/promo_en.mp4');
    expect(video.getAttribute('poster')).toBe('/promo-poster-en.jpg');

    for (const chapter of PROMO_CHAPTERS) {
      expect(screen.getByText(chapter.title)).toBeInTheDocument();
    }
  });

  it('seeks to chapter timestamp and plays when a chapter is clicked', () => {
    render(
      <IntlProvider locale="en" messages={{}}>
        <MemoryRouter>
          <HomePromoSection />
        </MemoryRouter>
      </IntlProvider>
    );

    const video = screen.getByLabelText(/25-second product promo video/i) as HTMLVideoElement;
    const srsChapterBtn = screen.getByRole('button', { name: /Swipe SRS Flashcards/i });
    fireEvent.click(srsChapterBtn);

    expect(video.currentTime).toBe(PROMO_CHAPTERS[2].startSec);
    expect(video.play).toHaveBeenCalled();
  });

  it('toggles playback when clicking directly on the video without rendering overlay controls', () => {
    render(
      <IntlProvider locale="en" messages={{}}>
        <MemoryRouter>
          <HomePromoSection />
        </MemoryRouter>
      </IntlProvider>
    );

    const video = screen.getByLabelText(/25-second product promo video/i) as HTMLVideoElement;
    expect(screen.queryByRole('button', { name: /Mute promo video/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Replay promo video/i })).not.toBeInTheDocument();

    Object.defineProperty(video, 'paused', { configurable: true, value: false });
    fireEvent.click(video);
    expect(video.pause).toHaveBeenCalled();
  });
});
