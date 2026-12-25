import { getLocaleMessages, HomeLocale } from './homeTranslations';
import { PRACTICE_TRANSLATIONS } from './practiceTranslations';

describe('practice languages', () => {
  it.each(Object.keys(PRACTICE_TRANSLATIONS) as HomeLocale[])('%s has its own texts for the practice room', locale => {
    const own = getLocaleMessages(locale);
    const english = getLocaleMessages('en');
    const used = Object.keys(PRACTICE_TRANSLATIONS.pl!);
    expect(used.length).toBeGreaterThan(20);
    expect(used.filter(id => !own[id] || own[id] === english[id])).toEqual([]);
  });
});
