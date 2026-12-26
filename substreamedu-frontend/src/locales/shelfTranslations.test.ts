import { SHELF_TRANSLATIONS } from './shelfTranslations';
import { getLocaleMessages, HomeLocale } from './homeTranslations';

describe('books, subtitles and plans', () => {
  it.each(Object.keys(SHELF_TRANSLATIONS).filter(locale => locale !== 'en') as HomeLocale[])('%s has its own texts', locale => {
    const own = getLocaleMessages(locale);
    const english = getLocaleMessages('en');
    const used = Object.keys(SHELF_TRANSLATIONS.pl);
    expect(used.length).toBeGreaterThan(15);
    expect(used.filter(id => !own[id] || own[id] === english[id])).toEqual([]);
  });
});
