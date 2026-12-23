import { AnalyticsService } from './AnalyticsService';
import { SubtitleService } from './SubtitleService';

export async function savePersonalWord(
    data: Parameters<typeof SubtitleService.processHighlightedTextAfterTranslation>[0],
    source: 'content' | 'pending_autosave' = 'content',
) {
    AnalyticsService.trackSaveWord({ source, status: 'attempt' });
    let saved;
    try {
        saved = await SubtitleService.processHighlightedTextAfterTranslation(data);
        if (!Number.isSafeInteger(saved?.id) || saved.id <= 0) {
            throw new Error('Dictionary did not confirm the saved word');
        }
    } catch (error) {
        AnalyticsService.trackSaveWord({ source, status: 'failed' });
        throw error;
    }
    if (!saved.alreadyExists) {
        AnalyticsService.trackSaveWord({ source, status: 'success' });
    }
    return saved;
}
