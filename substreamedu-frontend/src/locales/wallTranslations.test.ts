import { WALL_TRANSLATIONS } from './wallTranslations';
import { getLocaleMessages, HomeLocale } from './homeTranslations';

describe('collection languages', () => {
  it.each(Object.keys(WALL_TRANSLATIONS).filter(locale => locale !== 'en') as HomeLocale[])('%s has its own texts', locale => {
    const own = getLocaleMessages(locale);
    const english = getLocaleMessages('en');
    const used = Object.keys(WALL_TRANSLATIONS.pl);
    expect(used.length).toBeGreaterThan(15);
    expect(used.filter(id => !own[id] || own[id] === english[id])).toEqual([]);
  });
});
