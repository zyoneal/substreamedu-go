import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { IntlProvider } from 'react-intl';
import { SubtitleService } from '../../services/SubtitleService';
import { FirstLesson } from './FirstLesson';
import { GuestLimitService } from '../../services/GuestLimitService';
import { AnalyticsService } from '../../services/AnalyticsService';

jest.mock('../../services/AuthService', () => ({ AuthService: {} }));
jest.mock('../../services/AnalyticsService', () => ({
  AnalyticsService: { trackFirstLesson: jest.fn(), trackSaveWord: jest.fn() },
}));

jest.mock('../../services/SubtitleService', () => ({
  SubtitleService: { getTranslationProd: jest.fn() },
}));

function selectText(text: string) {
  const node = screen.getByText(/been rehearsing/).firstChild!;
  const start = node.textContent!.indexOf(text);
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + text.length);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  fireEvent(document, new Event('selectionchange'));
}

function openPhrase() {
  render(<IntlProvider locale="en"><MemoryRouter><Routes>
    <Route path="/" element={<FirstLesson />} />
    <Route path="/login" element={<p>Login page</p>} />
  </Routes></MemoryRouter></IntlProvider>);
  expect(screen.queryByRole('status')).toBeNull();
  fireEvent.click(screen.getByText(/been rehearsing/));
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.queryByRole('button', { name: /call it a day/i })).toBeNull();
  selectText('call it a day.');
}

beforeEach(() => { localStorage.clear(); jest.clearAllMocks(); });

it('reveals a contextual meaning and stages a draft only on explicit save', async () => {
  openPhrase();
  expect(await screen.findByRole('status')).toHaveTextContent(/stop working/i);
  expect(AnalyticsService.trackFirstLesson).toHaveBeenCalledWith('translation');
  expect(GuestLimitService.getPendingSaveWord()).toBeNull();
  expect(screen.getByRole('link', { name: /practice/i })).toHaveAttribute('href', '/review-demo');
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
  expect(GuestLimitService.getPendingSaveWord()?.highlightedText).toBe('call it a day');
  expect(screen.getByText('Login page')).toBeInTheDocument();
  expect(AnalyticsService.trackSaveWord).toHaveBeenCalledWith({ status: 'guest_blocked', source: 'demo' });
});

it('shows an example without selecting text and keeps it out of the pilot metric', async () => {
  render(<IntlProvider locale="en"><MemoryRouter><FirstLesson /></MemoryRouter></IntlProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Show an example' }));
  expect(screen.getByRole('status')).toHaveTextContent(/stop working/i);
  expect(window.getSelection()?.toString()).toBe('call it a day');
  fireEvent(document, new Event('selectionchange'));
  expect(AnalyticsService.trackFirstLesson).not.toHaveBeenCalled();
  expect(SubtitleService.getTranslationProd).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Show an example' })).toBeNull();
});

it('preserves another pending phrase', async () => {
  const draft = { highlightedText: 'other', resourceName: 'Book', context: 'other', translation: 'другой' };
  GuestLimitService.setPendingSaveWord(draft);
  openPhrase();
  await screen.findByRole('status');
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
  expect(GuestLimitService.getPendingSaveWord()).toMatchObject(draft);
  expect(screen.queryByText('Login page')).toBeNull();
  expect(screen.getByRole('alert')).toBeInTheDocument();
});

it('translates the selected range and saves only that phrase', async () => {
  (SubtitleService.getTranslationProd as jest.Mock).mockResolvedValueOnce({ translation: 'four hours', definition: 'a four-hour period' });
  openPhrase();
  selectText('four hours');
  await screen.findByText('a four-hour period');
  expect(SubtitleService.getTranslationProd).toHaveBeenCalledWith(expect.objectContaining({
    highlightedText: 'four hours', context: expect.stringContaining('call it a day'),
  }));
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
  expect(GuestLimitService.getPendingSaveWord()).toMatchObject({ highlightedText: 'four hours', definition: 'a four-hour period' });
});

it('ignores an older response after the selection changes', async () => {
  let finish!: (value: unknown) => void;
  (SubtitleService.getTranslationProd as jest.Mock).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  openPhrase();
  selectText('rehearsing');
  await waitFor(() => expect(SubtitleService.getTranslationProd).toHaveBeenCalled());
  selectText('call it a day');
  finish({ translation: 'stale' });
  expect(await screen.findByText(/stop working/i)).toBeVisible();
  expect(screen.queryByText('stale')).toBeNull();
});

it('sends a guest to sign in when the translations of the day are over', async () => {
  (SubtitleService.getTranslationProd as jest.Mock).mockRejectedValueOnce({ response: { status: 429, data: { code: 'guest_quota_exceeded' } } });
  openPhrase();
  selectText('four hours');
  expect(await screen.findByRole('alert')).toHaveTextContent('Daily guest limit reached. Sign in to continue.');
  expect(screen.getByRole('button', { name: 'Show an example' })).toBeInTheDocument();
  // A press on the button drops the selection before the click.
  window.getSelection()!.removeAllRanges();
  fireEvent(document, new Event('selectionchange'));
  fireEvent.click(screen.getByRole('link', { name: 'Sign in' }));
  expect(screen.getByText('Login page')).toBeInTheDocument();
});

it('keeps the general message for any other failure', async () => {
  (SubtitleService.getTranslationProd as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  openPhrase();
  selectText('four hours');
  expect(await screen.findByRole('alert')).toHaveTextContent('Translation unavailable');
  expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
});
