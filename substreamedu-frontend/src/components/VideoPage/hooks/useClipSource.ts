import { useEffect, useState } from 'react';
import { axiosService } from '../../../services/AxiosService';
import { debugError } from '../../../utils/debug';

/**
 * Loads a protected clip and returns an object URL for a <video> element,
 * which cannot send the Authorization header itself.
 */
export const useClipSource = (clipUrl: string | null): { source: string | null; failed: boolean } => {
    const [source, setSource] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setSource(null);
        setFailed(false);
        if (!clipUrl) return;

        const controller = new AbortController();
        let objectUrl: string | null = null;
        axiosService.get<Blob>(clipUrl, { responseType: 'blob', signal: controller.signal })
            .then(({ data }) => {
                if (controller.signal.aborted) return;
                objectUrl = URL.createObjectURL(data);
                setSource(objectUrl);
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                debugError('Failed to load clip:', error);
                setFailed(true);
            });

        return () => {
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [clipUrl]);

    return { source, failed };
};
