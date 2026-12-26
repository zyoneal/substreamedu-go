import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const SAVED_MS = 900;
/** Safari paints the end of saving before the page closes the popover, so a close this soon after it still means "saved". */
const CLOSE_MS = 500;

/**
 * The pages close the popover as soon as a word is saved. It stays a moment longer to say so,
 * unless the visitor has closed it before the answer came.
 */
export function useSavedMoment<T extends { isSaving?: boolean; selectedText?: string | null }>(props: T, isVisible: boolean) {
    const last = useRef<T | null>(null);
    const saving = useRef<{ word: T['selectedText']; endedAt: number | null } | null>(null);
    const isDismissed = useRef(false);
    const [saved, setSaved] = useState<T | null>(null);

    useLayoutEffect(() => {
        if (isVisible) {
            last.current = props;
            if (props.isSaving) saving.current = { word: props.selectedText, endedAt: null };
            else if (saving.current && saving.current.word !== props.selectedText) saving.current = null;
            else if (saving.current) saving.current.endedAt ??= Date.now();
            setSaved(null);
            return;
        }
        const endedAt = saving.current?.endedAt ?? Date.now();
        if (last.current && saving.current && Date.now() - endedAt < CLOSE_MS && !isDismissed.current) setSaved(last.current);
        last.current = null;
        saving.current = null;
        isDismissed.current = false;
    }, [isVisible, props]);
    useEffect(() => {
        if (!saved) return undefined;
        const timer = setTimeout(() => setSaved(null), SAVED_MS);
        return () => clearTimeout(timer);
    }, [saved]);

    return { saved: isVisible ? null : saved, dismiss: () => { isDismissed.current = true; } };
}
