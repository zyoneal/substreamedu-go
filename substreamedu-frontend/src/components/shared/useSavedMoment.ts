import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const SAVED_MS = 900;

/**
 * The pages close the popover as soon as a word is saved. It stays a moment longer to say so,
 * unless the visitor has closed it before the answer came.
 */
export function useSavedMoment<T extends { isSaving?: boolean }>(props: T, isVisible: boolean) {
    const last = useRef<T | null>(null);
    const isDismissed = useRef(false);
    const [saved, setSaved] = useState<T | null>(null);

    useLayoutEffect(() => {
        if (isVisible) {
            last.current = props;
            setSaved(null);
            return;
        }
        if (last.current?.isSaving && !isDismissed.current) setSaved(last.current);
        last.current = null;
        isDismissed.current = false;
    }, [isVisible, props]);
    useEffect(() => {
        if (!saved) return undefined;
        const timer = setTimeout(() => setSaved(null), SAVED_MS);
        return () => clearTimeout(timer);
    }, [saved]);

    return { saved: isVisible ? null : saved, dismiss: () => { isDismissed.current = true; } };
}
