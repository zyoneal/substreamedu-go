import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { HomeScene } from './HomeScene';
import * as sceneRenderer from './scene/renderer';
import * as sceneFonts from './scene/sdf';

const open = () => render(<IntlProvider locale="en"><MemoryRouter><HomeScene /></MemoryRouter></IntlProvider>);

describe('HomeScene', () => {
  let frames: FrameRequestCallback[];
  let now: number;
  beforeEach(() => {
    frames = [];
    now = performance.now();
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => frames.push(callback));
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => { frames = []; });
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue(null);
  });
  afterEach(() => jest.restoreAllMocks());

  const play = (seconds: number) => act(() => {
    for (let t = 0; t < seconds; t += 0.04) {
      now += 40;
      frames.splice(0).forEach(callback => callback(now));
    }
  });
  const selected = () => Number((document.querySelector('[data-chapter="hero"]') as HTMLElement).style.getPropertyValue('--selected'));

  it('shows both sides as plain text without WebGL', async () => {
    open();
    expect(await screen.findByText(/ENOUGH/)).toBeInTheDocument();
    expect(document.querySelector('canvas')).toHaveAttribute('data-ready', 'false');
    play(0.1);
    expect(screen.getByRole('heading', { name: 'When to review' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Add your first phrase' })).toBeVisible();
  });

  it('shows the first WebGL frame without flashing the text sculpture during startup', async () => {
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue({});
    jest.spyOn(sceneFonts, 'loadSceneFonts').mockResolvedValue(undefined);
    const renderer = { draw: jest.fn(), resize: jest.fn(), write: jest.fn(), dispose: jest.fn() };
    jest.spyOn(sceneRenderer, 'createRenderer').mockResolvedValue(renderer);
    open();
    const canvas = document.querySelector('canvas')!;
    expect(screen.queryByText(/LET’S CALL/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'let’s call it a day.' })).toBeVisible();
    await act(async () => {});
    expect(renderer.draw).not.toHaveBeenCalled();
    expect(canvas).toHaveAttribute('data-ready', 'false');
    play(0.1);
    expect(renderer.draw).toHaveBeenCalled();
    expect(canvas).toHaveAttribute('data-ready', 'true');
    expect(screen.queryByText(/LET’S CALL/)).not.toBeInTheDocument();

    fireEvent(canvas, new Event('webglcontextlost'));
    expect(canvas).toHaveAttribute('data-ready', 'false');
    expect(screen.getByText(/LET’S CALL/)).toBeInTheDocument();
  });

  it('keeps a translation open until the reader dismisses it or picks a new format', () => {
    open();
    const phrase = screen.getByRole('button', { name: 'let’s call it a day.' });
    const meaning = screen.getByText('that’s enough for today');
    expect(phrase).toHaveAttribute('aria-expanded', 'false');
    expect(phrase).toHaveAttribute('aria-controls', meaning.id);
    expect(meaning).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(phrase);
    play(12);
    expect(phrase).toHaveAttribute('aria-expanded', 'true');
    expect(meaning).toHaveAttribute('aria-hidden', 'false');
    expect(meaning).toHaveTextContent('that’s enough for today');
    fireEvent.click(screen.getByRole('button', { name: 'Books' }));
    play(2);
    expect(screen.getByRole('button', { name: 'piece of cake.”' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('cycles phrases automatically without playback or sound controls', () => {
    open();
    expect(screen.queryByRole('button', { name: /^(Pause the demo|Play the demo|Sound)$/ })).not.toBeInTheDocument();
    play(9);
    expect(screen.getByRole('button', { name: 'Break a leg!' })).toBeInTheDocument();
  });

  it('lets a keyboard user reveal the meaning and pick a format', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'let’s call it a day.' }), { detail: 0 });
    play(1.2);
    expect(selected()).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Songs' }));
    play(1.6);
    expect(screen.getByRole('button', { name: 'I’m all ears.' })).toBeInTheDocument();
    expect(selected()).toBe(0);
  });

  it('starts still when the visitor prefers reduced motion', () => {
    const original = window.matchMedia;
    window.matchMedia = jest.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    try {
      open();
      play(20);
      expect(screen.getByRole('button', { name: 'let’s call it a day.' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Play the demo' })).not.toBeInTheDocument();
    } finally { window.matchMedia = original; }
  });

  it('gives the header back when the visitor leaves the page', () => {
    const { unmount } = open();
    play(0.1);
    expect(document.documentElement).toHaveAttribute('data-home-scene');
    unmount();
    expect(document.documentElement).not.toHaveAttribute('data-home-scene');
    expect(document.documentElement).not.toHaveAttribute('data-home-tone');
  });

  it('restores the normal header when the first lesson lands exactly below it', () => {
    jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(844);
    open();
    const previous = window.scrollY;
    try {
      Object.assign(window, { scrollY: 844 - 56 });
      play(0.1);
      expect(document.documentElement.dataset.homeScene).toBe('past');
    } finally {
      Object.assign(window, { scrollY: previous });
    }
  });

  it('keeps the demo silent when selecting a format', () => {
    const original = window.AudioContext;
    const createAudio = jest.fn();
    window.AudioContext = createAudio;
    try {
      open();
      fireEvent.click(screen.getByRole('button', { name: 'Songs' }));
      play(2);
      expect(createAudio).not.toHaveBeenCalled();
    } finally { window.AudioContext = original; }
  });

  it('returns the header to normal when a flick leaves the scene between two frames', () => {
    let notify: (entries: Array<{ isIntersecting: boolean }>) => void = () => undefined;
    const original = window.IntersectionObserver;
    window.IntersectionObserver = function Observer(callback: typeof notify) {
      notify = callback;
      return { observe: jest.fn(), disconnect: jest.fn() };
    } as unknown as typeof window.IntersectionObserver;
    try {
      open();
      play(0.1);
      expect(document.documentElement.dataset.homeScene).toBe('past'); // jsdom has no layout: the scene is 0 px high.
      document.documentElement.dataset.homeScene = 'busy';
      act(() => notify([{ isIntersecting: false }]));
      expect(document.documentElement.dataset.homeScene).toBe('past');
    } finally { window.IntersectionObserver = original; }
  });
});
