import React from 'react';
import { render, screen } from '@testing-library/react';
import LoadingPage from './LoadingPage';

it('keeps the light shell while the route loads and releases it on unmount', () => {
  const { unmount } = render(<LoadingPage />);
  expect(document.body).toHaveClass('pixzen');
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(screen.queryByRole('img')).toBeNull();
  unmount();
  expect(document.body).not.toHaveClass('pixzen');
});
