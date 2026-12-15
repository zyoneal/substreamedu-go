import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';

const IconMock = () => <span />;
jest.mock('lucide-react/dist/esm/icons/trophy', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/activity', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/refresh-cw', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/users', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/play', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/mouse-pointer', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/bookmark', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/user-plus', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/calendar', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/chevron-down', () => IconMock);
jest.mock('lucide-react/dist/esm/icons/chevron-up', () => IconMock);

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
  },
}));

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

    await waitFor(() => {
      expect(screen.getByText(/Registered Activation \(24h\): 40\.0%/)).toBeInTheDocument();
    });
    expect(screen.getByText(/First Full Cycle \(7d\): 20\.0%/)).toBeInTheDocument();
    expect(screen.getByText(/v2_cohort · since 2026-12-15 \(5 legacy excluded\)/)).toBeInTheDocument();
    expect(screen.getByText(/Guests only: 30/)).toBeInTheDocument();
    expect(screen.getByText(/D7: 10\.0% · D30: No data · WAR: 2/)).toBeInTheDocument();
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

    await waitFor(() => {
      expect(screen.getByText(/Visitor Activation: No data/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Registered Activation \(24h\): No data/)).toBeInTheDocument();
    expect(screen.getByText(/First Full Cycle \(7d\): No data/)).toBeInTheDocument();
  });
});
