import { useEffect, useState, useRef } from 'react';
import { videoSeconds } from '../utils/videoTimestampUtils';
import { confirmWordSave } from './confirmWordSave';
import { useQueryClient } from '@tanstack/react-query';
import { AuthService } from '../services/AuthService';
import { GuestLimitService } from '../services/GuestLimitService';
import { SubtitleService } from '../services/SubtitleService';
import { AnalyticsService } from '../services/AnalyticsService';
import { debugLog, debugError } from '../utils/debug';

export const usePendingWordAutoSave = (isLoggedIn: boolean) => {
    const queryClient = useQueryClient();
    const [savedNotification, setSavedNotification] = useState<string | null>(null);
    const isProcessingRef = useRef(false);

    useEffect(() => {
        if (!isLoggedIn || !AuthService.getUserEmail()) {
            return;
        }

        const pending = GuestLimitService.getPendingSaveWord();
        if (!pending || isProcessingRef.current) {
            return;
        }

        isProcessingRef.current = true;

        // LoginPage handles navigation. Never read a different player's session on retry.
        const sourceUrl = pending.videoUrl;
        const timestampSec = videoSeconds(pending.timecode);

        const executeAutoSave = async () => {
            try {
                debugLog('Auto-saving pending word after login:', pending.highlightedText);
                const saved = await SubtitleService.processHighlightedTextAfterTranslation({
                    sourceUrl,
                    timestampSec,
                    resourceName: pending.resourceName || 'Unknown Resource',
                    highlightedText: pending.highlightedText,
                    context: pending.context || pending.highlightedText,
                    extendedContext: pending.extendedContext,
                    translation: pending.translation || '',
                    note: pending.note || '',
                    transcription: pending.transcription || null,
                    definition: pending.definition || null,
                    imageUrl: pending.imageUrl || null,
                });

                confirmWordSave(pending, !!saved.alreadyExists);

                // Invalidate dictionary queries so UI immediately sees the saved word
                queryClient.invalidateQueries({ queryKey: ['dictionaryItems'] });
                queryClient.invalidateQueries({ queryKey: ['dictionaryResources'] });

                const successMsg = saved.alreadyExists
                    ? `"${pending.highlightedText}" is already in your dictionary.`
                    : `Saved "${pending.highlightedText}" to your dictionary!`;
                setSavedNotification(successMsg);
                GuestLimitService.clearPendingSaveWord();
                // Automatically clear notification after 5s
                setTimeout(() => {
                    setSavedNotification(null);
                }, 5000);
            } catch (err) {
                debugError('Failed to auto-save pending word:', err);
                AnalyticsService.trackSaveWord({
                    text: pending.highlightedText,
                    translation: pending.translation || undefined,
                    resourceName: pending.resourceName,
                    status: 'failed',
                });
            } finally {
                isProcessingRef.current = false;
            }
        };

        executeAutoSave();
    }, [isLoggedIn, queryClient]);

    return { savedNotification, setSavedNotification };
};
