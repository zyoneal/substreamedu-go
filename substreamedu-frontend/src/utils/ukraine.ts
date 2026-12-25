const UKRAINE_TIME_ZONES = [
    'Europe/Kyiv', 'Europe/Kiev', 'Europe/Uzhgorod', 'Europe/Zaporozhye', 'Europe/Simferopol',
];

const CHOSEN_LANGUAGE_KEY = 'chosenFluentLanguage';

const browserLanguages = (): string[] =>
    typeof navigator === 'undefined' ? [] : [...(navigator.languages || []), navigator.language || ''];

/**
 * Tells whether the person is from Ukraine, by the device time zone or the browser languages.
 * Synchronous on purpose: a network lookup would flash Russian before it answers.
 */
export function isFromUkraine(): boolean {
    try {
        if (UKRAINE_TIME_ZONES.includes(Intl.DateTimeFormat().resolvedOptions().timeZone)) return true;
    } catch {
        // Fall through to the browser languages.
    }
    return browserLanguages().some(tag => /^uk\b|[-_]UA\b/i.test(tag));
}

export const isRussian = (code?: string | null): boolean => /^ru(\b|_|ssian)/i.test(code || '');

const isRussianFirstInBrowser = (): boolean => isRussian(browserLanguages()[0]);

/** The interface and the defaults are never Russian for people from Ukraine: they get Ukrainian instead. */
export function allowedLanguage(code: string): string {
    return isRussian(code) && isFromUkraine() ? 'uk' : code;
}

/** A translation language the person picked. In Ukraine Russian needs to be the first browser language. */
export const translationLanguage = (code: string): string => isRussianFirstInBrowser() ? code : allowedLanguage(code);

/** Marks the language as picked by hand: earlier versions saved the browser language without asking. */
export function rememberChosenLanguage(code: string): void {
    try {
        localStorage.setItem(CHOSEN_LANGUAGE_KEY, code);
    } catch { /* The choice still applies to this visit. */ }
}

/** The saved translation language, with Russian kept in Ukraine only if the person picked it. */
export const savedTranslationLanguage = (saved: string): string =>
    localStorage.getItem(CHOSEN_LANGUAGE_KEY) === saved ? translationLanguage(saved) : allowedLanguage(saved);

/** The language for hints and explanations, also when the person has not chosen one. */
export const nativeLanguage = (code?: string | null): string =>
    code ? translationLanguage(code) : allowedLanguage('ru');
