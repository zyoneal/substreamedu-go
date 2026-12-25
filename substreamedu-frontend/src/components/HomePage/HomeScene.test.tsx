import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { HomeScene } from './HomeScene';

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
  });

  it('runs through the phrases until it is paused', () => {
    open();
    play(9);
    expect(screen.getByRole('button', { name: 'Break a leg!' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pause the demo' }));
    play(20);
    expect(screen.getByRole('button', { name: 'Break a leg!' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play the demo' })).toBeInTheDocument();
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
      expect(screen.getByRole('button', { name: 'Play the demo' })).toBeInTheDocument();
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

  it('silences the sound while the tab is hidden', () => {
    const param = () => ({ value: 0, setTargetAtTime: jest.fn() });
    const node = (): Record<string, unknown> => {
      const self: Record<string, unknown> = { gain: param(), frequency: param(), Q: param(), start: jest.fn() };
      self.connect = (next: unknown) => next;
      return self;
    };
    const audio = {
      sampleRate: 100, currentTime: 0, destination: {},
      createGain: node, createBiquadFilter: node, createBufferSource: node, createOscillator: node,
      createBuffer: () => ({ getChannelData: () => new Float32Array(4) }),
      resume: jest.fn().mockResolvedValue(undefined), suspend: jest.fn().mockResolvedValue(undefined), close: jest.fn().mockResolvedValue(undefined),
    };
    const scope = window as unknown as { AudioContext?: unknown };
    const original = scope.AudioContext;
    scope.AudioContext = function AudioContext() { return audio; };
    const hidden = jest.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    try {
      const { unmount } = open();
      fireEvent.click(screen.getByRole('button', { name: 'Sound' }));
      expect(audio.resume).toHaveBeenCalledTimes(1);
      hidden.mockReturnValue(true);
      fireEvent(document, new Event('visibilitychange'));
      expect(audio.suspend).toHaveBeenCalledTimes(1);
      hidden.mockReturnValue(false);
      fireEvent(document, new Event('visibilitychange'));
      expect(audio.resume).toHaveBeenCalledTimes(2);
      unmount();
      expect(audio.close).toHaveBeenCalled();
    } finally { scope.AudioContext = original; }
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
