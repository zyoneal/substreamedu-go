import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { isPricingEnabled, isUsageLimitsEnabled } from './featureFlags';
import { HomePricingSection } from '../components/HomePage/HomePricingSection';
import { HomeReviewsFaqSection } from '../components/HomePage/HomeReviewsFaqSection';
import { GuestLimitService } from '../services/GuestLimitService';

describe('featureFlags', () => {
  const originalPricing = process.env.REACT_APP_ENABLE_PRICING;
  const originalLimits = process.env.REACT_APP_ENFORCE_USAGE_LIMITS;

  afterEach(() => {
    if (originalPricing === undefined) {
      delete process.env.REACT_APP_ENABLE_PRICING;
    } else {
      process.env.REACT_APP_ENABLE_PRICING = originalPricing;
    }
    if (originalLimits === undefined) {
      delete process.env.REACT_APP_ENFORCE_USAGE_LIMITS;
    } else {
      process.env.REACT_APP_ENFORCE_USAGE_LIMITS = originalLimits;
    }
    localStorage.clear();
  });

  it('defaults both pricing and usage limits flags to false (open beta)', () => {
    delete process.env.REACT_APP_ENABLE_PRICING;
    delete process.env.REACT_APP_ENFORCE_USAGE_LIMITS;
    expect(isPricingEnabled()).toBe(false);
    expect(isUsageLimitsEnabled()).toBe(false);
  });

  it('enables pricing and usage limits when env flags are set to true', () => {
    process.env.REACT_APP_ENABLE_PRICING = 'true';
    process.env.REACT_APP_ENFORCE_USAGE_LIMITS = 'true';
    expect(isPricingEnabled()).toBe(true);
    expect(isUsageLimitsEnabled()).toBe(true);
  });

  it('hides HomePricingSection completely when pricing flag is off', () => {
    delete process.env.REACT_APP_ENABLE_PRICING;
    const { container } = render(
      <IntlProvider locale="en" messages={{}}>
        <MemoryRouter>
          <HomePricingSection />
        </MemoryRouter>
      </IntlProvider>
    );

    expect(container.firstChild).toBeNull();
    expect(screen.queryByText('$10')).not.toBeInTheDocument();
  });

  it('renders paid pricing plans on HomePricingSection when pricing flag is on', () => {
    process.env.REACT_APP_ENABLE_PRICING = 'true';
    render(
      <IntlProvider locale="en" messages={{}}>
        <MemoryRouter>
          <HomePricingSection />
        </MemoryRouter>
      </IntlProvider>
    );

    expect(screen.getByText('$10')).toBeInTheDocument();
    expect(screen.getByText('$100')).toBeInTheDocument();
  });

  it('bypasses guest translation limits when usage limits flag is off', () => {
    delete process.env.REACT_APP_ENFORCE_USAGE_LIMITS;
    localStorage.setItem('substreamedu_guest_translation_count', '999');

    expect(GuestLimitService.hasReachedLimit()).toBe(false);
    expect(GuestLimitService.checkGuestTranslationAllowed()).toBe(true);
  });

  it('enforces guest translation limits when usage limits flag is on', () => {
    process.env.REACT_APP_ENFORCE_USAGE_LIMITS = 'true';
    localStorage.setItem('substreamedu_guest_translation_count', '999');

    expect(GuestLimitService.hasReachedLimit()).toBe(true);
    expect(GuestLimitService.checkGuestTranslationAllowed()).toBe(false);
  });

  it.each([
    ['open beta', undefined, undefined, /unlimited during the open beta/i],
    ['usage limits', undefined, 'true', /100 free contextual translations/i],
    ['paid plans', 'true', 'true', /subscriptions unlock/i],
  ])('answers "Is it free?" according to the enabled mode: %s', (_mode, pricing, limits, answer) => {
    delete process.env.REACT_APP_ENABLE_PRICING;
    delete process.env.REACT_APP_ENFORCE_USAGE_LIMITS;
    if (pricing) process.env.REACT_APP_ENABLE_PRICING = pricing;
    if (limits) process.env.REACT_APP_ENFORCE_USAGE_LIMITS = limits;
    render(
      <IntlProvider locale="en" messages={{}}>
        <MemoryRouter>
          <HomeReviewsFaqSection />
        </MemoryRouter>
      </IntlProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Is it free\?/i }));
    expect(screen.getByText(answer)).toBeInTheDocument();
  });
});
