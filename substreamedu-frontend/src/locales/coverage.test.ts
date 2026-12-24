import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { getLocaleMessages } from './homeTranslations';

const SOURCE = join(__dirname, '..');
const DECLARATION = /\bid\s*[=:]\s*\{?\s*(['"])([\w.]+)\1\s*\}?\s*,?\s*defaultMessage/g;
/** Brand names that read the same in every language. */
const SAME_EVERYWHERE = ['dictionary.categories.youtube', 'homePage.faq.q1.item1Title', 'paymentPage.premium.name', 'profile.planPremium'];

const sources = (dir: string): string[] => readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
});

const usedIds = Array.from(new Set(sources(SOURCE).flatMap(path =>
    Array.from(readFileSync(path, 'utf8').matchAll(DECLARATION), match => match[2]))));

/** Placeholders and tags the code fills in: a translation has to keep them all. */
const slots = (message: string) => Array.from(new Set(message.match(/\{\w+(?=[,}])|<\/?\w+>/g) || [])).sort();

describe.each(['ru', 'uk'] as const)('%s interface', locale => {
    const english = getLocaleMessages('en');
    const messages = getLocaleMessages(locale);

    it('translates every message the code shows', () => {
        expect(usedIds.length).toBeGreaterThan(300);
        expect(usedIds.filter(id => !SAME_EVERYWHERE.includes(id)
            && (!messages[id] || messages[id] === english[id]))).toEqual([]);
    });

    it('keeps placeholders and tags', () => {
        const broken = Object.keys(messages).filter(id => {
            if (!english[id] || messages[id] === english[id]) return false;
            const own = slots(messages[id]);
            return slots(english[id]).some(slot => !own.includes(slot));
        });
        expect(broken).toEqual([]);
    });
});
