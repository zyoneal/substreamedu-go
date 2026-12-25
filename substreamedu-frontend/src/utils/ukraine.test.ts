import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { resolveBrowserLocale } from '../locales/homeTranslations';
import { getNativeExplanation } from './grammarDetector';
import { getRecommendedLanguages, getSortedLanguages } from './languageUtils';
import { isFromUkraine, nativeLanguage, rememberChosenLanguage, savedTranslationLanguage } from './ukraine';

const from = (timeZone: string, languages: string[]) => {
    jest.spyOn(Intl, 'DateTimeFormat').mockReturnValue({ resolvedOptions: () => ({ timeZone }) } as Intl.DateTimeFormat);
    jest.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);
    jest.spyOn(navigator, 'language', 'get').mockReturnValue(languages[0]);
};
afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
});

describe.each([
    ['time zone', 'Europe/Kiev', ['ru-RU', 'en']],
    ['region', 'Europe/Berlin', ['ru-UA']],
    ['second browser language', 'Europe/Warsaw', ['ru-RU', 'uk-UA']],
])('a person from Ukraine, by %s', (_sign, zone, languages) => {
    beforeEach(() => from(zone, languages));

    it('gets Ukrainian by default and can pick Russian for translations only', () => {
        expect(isFromUkraine()).toBe(true);
        expect(resolveBrowserLocale()).toBe('uk');
        expect(nativeLanguage('')).toBe('uk');
        expect(getSortedLanguages('', 'US', languages[0]).map(language => language.code)).toContain('ru');
        expect(getRecommendedLanguages('ru', 'RU', 'ru-RU').map(language => language.code)).not.toContain('ru');
        const ukrainian = getNativeExplanation('third_conditional', 'uk');
        expect(getNativeExplanation('third_conditional')).toBe(ukrainian);

        expect(savedTranslationLanguage('ru')).toBe('uk');
        rememberChosenLanguage('ru');
        expect(savedTranslationLanguage('ru')).toBe('ru');
        expect(nativeLanguage('ru')).toBe('ru');
        expect(getNativeExplanation('third_conditional', 'ru')).not.toBe(ukrainian);
        expect(resolveBrowserLocale()).toBe('uk');
    });
});

it.each([[['uk-UA', 'en']], [['uk-UA', 'ru-RU', 'en']], [['en-US', 'ru']]])('has no Russian at all in Ukraine unless it is the first browser language: %j', languages => {
    from('Europe/Kyiv', languages);
    rememberChosenLanguage('ru');
    expect(savedTranslationLanguage('ru')).toBe('uk');
    expect(nativeLanguage('ru')).toBe('uk');
    expect(getSortedLanguages('', 'UA', languages[0]).map(language => language.code)).not.toContain('ru');
});

it('keeps other browser languages in Ukraine', () => {
    from('Europe/Kyiv', ['en-US']);
    expect(resolveBrowserLocale()).toBe('en');
    expect(nativeLanguage('pl')).toBe('pl');
});

it('leaves Russian to everyone else', () => {
    from('Asia/Almaty', ['ru-RU', 'en']);
    expect(resolveBrowserLocale()).toBe('ru');
    expect(nativeLanguage('')).toBe('ru');
    expect(getSortedLanguages('', 'KZ', 'ru-RU').map(language => language.code)).toContain('ru');
});

it('has no hard-coded Russian fallback that skips the check', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return files(path);
        return /\.tsx?$/.test(name) && !/\.test\./.test(name) && name !== 'ukraine.ts' ? [path] : [];
    });
    const fallbacks = files(join(__dirname, '..')).filter(path =>
        /(\|\||\?\?|[^=!]=)\s*['"]ru['"]/.test(readFileSync(path, 'utf8')));
    expect(fallbacks).toEqual([]);
});
