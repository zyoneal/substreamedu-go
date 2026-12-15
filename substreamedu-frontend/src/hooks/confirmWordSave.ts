import { AnalyticsService } from '../services/AnalyticsService';
import type { SaveWordData } from './useDictionary';

/** Called only after the personal dictionary API confirms a save. */
export function confirmWordSave(
    word: Pick<SaveWordData, 'highlightedText' | 'translation' | 'resourceName'>,
    alreadyExists: boolean,
) {
    if (!alreadyExists) {
        AnalyticsService.trackSaveWord({
            text: word.highlightedText,
            translation: word.translation || undefined,
            resourceName: word.resourceName,
            status: 'success',
        });
    }
    try {
        localStorage.setItem('substreamedu_onboarding_completed', 'true');
    } catch {
        // The current page can still complete onboarding when storage is unavailable.
    }
    window.dispatchEvent(new CustomEvent('substreamedu:onboarding_completed'));
}
