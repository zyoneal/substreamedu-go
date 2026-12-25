import { DICTIONARY_TRANSLATIONS } from './dictionaryTranslations';
import { getLocaleMessages, HomeLocale } from './homeTranslations';

/** Words that are spelled the same in both languages. */
const SAME: Partial<Record<HomeLocale, readonly string[]>> = { pl: ['dictionary.import'] };

describe('dictionary languages', () => {
  it.each(Object.keys(DICTIONARY_TRANSLATIONS).filter(locale => locale !== 'en') as HomeLocale[])('%s has its own texts', locale => {
    const own = getLocaleMessages(locale);
    const english = getLocaleMessages('en');
    const used = Object.keys(DICTIONARY_TRANSLATIONS.pl);
    expect(used.length).toBeGreaterThan(40);
    expect(used.filter(id => !own[id] || (own[id] === english[id] && !SAME[locale]?.includes(id)))).toEqual([]);
  });
});
