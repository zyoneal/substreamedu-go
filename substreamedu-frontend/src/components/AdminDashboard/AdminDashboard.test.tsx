import React from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { render } from '../../testUtils/intl';
import AdminDashboard from './AdminDashboard';
import AdminService from '../../services/AdminService';

jest.mock('../../services/AdminService', () => ({
  __esModule: true,
  default: {
    getUsers: jest.fn(),
    getAnalytics: jest.fn(),
    updateUser: jest.fn(),
    getUserOverview: jest.fn(),
    getUserMediaStats: jest.fn(),
    getTopUsersByWords: jest.fn(),
    getUserById: jest.fn(),
  },
}));

/** The number beside its name. */
const rate = (name: RegExp) => screen.getByText(name, { selector: 'dt' }).nextElementSibling?.textContent;
const user = (id: string, more = {}) => ({ id, email: `${id}@example.com`, isActive: true, isPremium: false, role: 'USER', translationCount: 0, createdAt: '2026-12-01T10:00:00Z', ...more });
const mocked = AdminService as jest.Mocked<typeof AdminService>;
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
};

beforeAll(() => {
  // Every row is in view at once.
  window.IntersectionObserver = class {
    constructor(private readonly seen: IntersectionObserverCallback) {}
    observe() { this.seen([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver); }
    disconnect() {}
    unobserve() {}
  } as unknown as typeof IntersectionObserver;
});

describe('AdminDashboard v2 cohort analytics', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (AdminService.getUsers as jest.Mock).mockResolvedValue({ users: [], total: 0 });
  });

  it('renders reference cohort rates (40.0% activation, 20.0% full cycle) and cutover metadata', async () => {
    (AdminService.getAnalytics as jest.Mock).mockResolvedValue({
      formulaVersion: 'v2_cohort',
      formulaCutoverAt: '2026-12-15T00:00:00Z',
      legacyEventsExcluded: 5,
      funnel: {
        totalVisitors: 40,
        playerOpened: 40,
        wordSelected: 30,
        wordSaved: 4,
        guestSavesAttempted: 30,
        signups: 10,
        returnD2: 2,
        activationRate: 75.0,
        registeredActivationRate: 40.0,
        firstFullCycleRate: 20.0,
      },
      cohort: {
        registeredUsers: 10,
        guestOnlyVisitors: 30,
        saveAttempts: 31,
        saveConfirmed: 4,
        saveFailed: 1,
        reviewConfirmed: 3,
        activation24h: { numerator: 4, denominator: 10, rate: 40.0 },
        firstFullCycle7d: { numerator: 2, denominator: 10, rate: 20.0 },
        retentionD1: { numerator: 2, denominator: 10, rate: 20.0 },
        retentionD7: { numerator: 1, denominator: 10, rate: 10.0 },
        retentionD30: { numerator: 0, denominator: 0, rate: null },
        weeklyActiveRecallUsers: 2,
      },
      recentEvents: [],
    });

    render(<AdminDashboard />);

    expect(await screen.findByText(/^Registered activation/)).toBeInTheDocument();
    expect(rate(/^Registered activation/)).toBe('40.0%');
    expect(rate(/^First full cycle/)).toBe('20.0%');
    expect(rate(/^Came back on day 7/)).toBe('10.0%');
    expect(rate(/^Came back on day 30/)).toBe('No data');
    expect(rate(/^Reviewed words this week/)).toBe('2');
    expect(screen.getByText('v2_cohort · since 2026-12-15 · older events left out: 5')).toBeInTheDocument();
    expect(screen.getByText('Visitors · guests only: 30')).toBeInTheDocument();
    expect(screen.getByText('Chose a word · 75.0% of viewers')).toBeInTheDocument();
  });

  it('renders No data for empty cohort denominators instead of 0.0%', async () => {
    (AdminService.getAnalytics as jest.Mock).mockResolvedValue({
      formulaVersion: 'v2_cohort',
      formulaCutoverAt: '2026-12-15T00:00:00Z',
      legacyEventsExcluded: 0,
      funnel: {
        totalVisitors: 0,
        playerOpened: 0,
        wordSelected: 0,
        wordSaved: 0,
        guestSavesAttempted: 0,
        signups: 0,
        returnD2: 0,
        activationRate: null,
        registeredActivationRate: null,
        firstFullCycleRate: null,
      },
      cohort: {
        registeredUsers: 0,
        guestOnlyVisitors: 0,
        saveAttempts: 0,
        saveConfirmed: 0,
        saveFailed: 0,
        reviewConfirmed: 0,
        activation24h: { numerator: 0, denominator: 0, rate: null },
        firstFullCycle7d: { numerator: 0, denominator: 0, rate: null },
        retentionD1: { numerator: 0, denominator: 0, rate: null },
        retentionD7: { numerator: 0, denominator: 0, rate: null },
        retentionD30: { numerator: 0, denominator: 0, rate: null },
        weeklyActiveRecallUsers: 0,
      },
      recentEvents: [],
    });

    render(<AdminDashboard />);

    expect(await screen.findByText(/^Visitor activation/)).toBeInTheDocument();
    expect(rate(/^Visitor activation/)).toBe('No data');
    expect(rate(/^Registered activation/)).toBe('No data');
    expect(rate(/^First full cycle/)).toBe('No data');
    expect(screen.getByText('Opened the player · No data of visitors')).toBeInTheDocument();
  });

  it('offers another try when the numbers do not load', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mocked.getAnalytics.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ recentEvents: [] } as never);
    render(<AdminDashboard />);
    expect(await screen.findByText('The numbers did not load.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh the numbers' }));
    expect(await screen.findByText(/No numbers yet/)).toBeInTheDocument();
  });
});

