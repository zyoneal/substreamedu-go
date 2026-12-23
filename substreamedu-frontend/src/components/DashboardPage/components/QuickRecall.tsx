import React, { useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Check, Zap } from 'lucide-react';
import { DictionaryService } from '../../../services/DictionaryService';
import { CURATED_GUEST_CARDS } from '../../LearningPage/utils/guestMiniSession';
import { Button, Skeleton } from '../../ui';
import styles from '../css/DashboardPage.module.css';

type RecallState = 'idle' | 'pending' | 'failed' | 'done' |
    { word: string; answer: string; example: boolean; revealed: boolean };

export function QuickRecall({ beginner }: { beginner: boolean }) {
    const intl = useIntl();
    const [state, setState] = useState<RecallState>('idle');
    const busy = useRef(false);
    async function start() {
        if (busy.current) return;
        busy.current = true;
        setState('pending');
        try {
            const sample = beginner ? null : await DictionaryService.fetchQuickRecall();
            const card = CURATED_GUEST_CARDS[0];
            setState({
                word: sample?.word || card.word,
                answer: sample?.answer || intl.formatMessage({ id: 'homePage.intro.meaning', defaultMessage: card.definition }),
                example: !sample,
                revealed: false,
            });
        } catch {
            setState('failed');
        } finally {
            busy.current = false;
        }
    }
    return (
        <div className={styles.planRow} aria-busy={state === 'pending'}>
            <Zap size={18} aria-hidden="true" />
            <div className={styles.planText} aria-live="polite">
                {state === 'pending' ? <Skeleton variant="line" />
                : state === 'done' ? <strong><FormattedMessage id="plan.done" defaultMessage="Exercise complete" /></strong>
                : typeof state === 'object' ? <>
                    <span>{state.example && <FormattedMessage id="plan.example" defaultMessage="Example · " />}
                        <FormattedMessage id="plan.recall" defaultMessage="Recall the meaning" /></span>
                    <strong>{state.word}</strong>
                    {state.revealed && <span>{state.answer}</span>}
                </> : state === 'failed' ? <FormattedMessage id="plan.failed" defaultMessage="Could not load a phrase" />
                : <FormattedMessage id="plan.short" defaultMessage="Short on time?" />}
            </div>
            {state === 'done' ? <Check size={18} aria-hidden="true" />
                : typeof state === 'object' ? (
                    <Button variant="secondary" onClick={() => setState(state.revealed ? 'done' : { ...state, revealed: true })}>
                        {state.revealed ? <FormattedMessage id="plan.finish" defaultMessage="Done" />
                            : <FormattedMessage id="plan.show" defaultMessage="Show meaning" />}
                    </Button>
                ) : <Button disabled={state === 'pending'} onClick={start}>
                    {state === 'failed' ? <FormattedMessage id="plan.retry" defaultMessage="Retry" />
                        : <FormattedMessage id="plan.one" defaultMessage="One phrase" />}
                </Button>}
        </div>
    );
}
