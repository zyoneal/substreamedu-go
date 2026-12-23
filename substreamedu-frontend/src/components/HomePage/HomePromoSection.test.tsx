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
    expect(getActiveChapterIndex(5.2)).toBe(1);
    expect(getActiveChapterIndex(11.5)).toBe(2);
    expect(PROMO_CHAPTERS).toHaveLength(3);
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

  it('renders promo video and three learner interactive chapters', () => {
    render(
      <IntlProvider locale="en" messages={{}}>
        <MemoryRouter>
          <HomePromoSection />
        </MemoryRouter>
      </IntlProvider>
    );

    const video = screen.getByLabelText(/product promo video/i) as HTMLVideoElement;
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

    const video = screen.getByLabelText(/product promo video/i) as HTMLVideoElement;
    const srsChapterBtn = screen.getByRole('button', { name: /Swipe SRS Flashcards/i });
    fireEvent.click(srsChapterBtn);

    expect(video.currentTime).toBe(PROMO_CHAPTERS[2].startSec);
    expect(video.play).toHaveBeenCalled();
  });

  it('waits for the video to enter the viewport and respects manual pause', () => {
    const previous = window.IntersectionObserver;
    let notify: (ratio: number) => void;
    window.IntersectionObserver = jest.fn(callback => ({
      observe: () => { notify = ratio => callback([{ isIntersecting: ratio > 0, intersectionRatio: ratio }]); },
      disconnect: jest.fn(),
    })) as unknown as typeof IntersectionObserver;
    try {
      render(<IntlProvider locale="en"><MemoryRouter><HomePromoSection /></MemoryRouter></IntlProvider>);
      const video = screen.getByLabelText(/product promo video/i) as HTMLVideoElement;
      expect(video.controls).toBe(true);
      expect(video.preload).toBe('none');
      expect(video.play).not.toHaveBeenCalled();
      notify!(0.8);
      expect(video.play).toHaveBeenCalledTimes(1);
      fireEvent.pause(video);
      notify!(0);
      notify!(1);
      expect(video.play).toHaveBeenCalledTimes(1);
    } finally { window.IntersectionObserver = previous; }
  });
});
