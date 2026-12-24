import React from 'react';
import { screen } from '@testing-library/react';
import { render } from '../../testUtils/intl';
import { MemoryRouter } from 'react-router-dom';
import NotFoundPage from './NotFoundPage';

describe('NotFoundPage', () => {
  it('renders editorial 404 EmptyState with Pixzen theme and recovery links', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );

    expect(document.body.classList.contains('pixzen')).toBe(true);
    expect(screen.getByText('ERROR 404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Page Not Found/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Return to homepage/i })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: /Videos/i })).toHaveAttribute('href', '/videos');
    expect(screen.getByRole('link', { name: /Books/i })).toHaveAttribute('href', '/books');
  });
});
