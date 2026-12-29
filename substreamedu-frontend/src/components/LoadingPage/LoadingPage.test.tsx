import React from 'react';
import { act, screen } from '@testing-library/react';
import { render } from '../../testUtils/intl';
import LoadingPage from './LoadingPage';

it('keeps the light shell while the route loads and releases it on unmount', () => {
  const { unmount } = render(<LoadingPage />);
  expect(document.body).toHaveClass('pixzen');
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(screen.queryByRole('img')).toBeNull();
  unmount();
  expect(document.body).not.toHaveClass('pixzen');
});

describe('dashboard entrance', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('skips a fast visit and keeps its place when the module finishes loading', () => {
    const start = performance.now();
    const { container, unmount } = render(<LoadingPage dashboardStart={start} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => { jest.advanceTimersByTime(150); });
    expect(container.querySelector('[data-small]')).toBeNull();
    act(() => { jest.advanceTimersByTime(100); });
    expect(container.querySelector('[data-small="false"]')).toBeInTheDocument();
    unmount();

    const resumed = render(<LoadingPage dashboardStart={start} />);
    const blocks = resumed.container.querySelector<HTMLElement>('[data-small="false"]');
    expect(blocks).toHaveAttribute('aria-hidden', 'true');
    expect(blocks?.style.getPropertyValue('--elapsed')).toBe('250ms');
  });
});
