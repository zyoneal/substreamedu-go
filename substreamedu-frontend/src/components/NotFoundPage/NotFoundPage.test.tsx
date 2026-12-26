import React from 'react';
import { screen } from '@testing-library/react';
import { render } from '../../testUtils/intl';
import { MemoryRouter } from 'react-router-dom';
import NotFoundPage from './NotFoundPage';
import { composePair } from '../PhraseStage/compose';
import { ACCOUNT_TRANSLATIONS } from '../../locales/accountTranslations';

describe('NotFoundPage', () => {
  it('turns a phrase for getting lost and leads back', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );

    expect(document.body.classList.contains('pixzen')).toBe(true);
    expect(screen.getByText('Error 404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Page Not Found/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Return to homepage/i })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: /Videos/i })).toHaveAttribute('href', '/videos');
    expect(screen.getByRole('link', { name: /Books/i })).toHaveAttribute('href', '/books');
  });

  it.each(Object.entries(ACCOUNT_TRANSLATIONS))('carves the phrase and its meaning out of one block: %s', (locale, messages) => {
    expect(composePair('Wrong turn', messages['notFound.phrase'], locale)).not.toBeNull();
  });
});
