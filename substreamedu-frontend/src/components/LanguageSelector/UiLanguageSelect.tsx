import React from 'react';
import { useIntl } from 'react-intl';
import { chooseLocale, HomeLocale, UI_LANGUAGES } from '../../locales/homeTranslations';
import styles from './UiLanguageSelect.module.css';

export function UiLanguageSelect() {
  const intl = useIntl();
  return (
    <select
      className={styles.select}
      aria-label={intl.formatMessage({ id: 'uiLanguage.label', defaultMessage: 'Interface language' })}
      value={intl.locale}
      onChange={event => chooseLocale(event.target.value as HomeLocale)}
    >
      {Object.entries(UI_LANGUAGES).map(([code, name]) => (
        <option key={code} value={code} lang={code}>{name}</option>
      ))}
    </select>
  );
}
