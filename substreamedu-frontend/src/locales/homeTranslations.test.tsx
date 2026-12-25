import React from 'react';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { resolveBrowserLocale, getLocaleMessages, HomeLocale } from './homeTranslations';
import { HomeScene } from '../components/HomePage/HomeScene';

describe('homeTranslations browser locale detection', () => {
  it('resolves Russian, Ukrainian, Polish, Spanish, German, Portuguese, Turkish and falls back to English', () => {
    expect(resolveBrowserLocale(['ru-RU', 'en-US'])).toBe('ru');
    expect(resolveBrowserLocale(['uk-UA', 'ru'])).toBe('uk');
    expect(resolveBrowserLocale(['pl-PL'])).toBe('pl');
    expect(resolveBrowserLocale(['es-419'])).toBe('es');
    expect(resolveBrowserLocale(['de-DE'])).toBe('de');
    expect(resolveBrowserLocale(['pt-BR'])).toBe('pt');
    expect(resolveBrowserLocale(['tr-TR'])).toBe('tr');
    expect(resolveBrowserLocale(['ja-JP'], 'ja-JP')).toBe('en');
  });

  it.each<[HomeLocale, string, string, string]>([
    ['ru', 'Учите английский по любимым видео и фильмам.', 'на сегодня хватит', 'Фильмы'],
    ['uk', 'Вивчай англійську на улюблених відео та фільмах.', 'на сьогодні досить', 'Фільми'],
    ['pl', 'Ucz się angielskiego z treści, które lubisz.', 'na dziś wystarczy', 'Filmy'],
  ])('renders the first screen in %s', (locale, title, meaning, tab) => {
    render(
      <IntlProvider locale={locale} defaultLocale="en" messages={getLocaleMessages(locale)}>
        <MemoryRouter>
          <HomeScene />
        </MemoryRouter>
      </IntlProvider>
    );
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText(meaning)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tab })).toHaveAttribute('aria-pressed', 'true');
  });
});
