import React from 'react';
import { IntlProvider } from 'react-intl';
import * as rtl from '@testing-library/react';
import { getLocaleMessages, type HomeLocale } from '../locales/homeTranslations';

const inLocale = (locale: HomeLocale) => ({ children }: React.PropsWithChildren) => (
    <IntlProvider locale={locale} messages={getLocaleMessages(locale)} onError={() => {}}>{children}</IntlProvider>
);

/** Testing Library's render for components that show interface texts. */
export const render = (ui: React.ReactElement, locale: HomeLocale = 'en') =>
    rtl.render(ui, { wrapper: inLocale(locale) });

export const intlWrapper = inLocale('en');
