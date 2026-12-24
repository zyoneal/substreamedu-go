import { useEffect, useState } from 'react';
import { YouTubeService, extractRawYouTubeId } from '../services/YouTubeService';

/** A readable source name: videos are stored by id, so their title is looked up. */
export function useSourceTitle(source = ''): string {
    const [resolved, setResolved] = useState({ source, title: source });

    useEffect(() => {
        if (!extractRawYouTubeId(source)) return;
        let active = true;
        YouTubeService.resolveTitleIfYouTubeId(source).then(title => {
            if (active && title) setResolved({ source, title });
        });
        return () => { active = false; };
    }, [source]);

    return resolved.source === source ? resolved.title : source;
}
