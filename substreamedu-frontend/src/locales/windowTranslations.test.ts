import { getLocaleMessages, HomeLocale } from './homeTranslations';
import { WINDOW_TRANSLATIONS } from './windowTranslations';

const LOCALES = Object.keys(WINDOW_TRANSLATIONS).filter(locale => locale !== 'en') as HomeLocale[];
const IDS = Object.keys(WINDOW_TRANSLATIONS.pl);
const slots = (message: string) => Array.from(new Set(message.match(/\{\w+(?=[,}])|<\/?\w+>/g) || [])).sort();

describe.each(LOCALES)('windows in %s', locale => {
  const own = getLocaleMessages(locale);
  const english = getLocaleMessages('en');

  it('have every text of their own', () => {
    expect(IDS.length).toBeGreaterThan(100);
    expect(IDS.filter(id => !own[id] || own[id] === english[id])).toEqual([]);
  });

  it('keep the numbers and names that the code fills in', () => {
    expect(IDS.filter(id => own[id] && slots(own[id]).join() !== slots(getLocaleMessages('uk')[id]).join())).toEqual([]);
  });
});
