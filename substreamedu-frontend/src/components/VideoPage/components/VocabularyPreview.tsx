import React, { useMemo, useRef, useState } from 'react';
import { BookOpen, Play, X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Button } from '../../ui/button';
import { isEnglishLexiconLoaded, preloadEnglishLexicon } from '../../../utils/englishLexicon';
import { formatTimestampSec } from '../../../utils/videoTimestampUtils';
import { analyzeCoverage, CoverageCue, CoverageItem, looksEnglish } from '../utils/subtitleCoverage';
import styles from './VocabularyPreview.module.css';

interface Props {
    cues: CoverageCue[] | null;
    items?: CoverageItem[];
    error: boolean;
    onPause: () => void;
    onPlay: (seconds: number) => void;
}

export function VocabularyPreview({ cues, items, error, onPause, onPlay }: Props) {
    const intl = useIntl();
    const label = (key: string) => intl.formatMessage({ id: 'coverage.' + key });
    const dialog = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(false);
    const [lexicon, setLexicon] = useState<'loading' | 'ready' | 'error'>('loading');
    const result = useMemo(() => {
        if (!open || !cues?.length || !items || lexicon !== 'ready' || !looksEnglish(cues)) return null;
        return analyzeCoverage(cues, items);
    }, [open, cues, items, lexicon]);

    const show = () => {
        onPause();
        dialog.current?.showModal();
        setOpen(true);
        setLexicon('loading');
        void preloadEnglishLexicon().then(() => setLexicon(isEnglishLexiconLoaded() ? 'ready' : 'error'));
    };

    const status = !cues?.length ? 'subtitles' : error || lexicon === 'error' ? 'error'
        : !items || lexicon === 'loading' ? 'loading' : !result?.total ? 'subtitles' : null;

    return (
        <div className={styles.trigger} onKeyDown={event => event.stopPropagation()}>
            <Button type="button" variant="secondary" aria-haspopup="dialog" onClick={show}>
                <BookOpen aria-hidden="true" />{label('title')}
            </Button>
            <dialog ref={dialog} className={styles.dialog} aria-label={label('title')} aria-modal="true"
                onClose={() => setOpen(false)}>
                <header>
                    <h2>{label('title')}</h2>
                    <Button variant="ghost" size="icon" aria-label={label('close')} onClick={() => dialog.current?.close()}>
                        <X aria-hidden="true" />
                    </Button>
                </header>
                {status || !result ? <p role="status" className="mt-4">{label(status || 'subtitles')}</p> : (
                    <>
                        <div className={`${styles.totals} text-sm text-body`}>
                            <span>{label('total')} · {intl.formatNumber(result.total)}</span>
                            <span>{label('unique')} · {intl.formatNumber(result.unique)}</span>
                        </div>
                        {result.hasWords ? (
                            <>
                                <dl>
                                    {(['mastered', 'learning', 'other'] as const).map(key => {
                                        const share = result[key] / result.total;
                                        return <div key={key} className={styles.row}>
                                            <dt>{label(key)}</dt>
                                            <dd className="tabular-nums">
                                                <span className="text-mute">{intl.formatNumber(result[key])}</span>
                                                <strong>{intl.formatNumber(share, { style: 'percent', maximumFractionDigits: 1 })}</strong>
                                            </dd>
                                            <div className={styles.track} aria-hidden="true">
                                                <div style={{ width: share * 100 + '%' }} />
                                            </div>
                                        </div>;
                                    })}
                                </dl>
                                <p className="text-sm text-mute">{label('note')}</p>
                            </>
                        ) : <p className="mt-4 text-body">{label('empty')}</p>}
                        {result.phrases.length > 0 && (
                            <section className="mt-5">
                                <h3>{label('phrases')}</h3>
                                {result.phrases.map(phrase => (
                                    <Button key={phrase.text} type="button" variant="ghost" className={styles.phrase}
                                        onClick={() => {
                                            dialog.current?.close();
                                            onPlay(phrase.start);
                                        }}>
                                        <span lang="en">{phrase.text}</span>
                                        <span className="text-mute">×{phrase.count}</span>
                                        <span className="sr-only">{label('play')}</span>
                                        <Play aria-hidden="true" />
                                        <span className="font-mono">{formatTimestampSec(phrase.start)}</span>
                                    </Button>
                                ))}
                            </section>
                        )}
                    </>
                )}
            </dialog>
        </div>
    );
}
