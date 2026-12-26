import { TEXT_TRANSLATIONS } from './textTranslations';
import { getLocaleMessages, HomeLocale } from './homeTranslations';

describe('languages of the page with own texts', () => {
  it.each(Object.keys(TEXT_TRANSLATIONS).filter(locale => locale !== 'en') as HomeLocale[])('%s has its own texts', locale => {
    const own = getLocaleMessages(locale);
    const english = getLocaleMessages('en');
    const used = Object.keys({ ...TEXT_TRANSLATIONS.pl, ...TEXT_TRANSLATIONS.en });
    expect(used.length).toBeGreaterThan(30);
    expect(used.filter(id => !own[id] || own[id] === english[id])).toEqual([]);
  });
});
