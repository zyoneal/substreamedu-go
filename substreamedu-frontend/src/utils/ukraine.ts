const UKRAINE_TIME_ZONES = [
    'Europe/Kyiv', 'Europe/Kiev', 'Europe/Uzhgorod', 'Europe/Zaporozhye', 'Europe/Simferopol',
];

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
    if (typeof navigator === 'undefined') return false;
    return [...(navigator.languages || []), navigator.language || '']
        .some(tag => /^uk\b|[-_]UA\b/i.test(tag));
}

export const isRussian = (code?: string | null): boolean => /^ru(\b|_|ssian)/i.test(code || '');

/** Russian is never shown to people from Ukraine: they get Ukrainian instead. */
export function allowedLanguage(code: string): string {
    return isRussian(code) && isFromUkraine() ? 'uk' : code;
}

/** The language for hints and explanations when the person has not chosen one. */
export const nativeLanguage = (code?: string | null): string => allowedLanguage(code || 'ru');
