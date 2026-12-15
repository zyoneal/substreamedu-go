import { useCallback, useEffect, useRef, useState } from 'react';
import { account, AccountChanged, deliver, enqueue, pending, Review, ReviewStorageError } from '../../../services/reviewQueue';
import { AnalyticsService } from '../../../services/AnalyticsService';

type Status = 'idle' | 'sending' | 'offline' | 'error' | 'storage' | 'reload' | 'conflict';
type Job = () => Promise<void>;

export function reviewId() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    return Array.from(bytes, (b, i) =>
        ([4, 6, 8, 10].includes(i) ? '-' : '') + b.toString(16).padStart(2, '0')).join('');
}

export type RepeatRef = Pick<Review, 'id' | 'reviewId' | 'expectedReviews'>;

export function useReviewSync(restore: (recovered?: RepeatRef[]) => Promise<void>, clearSnapshot: () => void) {
    const [status, setStatus] = useState<Status>('idle');
    const owner = useRef<string | null | undefined>();
    const busy = useRef(false);
    const mounted = useRef(false);
    const switched = useRef(false);
    const job = useRef<Job>();
    const conflict = useRef<string>();
    // Keep completed batches while a conflict is acknowledged or the fresh deck is retried.
    const delivered = useRef(new Map<string, Awaited<ReturnType<typeof deliver>>>());

    const ensureOwner = useCallback(() => {
        if (switched.current || owner.current !== account()) {
            switched.current = true;
            clearSnapshot();
            throw new AccountChanged();
        }
    }, [clearSnapshot]);

    const retry = useCallback(async () => {
        if (busy.current || !job.current) return;
        busy.current = true;
        setStatus('sending');
        try {
            await job.current();
            ensureOwner();
            if (conflict.current) setStatus('conflict');
            else {
                job.current = undefined;
                setStatus('idle');
            }
        } catch (error) {
            setStatus(switched.current || error instanceof AccountChanged ? 'reload' :
                error instanceof ReviewStorageError ? 'storage' :
                navigator.onLine === false ? 'offline' : 'error');
        } finally {
            busy.current = false;
        }
    }, [ensureOwner]);

    const recover = useCallback(async (force: boolean) => {
        if (owner.current === undefined) owner.current = account();
        ensureOwner();
        const user = owner.current;
        const batches = user ? pending(user) : [];
        if (!force && !batches.length) return restore();

        const repeats: RepeatRef[] = [];
        const removals: Array<() => void> = [];
        for (const batch of batches) {
            const id = batch[0].reviewId;
            const previous = delivered.current.get(id);
            const result = previous ?? await deliver(user!, batch);
            if (!mounted.current) return;
            ensureOwner();
            delivered.current.set(id, result);
            if (result.conflict && !previous) {
                conflict.current = id;
                return;
            }
            for (const { id, reviewId, expectedReviews, rating } of batch) {
                if (result.repeat.has(id)) repeats.push({ id, reviewId, expectedReviews });
                AnalyticsService.trackReviewWord({ status: 'success', rating, reviewId });
            }
            removals.push(result.remove);
        }
        if (!mounted.current) return;
        await restore(repeats);
        ensureOwner();
        if (mounted.current) removals.forEach(remove => remove());
        delivered.current.clear();
    }, [ensureOwner, restore]);

    useEffect(() => {
        mounted.current = true;
        if (!job.current) {
            job.current = () => recover(false);
            void retry();
        }
        const changed = () => {
            try { ensureOwner(); } catch { setStatus('reload'); }
        };
        window.addEventListener('storage', changed);
        return () => {
            mounted.current = false;
            window.removeEventListener('storage', changed);
        };
    }, [recover, retry, ensureOwner]);

    useEffect(() => {
        if (status !== 'offline' && status !== 'error') return;
        window.addEventListener('online', retry);
        return () => window.removeEventListener('online', retry);
    }, [status, retry]);

    const submit = useCallback((batch: Review[], confirmed: (repeat: Set<number>) => void) => {
        if (job.current || busy.current) return;
        const user = owner.current;
        if (!user || batch.some(r => !Number.isInteger(r.expectedReviews) || r.expectedReviews < 0)) {
            setStatus('reload');
            return;
        }
        let stored = false;
        job.current = async () => {
            ensureOwner();
            if (!stored) {
                enqueue(user, batch);
                stored = true;
            }
            const result = await deliver(user, batch);
            if (!mounted.current) return;
            ensureOwner();
            if (result.conflict) {
                delivered.current.set(batch[0].reviewId, result);
                conflict.current = batch[0].reviewId;
                return;
            }
            confirmed(result.repeat);
            for (const item of batch) {
                AnalyticsService.trackReviewWord({ status: 'success', rating: item.rating, reviewId: item.reviewId });
            }
            result.remove();
        };
        void retry();
    }, [ensureOwner, retry]);

    const resume = () => {
        if (status === 'reload') return window.location.reload();
        if (conflict.current) {
            conflict.current = undefined;
            job.current = () => recover(true);
        }
        void retry();
    };
    return { status, submit, resume };
}