describe('AdminDashboard users', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mocked.getAnalytics.mockResolvedValue({ recentEvents: [] } as never);
    mocked.getUserOverview.mockResolvedValue({ wordCount: 1386, resourceCount: 3 });
    mocked.getUserMediaStats.mockResolvedValue({ subtitleCount: 7 });
  });

  it('shows a user with numbers and changes the rights', async () => {
    mocked.getUsers.mockResolvedValue({ users: [user('ann'), user('bob')], total: 2 });
    mocked.updateUser.mockResolvedValue(user('ann', { isPremium: true }));
    render(<AdminDashboard />);
    const row = (await screen.findByText('ann@example.com')).closest('li') as HTMLElement;
    expect(await within(row).findByText('1,386')).toBeInTheDocument();

    expect(within(row).getByRole('checkbox', { name: 'Premium' })).not.toBeChecked();
    fireEvent.click(within(row).getByRole('checkbox', { name: 'Premium' }));
    await waitFor(() => expect(within(row).getByRole('checkbox', { name: 'Premium' })).toBeChecked());
    expect(screen.getAllByRole('checkbox', { name: 'Premium', checked: true })).toHaveLength(1);
    expect(mocked.updateUser).toHaveBeenCalledWith('ann', { isPremium: true });
    await waitFor(() => expect(within(row).getByRole('combobox')).toBeEnabled());
  });

  it('says beside the user that a change was not saved', async () => {
    mocked.getUsers.mockResolvedValue({ users: [user('ann'), user('bob')], total: 2 });
    mocked.updateUser.mockRejectedValue(new Error('403'));
    render(<AdminDashboard />);
    const role = await screen.findByRole('combobox', { name: 'Role of bob@example.com' });
    fireEvent.change(role, { target: { value: 'SYSTEM_ADMIN' } });
    const row = role.closest('li') as HTMLElement;
    expect(await within(row).findByRole('alert')).toHaveTextContent('The change was not saved.');
    expect(role).toHaveValue('USER');
  });

  it('keeps the answer to the last search when an older one comes later', async () => {
    const slow = deferred<{ users: ReturnType<typeof user>[]; total: number }>();
    mocked.getUsers.mockImplementation((_limit, _offset, query) =>
      (query === 'a' ? slow.promise : Promise.resolve({ users: [user(query === 'ab' ? 'abby' : 'first')], total: 1 })));
    render(<AdminDashboard />);
    await screen.findByText('first@example.com');
    const search = screen.getByRole('searchbox', { name: 'Search by email' });
    fireEvent.change(search, { target: { value: 'a' } });
    fireEvent.change(search, { target: { value: 'ab' } });
    await screen.findByText('abby@example.com');
    slow.resolve({ users: [user('anton')], total: 1 });
    await waitFor(() => expect(screen.queryByText('anton@example.com')).not.toBeInTheDocument());
    expect(screen.getByText('abby@example.com')).toBeInTheDocument();
  });

  it('turns pages and starts from the first one for another tab', async () => {
    mocked.getUsers.mockResolvedValue({ users: [user('ann')], total: 45 });
    render(<AdminDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: '3' }));
    await waitFor(() => expect(mocked.getUsers).toHaveBeenLastCalledWith(20, 40, '', undefined, 'created_at', 'DESC'));
    fireEvent.click(screen.getByRole('button', { name: 'Premium' }));
    await waitFor(() => expect(mocked.getUsers).toHaveBeenLastCalledWith(20, 0, '', true, 'created_at', 'DESC'));
  });

  it('lists those with the most words and leaves deleted accounts out', async () => {
    mocked.getUsers.mockResolvedValue({ users: [], total: 0 });
    mocked.getTopUsersByWords.mockResolvedValue([{ userId: 'ann', wordCount: 9037 }, { userId: 'gone', wordCount: 10 }]);
    mocked.getUserById.mockImplementation(id => (id === 'ann' ? Promise.resolve(user('ann')) : Promise.reject(new Error('404'))));
    render(<AdminDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Most words' }));
    expect((await screen.findByText('ann@example.com')).closest('li')).toHaveTextContent('9,037');
    expect(within(screen.getByRole('region', { name: 'Users' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('opens the events only when asked', async () => {
    mocked.getUsers.mockResolvedValue({ users: [], total: 0 });
    mocked.getAnalytics.mockResolvedValue({ recentEvents: [
      { id: 1, eventName: 'signup', userId: '0123456789', properties: {}, createdAt: '2026-12-26T10:00:00Z' },
      { id: 2, eventName: 'save_word', anonymousId: 'anon', properties: { word: 'sun' }, createdAt: '2026-12-26T10:00:00Z' },
    ] } as never);
    render(<AdminDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show (2)' }));
    expect(screen.getByText('User 01234567')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Kind of event' }), { target: { value: 'save_word' } });
    expect(screen.queryByText('User 01234567')).not.toBeInTheDocument();
    expect(screen.getByText('{"word":"sun"}')).toBeInTheDocument();
  });
});
