import { useCallback, useEffect, useState } from 'react';
import { GroupService, LearningGroup } from '../../services/GroupService';

type Availability = 'checking' | 'available' | 'checkFailed' | 'assigned' | 'retry' | { dueAt?: string };

export function useAssignmentAvailability(lessonId: string, groups?: LearningGroup[]) {
    const [status, setStatus] = useState<Record<string, Availability>>({});
    const mark = useCallback((id: string, value: Availability) => {
        setStatus(current => ({ ...current, [id]: value }));
    }, []);
    const lookup = useCallback(async (id: string) => {
        const list = await GroupService.listGroupAssignments(id);
        return list.find(item => item.lessonId === lessonId);
    }, [lessonId]);
    const check = useCallback(async (id: string) => {
        mark(id, 'checking');
        try {
            const item = await lookup(id);
            mark(id, item ? { dueAt: item.dueAt } : 'available');
        } catch {
            mark(id, 'checkFailed');
        }
    }, [lookup, mark]);

    useEffect(() => {
        if (!groups) return;
        let active = true;
        const queue = groups.slice();
        async function worker() {
            while (active && queue.length) {
                const group = queue.shift();
                if (group) await check(group.id);
            }
        }
        // Limit concurrent requests for teachers with many classes.
        for (let i = 0; i < Math.min(4, groups.length); i++) void worker();
        return () => { active = false; };
    }, [check, groups]);

    const available = (id: string) => status[id] === 'available' || status[id] === 'retry';
    return { status, available, check, mark, lookup };
}
