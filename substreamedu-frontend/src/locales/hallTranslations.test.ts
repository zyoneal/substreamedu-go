import { HALL_TRANSLATIONS } from './hallTranslations';
import { getLocaleMessages, HomeLocale } from './homeTranslations';

describe('languages of the video hall', () => {
  it.each(Object.keys(HALL_TRANSLATIONS).filter(locale => locale !== 'en') as HomeLocale[])('%s has its own texts', locale => {
    const own = getLocaleMessages(locale);
    const english = getLocaleMessages('en');
    const used = Object.keys(HALL_TRANSLATIONS.pl);
    expect(used.length).toBeGreaterThan(40);
    expect(used.filter(id => !own[id] || own[id] === (english[id] ?? ''))).toEqual([]);
  });
});
