import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { Link, MemoryRouter } from 'react-router-dom';

import HomePage from './HomePage';
import { AnalyticsService } from '../../services/AnalyticsService';
import { currentPilot } from '../../services/firstLesson';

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
  global.IntersectionObserver = MockIntersectionObserver;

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

  it('uses one demo destination and includes a hands-on phrase below the hero', () => {
    renderHomePage();
    const links = screen.getAllByRole('link', { name: 'Try for free' });
    expect(links).toHaveLength(2);
    links.forEach(link => expect(link).toHaveAttribute('href', '/youtube-demo?onboarding=true'));
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    expect(screen.getByText(/been rehearsing/)).toHaveTextContent('call it a day');
    expect(screen.getByRole('link', { name: 'Books' })).toHaveAttribute('href', '/books');
  });

  it('renders vertical promo walkthrough hero with interactive chapter controls', () => {
    renderHomePage();
    const promoHero = screen.getByTestId('home-promo-section');
    expect(promoHero).toBeInTheDocument();

    const video = within(promoHero).getByLabelText(/product promo video/i) as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/promo_en.mp4');

    const smartPlayerBtn = within(promoHero).getByRole('button', { name: /Smart Listening Controls/i });
    act(() => {
      fireEvent.click(smartPlayerBtn);
    });
    expect(video.currentTime).toBeCloseTo(4.5);
  });

  it('leaves the lesson and demo link usable when the promo fails', () => {
    renderHomePage();
    const section = screen.getByTestId('home-promo-section');
    fireEvent.error(section.querySelector('video')!);
    expect(section.querySelector('video')).not.toBeVisible();
    expect(within(section).getByRole('link')).toHaveAttribute('href', '/youtube-demo?onboarding=true');
    expect(screen.getByText(/been rehearsing/)).toBeVisible();
  });

  it('reserves space for the portrait promo before the video loads', () => {
    renderHomePage();
    const video = screen.getByLabelText(/product promo video/i);
    expect(video.parentElement).toHaveClass('videoViewport');
    const css = fs.readFileSync(path.join(__dirname, 'HomePromoSection.module.css'), 'utf8');
    expect(css).toMatch(/\.videoViewport\s*\{[^}]*aspect-ratio:\s*9\s*\/\s*16/);
  });
});

it('records the first pilot exposure when client navigation keeps the same hero', () => {
  localStorage.clear();
  const random = jest.spyOn(Math, 'random').mockReturnValue(0.1);
  const exposures: string[] = [];
  const track = jest.spyOn(AnalyticsService, 'trackFirstLesson').mockImplementation(status => {
    if (status === 'exposure' && currentPilot()) exposures.push(status);
  });
  try {
    render(<IntlProvider locale="en"><MemoryRouter>
      <Link to="/?intro=pilot">Join pilot</Link>
      <HomePage />
    </MemoryRouter></IntlProvider>);
    expect(exposures).toHaveLength(0);
    fireEvent.click(screen.getByText('Join pilot'));
    expect(currentPilot()).toBe('promo');
    expect(exposures).toEqual(['exposure']);
  } finally {
    random.mockRestore();
    track.mockRestore();
    localStorage.clear();
  }
});
