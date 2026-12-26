import { HALL_TRANSLATIONS } from './hallTranslations';
import { ACCOUNT_TRANSLATIONS } from './accountTranslations';
import { ADMIN_TRANSLATIONS } from './adminTranslations';
import { CLASS_TRANSLATIONS } from './classTranslations';
import { LESSON_TRANSLATIONS } from './lessonTranslations';
import { KEYS_TRANSLATIONS } from './keysTranslations';
import { POPUP_TRANSLATIONS } from './popupTranslations';
import { ROOM_TRANSLATIONS } from './roomTranslations';
import { getLocaleMessages, HomeLocale } from './homeTranslations';

describe("languages of the video hall, the player's room, the songs, the popover, the classes, the account and the admin panel", () => {
  it.each(Object.keys(HALL_TRANSLATIONS).filter(locale => locale !== 'en') as HomeLocale[])('%s has its own texts', locale => {
    const own = getLocaleMessages(locale);
    const english = getLocaleMessages('en');
    const used = [...Object.keys(HALL_TRANSLATIONS.pl), ...Object.keys(ROOM_TRANSLATIONS.pl), ...Object.keys(KEYS_TRANSLATIONS.pl), ...Object.keys(POPUP_TRANSLATIONS.pl), ...Object.keys(CLASS_TRANSLATIONS.pl), ...Object.keys(ACCOUNT_TRANSLATIONS.pl), ...Object.keys(LESSON_TRANSLATIONS.pl), ...Object.keys(ADMIN_TRANSLATIONS.pl)];
    expect(used.length).toBeGreaterThan(40);
    expect(used.filter(id => !own[id] || own[id] === (english[id] ?? ''))).toEqual([]);
  });
});
