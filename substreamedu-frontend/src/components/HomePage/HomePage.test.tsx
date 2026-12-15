import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';

import HomePage from './HomePage';

// Mock IntersectionObserver for framer-motion whileInView
beforeAll(() => {
  class MockIntersectionObserver implements IntersectionObserver {
    readonly root: Element | null = null;
    readonly rootMargin: string = '';
    readonly thresholds: ReadonlyArray<number> = [];
    observe = jest.fn();
    unobserve = jest.fn();
    disconnect = jest.fn();
    takeRecords = jest.fn().mockReturnValue([]);
  }
  global.IntersectionObserver = MockIntersectionObserver as any;

  window.HTMLMediaElement.prototype.play = jest.fn().mockImplementation(() => Promise.resolve());
  window.HTMLMediaElement.prototype.pause = jest.fn();
});

// Mock SEO component
jest.mock('../SEO/SEO', () => ({
  SEO: () => <div data-testid="mock-seo" />
}));

describe('HomePage', () => {
  const renderHomePage = () => {
    return render(
      <IntlProvider locale="en" messages={{}}>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </IntlProvider>
    );
  };

  it('renders a static, English-focused hero heading without morphing text loops', () => {
    renderHomePage();
    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'Learn English from content you love.',
    });
    expect(heading).toBeInTheDocument();
  });

  it('renders Try with a YouTube video button leading to /youtube-demo?onboarding=true', () => {
    renderHomePage();
    const tryBtn = screen.getByRole('link', { name: /try with a youtube video/i });
    expect(tryBtn).toBeInTheDocument();
    expect(tryBtn).toHaveAttribute('href', '/youtube-demo?onboarding=true');
    expect(screen.queryByRole('button', { name: /watch demo/i })).not.toBeInTheDocument();
  });

  it('renders vertical promo walkthrough hero with interactive chapter controls', () => {
    renderHomePage();
    const promoHero = screen.getByTestId('home-promo-section');
    expect(promoHero).toBeInTheDocument();

    const video = within(promoHero).getByLabelText(/25-second product promo video/i) as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/promo_en.mp4');

    const smartPlayerBtn = within(promoHero).getByRole('button', { name: /Smart Listening Controls/i });
    act(() => {
      fireEvent.click(smartPlayerBtn);
    });
    expect(video.currentTime).toBeGreaterThan(7);
  });

  it('reserves space for the portrait promo before the video loads', () => {
    renderHomePage();
    const video = screen.getByLabelText(/25-second product promo video/i);
    expect(video.parentElement).toHaveClass('videoViewport');
    const css = fs.readFileSync(path.join(__dirname, 'HomePromoSection.module.css'), 'utf8');
    expect(css).toMatch(/\.videoViewport\s*\{[^}]*aspect-ratio:\s*9\s*\/\s*16/);
  });
});
