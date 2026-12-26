import React, { useMemo, useState } from 'react';
import { BookOpen, Play } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Button } from '../../ui/button';
import { Modal } from '../../ui/modal';
import parts from '../../ui/windowParts.module.css';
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
    const [open, setOpen] = useState(false);
    const [lexicon, setLexicon] = useState<'loading' | 'ready' | 'error'>('loading');
    const result = useMemo(() => {
        if (!open || !cues?.length || !items || lexicon !== 'ready' || !looksEnglish(cues)) return null;
        return analyzeCoverage(cues, items);
    }, [open, cues, items, lexicon]);

    const show = () => {
        onPause();
        setOpen(true);
        setLexicon('loading');
        void preloadEnglishLexicon().then(() => setLexicon(isEnglishLexiconLoaded() ? 'ready' : 'error'));
    };

    const status = !cues?.length ? 'subtitles' : error || lexicon === 'error' ? 'error'
        : !items || lexicon === 'loading' ? 'loading' : !result?.total ? 'subtitles' : null;

    return (
        <>
            <div className={styles.trigger} onKeyDown={event => event.stopPropagation()}>
                <Button type="button" variant="secondary" aria-haspopup="dialog" onClick={show}>
                    <BookOpen aria-hidden="true" />{label('title')}
                </Button>
            </div>
            <Modal isOpen={open} onClose={() => setOpen(false)} size="md" tone="city">
                <Modal.Header title={label('title')} onClose={() => setOpen(false)}
                    subtitle={!status && result ? `${label('total')} · ${intl.formatNumber(result.total)}, ${label('unique')} · ${intl.formatNumber(result.unique)}` : undefined} />
                <Modal.Body className={parts.stack}>
                    {status || !result ? <p role="status" className={parts.lead}>{label(status || 'subtitles')}</p> : (
                        <>
                            {result.hasWords ? (
                                <>
                                    <dl className={styles.shares}>
                                        {(['mastered', 'learning', 'other'] as const).map(key => {
                                            const share = result[key] / result.total;
                                            return <div key={key} className={styles.share} data-share={key}>
                                                <dt><span>{label(key)}</span> · {intl.formatNumber(result[key])}</dt>
                                                <dd>{intl.formatNumber(share, { style: 'percent', maximumFractionDigits: 1 })}</dd>
                                                <div className={styles.track} style={{ '--share': share } as React.CSSProperties} aria-hidden="true" />
                                            </div>;
                                        })}
                                    </dl>
                                    <p className={parts.quiet}>{label('note')}</p>
                                </>
                            ) : <p className={parts.lead}>{label('empty')}</p>}
                            {result.phrases.length > 0 && (
                                <section>
                                    <h3 className={`${parts.heading} ${styles.phrases}`}>{label('phrases')}</h3>
                                    <ul className={parts.list}>
                                        {result.phrases.map(phrase => (
                                            <li key={phrase.text} className={parts.line}>
                                                <button type="button" className={parts.row} onClick={() => {
                                                    setOpen(false);
                                                    onPlay(phrase.start);
                                                }}>
                                                    <span><b lang="en">{phrase.text}</b></span>
                                                    <span>×{phrase.count}</span>
                                                    <span className={parts.time}>{formatTimestampSec(phrase.start)}</span>
                                                    <span className="sr-only">{label('play')}</span>
                                                    <Play size={20} aria-hidden="true" />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            )}
                        </>
                    )}
                </Modal.Body>
            </Modal>
        </>
    );
}
