import { LanguageConfig, REGION_CONFIG, SUPPORTED_LANGUAGES } from '../constants/languageConfig';
import { browserHasRussian, isFromUkraine } from './ukraine';

export const getRecommendedLanguages = (
    currentUiLanguage: string,
    detectedRegion: string = 'US', 
    browserLanguage: string = 'en'
): LanguageConfig[] => {
    const recommendedSet = new Set<string>();

    if (currentUiLanguage && currentUiLanguage !== 'en') {
        recommendedSet.add(currentUiLanguage);
    }

    const regionConfig = REGION_CONFIG[detectedRegion];

    if (regionConfig) {
        const { primary, sensitive } = regionConfig;

        const isSensitive = sensitive.includes(primary);

        if ((!isSensitive || primary === currentUiLanguage) && primary !== 'en') {
            recommendedSet.add(primary);
        }
    }

    const browserLangCode = browserLanguage.split('-')[0].toLowerCase();
    const showRussian = browserLangCode === 'ru' && detectedRegion !== 'UA' && !isFromUkraine();

    return SUPPORTED_LANGUAGES.filter(lang => {
        if (lang.code === 'en') {
            return false;
        }
        if (lang.code === 'ru') {
            return showRussian;
        }
        return recommendedSet.has(lang.code);
    });
};

export const getSortedLanguages = (
    currentUiLanguage: string,
    detectedRegion: string = 'US',
    browserLanguage: string = 'en'
): LanguageConfig[] => {
    const browserLangCode = browserLanguage.split('-')[0].toLowerCase();
    // In Ukraine Russian is never recommended, but it can be picked from the full list if the browser has it.
    const showRussian = detectedRegion === 'UA' || isFromUkraine() ? browserHasRussian() : browserLangCode === 'ru';

    const languages = SUPPORTED_LANGUAGES.filter(lang => {
        if (lang.code === 'en') {
            return false;
        }
        if (lang.code === 'ru') {
            return showRussian;
        }
        return true;
    });

    return languages.sort((a, b) => {
        const locale = (currentUiLanguage && currentUiLanguage !== 'en') ? currentUiLanguage : 'en';
        return new Intl.Collator(locale).compare(a.label, b.label);
    });
};
