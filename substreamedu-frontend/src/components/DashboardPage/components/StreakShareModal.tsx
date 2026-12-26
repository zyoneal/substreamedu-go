import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useIntl, FormattedMessage } from 'react-intl';
import { Copy, Download, Check, Send, ExternalLink, FileText } from 'lucide-react';
import { Button } from '../../ui/button';
import { Modal } from '../../ui/modal';
import parts from '../../ui/windowParts.module.css';
import { drawPoster, loadPosterFonts, POSTER_HEIGHT, POSTER_ROOMS, POSTER_WIDTH, PosterRoom } from './streakPoster';
import styles from './StreakShareModal.module.css';

export interface StreakShareModalProps {
    isOpen: boolean;
    onClose: () => void;
    streakDays: number;
    totalWords: number;
    learningWords: number;
    dueToday: number;
    sessionCards?: number;
    reviewedToday?: boolean;
    weekDays?: boolean[];
}

export const StreakShareModal: React.FC<StreakShareModalProps> = ({
    isOpen,
    onClose,
    streakDays,
    totalWords,
    learningWords,
    dueToday,
    sessionCards,
    reviewedToday = false,
    weekDays,
}) => {
    const intl = useIntl();
    const [room, setRoom] = useState<PosterRoom>('open');
    const [isCopyingImage, setIsCopyingImage] = useState(false);
    const [copiedImageSuccess, setCopiedImageSuccess] = useState(false);
    const [copiedTextSuccess, setCopiedTextSuccess] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const getMotto = useCallback(
        (days: number): string => {
            if (days <= 2) {
                return intl.formatMessage({
                    id: 'streakShare.card.motto.start',
                    defaultMessage: 'One day at a time.',
                });
            }
            if (days <= 6) {
                return intl.formatMessage({
                    id: 'streakShare.card.motto.fire',
                    defaultMessage: 'Consistency builds fluency.',
                });
            }
            if (days <= 13) {
                return intl.formatMessage({
                    id: 'streakShare.card.motto.week',
                    defaultMessage: 'One-week milestone reached.',
                });
            }
            if (days <= 29) {
                return intl.formatMessage({
                    id: 'streakShare.card.motto.twoWeeks',
                    defaultMessage: 'Two-plus weeks of steady practice.',
                });
            }
            return intl.formatMessage({
                id: 'streakShare.card.motto.month',
                defaultMessage: 'Long-term habit established.',
            });
        },
        [intl]
    );

    const currentDayIndex = (new Date().getDay() + 6) % 7;
    const activeStreakCount = Math.min(streakDays, 7);

    const isDayActive = useCallback(
        (idx: number): boolean => {
            if (weekDays && weekDays.length === 7) return Boolean(weekDays[idx]);
            const endIdx = reviewedToday ? currentDayIndex : currentDayIndex - 1;
            const startIdx = Math.max(0, endIdx - activeStreakCount + 1);
            return idx >= startIdx && idx <= endIdx && activeStreakCount > 0;
        },
        [weekDays, reviewedToday, currentDayIndex, activeStreakCount]
    );

    const showToast = useCallback((msg: string) => {
        setToastMessage(msg);
        window.setTimeout(() => setToastMessage(null), 2400);
    }, []);

    const hasProgress = streakDays > 0 || totalWords > 0;

    const hasStreak = streakDays > 0;
    const title = hasStreak
        ? intl.formatMessage({ id: 'streakShare.title', defaultMessage: 'Share your streak' })
        : intl.formatMessage({ id: 'dashboard.stats.shareProgress', defaultMessage: 'Share progress' });
    const dictionary = intl.formatMessage({ id: 'nav.Dictionary', defaultMessage: 'Dictionary' });
    const wordCount = intl.formatNumber(totalWords);
    const wordLabel = intl.formatMessage({ id: 'dashboard.stats.totalWords', defaultMessage: 'words' }, { count: totalWords });
    const headline = hasStreak ? String(streakDays) : wordCount;
    const label = hasStreak
        ? intl.formatMessage({ id: 'dashboard.stats.streak', defaultMessage: 'day streak' }, { count: streakDays })
        : wordLabel;
    const roomLabels: Record<PosterRoom, string> = {
        open: intl.formatMessage({ id: 'window.yellow', defaultMessage: 'Yellow' }),
        video: intl.formatMessage({ id: 'window.blue', defaultMessage: 'Blue' }),
        film: intl.formatMessage({ id: 'window.red', defaultMessage: 'Red' }),
        city: intl.formatMessage({ id: 'window.night', defaultMessage: 'Night blue' }),
    };
    const motto = hasStreak ? getMotto(streakDays) : '';
    const week = hasStreak || weekDays?.some(Boolean)
        ? Array.from({ length: 7 }, (_, index) => {
            const date = new Date();
            date.setDate(date.getDate() - currentDayIndex + index);
            return intl.formatDate(date, { weekday: 'narrow' });
        })
        : [];
    const stats = [
        ...(hasStreak ? [{ label: wordLabel, value: totalWords }] : []),
        { label: intl.formatMessage({ id: 'dashboard.stats.learning', defaultMessage: 'Learning' }), value: learningWords },
        { label: intl.formatMessage({ id: 'dashboard.stats.dueToday', defaultMessage: 'Due today' }), value: sessionCards ?? dueToday },
    ].filter(stat => stat.value > 0);

    // What is shown is what is saved: one canvas, whose texts are also there for a screen reader.
    const canvas = useRef<HTMLCanvasElement>(null);
    const poster = {
        room, headline, label, motto,
        week: week.map((letter, index) => ({ letter, isActive: isDayActive(index) })),
        stats: stats.map(stat => ({ label: stat.label, value: intl.formatNumber(stat.value) })),
    };
    const drawing = JSON.stringify(poster);
    useEffect(() => {
        if (!isOpen || !hasProgress) return undefined;
        let isLeft = false;
        const draw = () => { if (!isLeft && canvas.current) drawPoster(canvas.current, JSON.parse(drawing)); };
        draw();
        loadPosterFonts(drawing).then(draw, () => undefined);
        return () => { isLeft = true; };
    }, [isOpen, hasProgress, drawing]);

    const handleDownloadPng = () => {
        if (!canvas.current) return;
        const link = document.createElement('a');
        link.download = hasStreak ? `substreamedu-streak-${streakDays}d.png` : 'substreamedu-vocabulary.png';
        link.href = canvas.current.toDataURL('image/png');
        link.click();
        showToast(intl.formatMessage({ id: 'streakShare.downloaded', defaultMessage: 'Image downloaded' }));
    };

    const handleCopyImage = async () => {
        if (!canvas.current) return;
        const poster = canvas.current;
        setIsCopyingImage(true);
        try {
            const blob = await new Promise<Blob | null>(resolve => { poster.toBlob(resolve, 'image/png'); });
            if (blob && navigator.clipboard && 'ClipboardItem' in window) {
                const ClipboardItemCtor = window.ClipboardItem;
                await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })]);
                setCopiedImageSuccess(true);
                showToast(intl.formatMessage({ id: 'streakShare.imageCopied', defaultMessage: 'Image copied to clipboard' }));
                window.setTimeout(() => setCopiedImageSuccess(false), 2000);
            } else {
                handleDownloadPng();
            }
        } catch {
            handleDownloadPng();
        } finally {
            setIsCopyingImage(false);
        }
    };

    const shareText = hasStreak
        ? intl.formatMessage({ id: 'streakShare.shareText', defaultMessage: 'Day {days} learning streak on SubStreamEdu — {words} words in my dictionary. https://substreamedu.com' }, { days: streakDays, words: wordCount })
        : `${dictionary} · ${wordCount} ${wordLabel} · https://substreamedu.com`;

    const handleCopyText = async () => {
        try {
            await navigator.clipboard.writeText(shareText);
            setCopiedTextSuccess(true);
            showToast(intl.formatMessage({ id: 'streakShare.textCopied', defaultMessage: 'Share text copied' }));
            window.setTimeout(() => setCopiedTextSuccess(false), 2000);
        } catch {
            showToast(intl.formatMessage({ id: 'streakShare.copyFailed', defaultMessage: 'Could not copy text' }));
        }
    };

    const handleShareTelegram = () => {
        const url = `https://t.me/share/url?url=${encodeURIComponent('https://substreamedu.com')}&text=${encodeURIComponent(shareText)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    const handleShareTwitter = () => {
        const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    return (
        <Modal isOpen={isOpen && hasProgress} onClose={onClose} size="xl" tone="open" ariaLabel={title}>
            <Modal.Header title={title} subtitle={<FormattedMessage id="streakShare.subtitle" defaultMessage="Export a clean progress card or share a summary." />} onClose={onClose} />
            <Modal.Body className={styles.body}>
                <canvas ref={canvas} className={styles.poster} width={POSTER_WIDTH} height={POSTER_HEIGHT}>
                    <span>{headline}</span> <span>{label}</span> <span>{motto}</span>
                    {stats.map(stat => <span key={stat.label}><b>{intl.formatNumber(stat.value)}</b> <span>{stat.label}</span></span>)}
                </canvas>
                <div className={parts.stack}>
                    <div>
                        <span className={parts.label}>{intl.formatMessage({ id: 'streakShare.surface', defaultMessage: 'Surface' })}</span>
                        <div className={parts.boxes}>
                            {POSTER_ROOMS.map(name => (
                                <button key={name} type="button" className={styles.color} data-room={name} aria-pressed={room === name}
                                    aria-label={roomLabels[name]} data-tip={roomLabels[name]} onClick={() => setRoom(name)}>
                                    {room === name && <Check size={24} aria-hidden="true" />}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <span className={parts.label}>{intl.formatMessage({ id: 'streakShare.export', defaultMessage: 'Export' })}</span>
                        <div className={styles.actions}>
                            <Button type="button" onClick={handleCopyImage} disabled={isCopyingImage}>
                                {copiedImageSuccess ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                                {copiedImageSuccess ? intl.formatMessage({ id: 'streakShare.imageDone', defaultMessage: 'Copied image' }) : intl.formatMessage({ id: 'streakShare.copyImage', defaultMessage: 'Copy image' })}
                            </Button>
                            <Button type="button" variant="secondary" onClick={handleDownloadPng}>
                                <Download aria-hidden="true" />{intl.formatMessage({ id: 'streakShare.savePng', defaultMessage: 'Save PNG' })}
                            </Button>
                            <Button type="button" variant="secondary" onClick={handleCopyText}>
                                {copiedTextSuccess ? <Check aria-hidden="true" /> : <FileText aria-hidden="true" />}
                                {copiedTextSuccess ? intl.formatMessage({ id: 'streakShare.textDone', defaultMessage: 'Copied text' }) : intl.formatMessage({ id: 'streakShare.copyText', defaultMessage: 'Copy text' })}
                            </Button>
                        </div>
                    </div>
                    <div>
                        <span className={parts.label}>{intl.formatMessage({ id: 'streakShare.share', defaultMessage: 'Share' })}</span>
                        <div className={styles.actions}>
                            <Button type="button" variant="secondary" onClick={handleShareTelegram}><Send aria-hidden="true" />Telegram</Button>
                            <Button type="button" variant="secondary" onClick={handleShareTwitter}><ExternalLink aria-hidden="true" />X / Twitter</Button>
                        </div>
                    </div>
                    <p role="status" className={styles.status}>{toastMessage}</p>
                </div>
            </Modal.Body>
        </Modal>
    );
};
