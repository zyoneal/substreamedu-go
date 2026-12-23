import { useEffect, useState } from 'react';

type Draft = { groupId: string; text: string; saving: boolean };

export function useTeacherDrafts() {
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const values = Object.values(drafts);
    return {
        busy: values.some(draft => draft.saving),
        dirty: values.length > 0,
        hasDraft: (groupId: string) => values.some(draft => draft.groupId === groupId),
        review(groupId: string, assignmentId: string, studentId: string) {
            const key = JSON.stringify([groupId, assignmentId, studentId]);
            return {
                draft: drafts[key]?.text,
                updateDraft(text?: string, saving = false) {
                    setDrafts(current => {
                        const next = { ...current };
                        if (text === undefined) delete next[key];
                        else next[key] = { groupId, text, saving };
                        return next;
                    });
                },
            };
        },
    };
}

export function useUnsavedWarning(dirty: boolean) {
    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = true;
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);
}
