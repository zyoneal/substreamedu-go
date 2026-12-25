import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { Link, MemoryRouter } from 'react-router-dom';

import HomePage from './HomePage';
import { FAQ_JSON_LD, ORGANIZATION_JSON_LD } from './homePageData';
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

  it('answers the price question first and matches the search markup', () => {
    renderHomePage();
    const questions = screen.getAllByRole('heading', { level: 3 });
    expect(questions[0]).toHaveTextContent('Is it free?');
    const button = within(questions[0]).getByRole('button', { name: 'Is it free?' });
    fireEvent.click(button);
    const answer = document.getElementById(button.getAttribute('aria-controls')!)!;
    expect(answer).toHaveTextContent(/open beta/);
    const [first] = FAQ_JSON_LD.mainEntity;
    expect(first.acceptedAnswer.text).toBe(answer.textContent);
    expect(JSON.stringify(ORGANIZATION_JSON_LD)).not.toContain('Premium Monthly');
  });

  it('leads learners to a review and teachers to their workspace', () => {
    renderHomePage();
    expect(screen.getByRole('link', { name: 'Try a short review' })).toHaveAttribute('href', '/review-demo');
    expect(screen.getByRole('link', { name: 'Open teacher workspace' })).toHaveAttribute('href', '/teacher');
  });

  it.each([
    ['hides', 'hero', 200, 900, 3000], ['hides', 'phrase', -500, 100, 2400],
    ['shows', 'materials', -900, -500, 1900], ['hides', 'final button', -3000, -2400, 300],
  ])(
    '%s the mobile demo button on the %s', (state, _name, hero, phrase, final) => {
      const original = global.IntersectionObserver;
      let notify = () => {};
      global.IntersectionObserver = class {
        constructor(callback: () => void) { if (!callback.length) notify = callback; }
        observe() {} unobserve() {} disconnect() {}
      } as unknown as typeof IntersectionObserver;
      try {
        renderHomePage();
        const place = (selector: string, top: number, bottom: number) => {
          document.querySelector(selector)!.getBoundingClientRect = () => ({ top, bottom } as DOMRect);
        };
        place('[data-demo="hero"]', hero, hero + 44);
        place('#try-phrase', phrase, phrase + 400);
        place('#final-demo', final, final + 200);
        act(() => notify());
        expect(document.querySelector('[data-demo="sticky"]') !== null).toBe(state === 'shows');
      } finally {
        global.IntersectionObserver = original;
      }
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
