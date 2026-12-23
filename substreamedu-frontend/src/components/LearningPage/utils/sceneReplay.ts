import { persistentVideoUrl, videoSeconds } from '../../../utils/videoTimestampUtils';

export interface SceneSource {
    resourceName?: string;
    sourceUrl?: string | null;
    timestampSec?: number | null;
}

export function resolveScene({ resourceName, sourceUrl, timestampSec }: SceneSource) {
    const start = videoSeconds(timestampSec ?? undefined);
    if (start === undefined) return null;
    const src = persistentVideoUrl(sourceUrl ?? undefined);
    const id = resourceName?.trim().match(/^yt:([\w-]{11})$/)?.[1];
    if (!src) return id ? { start, videoId: id } : null;

    const url = new URL(src);
    if (/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(url.hostname)) {
        const videoId = url.searchParams.get('v') ||
            url.pathname.match(/^\/(?:embed\/|shorts\/|live\/)?([\w-]{11})\/?$/)?.[1] || id;
        return videoId && /^[\w-]{11}$/.test(videoId) ? { start, videoId } : null;
    }
    return { start, src };
}
