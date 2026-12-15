import React from 'react';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { resolveBrowserLocale, getLocaleMessages } from './homeTranslations';
import { HomePromoSection } from '../components/HomePage/HomePromoSection';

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

  it('renders HomePromoSection in Russian when locale is ru', () => {
    render(
      <IntlProvider locale="ru" defaultLocale="en" messages={getLocaleMessages('ru')}>
        <MemoryRouter>
          <HomePromoSection />
        </MemoryRouter>
      </IntlProvider>
    );

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Учите английский по любимым видео и фильмам.',
      })
    ).toBeInTheDocument();
    expect(screen.getByText('Мгновенный перевод фраз')).toBeInTheDocument();
    const video = screen.getByLabelText(/25-second product promo video/i) as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/promo_ru.mp4');
  });

  it('renders HomePromoSection in Ukrainian when locale is uk', () => {
    render(
      <IntlProvider locale="uk" defaultLocale="en" messages={getLocaleMessages('uk')}>
        <MemoryRouter>
          <HomePromoSection />
        </MemoryRouter>
      </IntlProvider>
    );

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Вивчай англійську на улюблених відео та фільмах.',
      })
    ).toBeInTheDocument();
    expect(screen.getByText('Розумне тренування слуху')).toBeInTheDocument();
    const video = screen.getByLabelText(/25-second product promo video/i) as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/promo_uk.mp4');
  });

  it('falls back to English promo video for other locales like pl', () => {
    render(
      <IntlProvider locale="pl" defaultLocale="en" messages={getLocaleMessages('pl')}>
        <MemoryRouter>
          <HomePromoSection />
        </MemoryRouter>
      </IntlProvider>
    );

    const video = screen.getByLabelText(/25-second product promo video/i) as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/promo_en.mp4');
  });
});
