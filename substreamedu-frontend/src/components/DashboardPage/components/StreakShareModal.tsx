import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useIntl, FormattedMessage } from 'react-intl';
import X from 'lucide-react/dist/esm/icons/x';
import Copy from 'lucide-react/dist/esm/icons/copy';
import Download from 'lucide-react/dist/esm/icons/download';
import Check from 'lucide-react/dist/esm/icons/check';
import Share2 from 'lucide-react/dist/esm/icons/share-2';
import Send from 'lucide-react/dist/esm/icons/send';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import styles from './StreakShareModal.module.css';

export type StreakTheme = 'solar' | 'cosmic' | 'onyx' | 'emerald';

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

/**
 * Quiet monochrome/accent flame mark — zero raw hex or multi-stop neon gradients.
 */
export const VectorFlameIcon: React.FC<{
    theme?: StreakTheme;
    size?: number;
    className?: string;
}> = ({ size = 28, className = '' }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
    >
        <path
            d="M12 2.5C12 2.5 17.5 7.4 17.5 13.5C17.5 16.9 15.05 19.75 12 19.75C8.95 19.75 6.5 16.9 6.5 13.5C6.5 11.45 7.5 9.4 8.75 7.9C8.9 9.5 9.75 10.6 10.65 10.9C10.05 8.15 11.1 4.9 12 2.5Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    </svg>
);

const DAYS_OF_WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const THEME_OPTIONS: { id: StreakTheme; label: string; swatchClass: string }[] = [
    { id: 'solar', label: 'Light', swatchClass: styles.swatchSolar },
    { id: 'onyx', label: 'Dark', swatchClass: styles.swatchOnyx },
    { id: 'cosmic', label: 'Soft', swatchClass: styles.swatchCosmic },
    { id: 'emerald', label: 'Ink', swatchClass: styles.swatchEmerald },
];

const readToken = (name: string, fallback: string): string => {
    if (typeof window === 'undefined') return fallback;
    const val = getComputedStyle(document.body).getPropertyValue(name).trim()
        || getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return val || fallback;
};

const drawRoundedRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
};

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
    const [theme, setTheme] = useState<StreakTheme>('solar');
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

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    const renderPosterCanvas = useCallback((): HTMLCanvasElement | null => {
        const canvas = document.createElement('canvas');
        const W = 1080;
        const H = 1350;
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        const isDarkTheme = theme === 'onyx' || theme === 'emerald';
        const bg = isDarkTheme
            ? 'rgb(10, 10, 10)'
            : theme === 'cosmic'
              ? readToken('--color-surface-elevated', 'rgb(250, 250, 250)')
              : readToken('--color-canvas', 'rgb(255, 255, 255)');
        const fg = isDarkTheme
            ? 'rgb(237, 237, 237)'
            : readToken('--color-ink', 'rgb(10, 10, 10)');
        const muted = isDarkTheme
            ? 'rgb(161, 161, 161)'
            : readToken('--color-mute', 'rgb(107, 107, 107)');
        const hairline = isDarkTheme ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.1)';
        const accent = isDarkTheme
            ? 'rgb(214, 161, 92)'
            : readToken('--color-accent', 'rgb(163, 77, 10)');

        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Outer hairline frame
        drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 24);
        ctx.strokeStyle = hairline;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Top brand bar
        ctx.fillStyle = fg;
        ctx.font = '600 28px "Geist", -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText('SubStreamEdu', 104, 136);

        ctx.fillStyle = muted;
        ctx.font = '500 22px "Geist Mono", ui-monospace, monospace';
        const milestone = streakDays >= 7 ? `${streakDays}d streak` : 'Daily practice';
        ctx.textAlign = 'right';
        ctx.fillText(milestone, W - 104, 136);
        ctx.textAlign = 'left';

        // Divider
        ctx.strokeStyle = hairline;
        ctx.beginPath();
        ctx.moveTo(104, 176);
        ctx.lineTo(W - 104, 176);
        ctx.stroke();

        // Big streak number
        ctx.fillStyle = fg;
        ctx.font = '600 220px "Geist", -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(streakDays), W / 2, 520);

        ctx.fillStyle = accent;
        ctx.font = '500 32px "Geist", -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(streakDays === 1 ? 'Day streak' : 'Day streak', W / 2, 588);

        ctx.fillStyle = muted;
        ctx.font = '400 26px "Geist", -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(getMotto(streakDays), W / 2, 646);

        // 7-day consistency row
        const dayStartX = W / 2 - 3 * 112;
        const dayY = 780;
        DAYS_OF_WEEK.forEach((letter, idx) => {
            const cx = dayStartX + idx * 112;
            const active = isDayActive(idx);
            ctx.beginPath();
            ctx.arc(cx, dayY, 26, 0, Math.PI * 2);
            if (active) {
                ctx.fillStyle = fg;
                ctx.fill();
            } else {
                ctx.strokeStyle = hairline;
                ctx.lineWidth = 2;
                ctx.stroke();
            }
            ctx.fillStyle = active ? bg : muted;
            ctx.font = '500 22px "Geist Mono", ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(letter, cx, dayY + 8);
        });

        // Bottom stats row
        const statsY = 980;
        ctx.strokeStyle = hairline;
        ctx.beginPath();
        ctx.moveTo(104, statsY - 64);
        ctx.lineTo(W - 104, statsY - 64);
        ctx.stroke();

        const stats = [
            { label: 'Total words', value: totalWords.toLocaleString() },
            { label: 'Learning', value: learningWords.toLocaleString() },
            { label: 'Due today', value: String(sessionCards ?? dueToday) },
        ];
        const colW = (W - 208) / 3;
        stats.forEach((st, idx) => {
            const x = 104 + colW * idx + colW / 2;
            ctx.fillStyle = fg;
            ctx.font = '600 48px "Geist", -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(st.value, x, statsY + 12);

            ctx.fillStyle = muted;
            ctx.font = '400 22px "Geist", -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillText(st.label, x, statsY + 56);
        });

        // Footer
        ctx.fillStyle = muted;
        ctx.font = '400 22px "Geist Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('substreamedu.com', W / 2, H - 108);

        return canvas;
    }, [theme, streakDays, totalWords, learningWords, dueToday, sessionCards, getMotto, isDayActive]);

    const handleDownloadPng = () => {
        const canvas = renderPosterCanvas();
        if (!canvas) return;
        const link = document.createElement('a');
        link.download = `substreamedu-streak-${streakDays}d.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        showToast('Image downloaded');
    };

    const handleCopyImage = async () => {
        const canvas = renderPosterCanvas();
        if (!canvas) return;
        setIsCopyingImage(true);
        try {
            const blob = await new Promise<Blob | null>((resolve) =>
                canvas.toBlob(resolve, 'image/png')
            );
            if (blob && navigator.clipboard && 'ClipboardItem' in window) {
                const ClipboardItemCtor = window.ClipboardItem;
                await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })]);
                setCopiedImageSuccess(true);
                showToast('Image copied to clipboard');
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

    const shareText = `Day ${streakDays} learning streak on SubStreamEdu — ${totalWords.toLocaleString()} words in my dictionary. https://substreamedu.com`;

    const handleCopyText = async () => {
        try {
            await navigator.clipboard.writeText(shareText);
            setCopiedTextSuccess(true);
            showToast('Share text copied');
            window.setTimeout(() => setCopiedTextSuccess(false), 2000);
        } catch {
            showToast('Could not copy text');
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

    if (!isOpen || typeof document === 'undefined') return null;

    const themeCardClass =
        theme === 'onyx'
            ? styles.themeOnyx
            : theme === 'cosmic'
              ? styles.themeCosmic
              : theme === 'emerald'
                ? styles.themeEmerald
                : styles.themeSolar;

    return createPortal(
        <div
            className={styles.modalOverlay}
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Share learning streak"
        >
            <div className={styles.modalContainer}>
                <header className={styles.modalHeader}>
                    <div className={styles.headerLeft}>
                        <div className={styles.headerIconBadge}>
                            <Share2 size={16} strokeWidth={1.75} aria-hidden="true" />
                        </div>
                        <div className={styles.headerTitles}>
                            <h2 className={styles.modalTitle}>
                                <FormattedMessage
                                    id="streakShare.title"
                                    defaultMessage="Share your streak"
                                />
                            </h2>
                            <p className={styles.modalSubtitle}>
                                <FormattedMessage
                                    id="streakShare.subtitle"
                                    defaultMessage="Export a clean progress card or share a summary."
                                />
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        className={styles.closeButton}
                        onClick={onClose}
                        aria-label="Close share modal"
                    >
                        <X size={16} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                </header>

                <div className={styles.modalBody}>
                    <div className={styles.previewSection}>
                        <div className={styles.trophyCardWrapper}>
                            <div className={`${styles.trophyCard} ${themeCardClass}`}>
                                <div className={styles.cardHeader}>
                                    <span className={styles.brandPill}>
                                        <span className={styles.brandLogoDot} aria-hidden="true" />
                                        <span>SubStreamEdu</span>
                                    </span>
                                    <span className={styles.milestonePill}>
                                        {streakDays}d streak
                                    </span>
                                </div>

                                <div className={styles.heroFlameContainer}>
                                    <div className={styles.flameIconWrapper}>
                                        <VectorFlameIcon theme={theme} size={28} />
                                    </div>
                                    <div className={styles.streakDisplay}>
                                        <span className={styles.streakBigNumber}>{streakDays}</span>
                                        <span className={styles.streakBigLabel}>
                                            <FormattedMessage
                                                id="streakShare.dayStreak"
                                                defaultMessage="Day streak"
                                            />
                                        </span>
                                    </div>
                                    <p className={styles.mottoBadge}>{getMotto(streakDays)}</p>
                                </div>

                                <div className={styles.weekRingContainer}>
                                    {DAYS_OF_WEEK.map((letter, idx) => {
                                        const active = isDayActive(idx);
                                        const isToday = idx === currentDayIndex;
                                        return (
                                            <div key={`${letter}-${idx}`} className={styles.dayNode}>
                                                <span
                                                    className={`${styles.dayCircle} ${active ? styles.dayCircleActive : ''} ${isToday ? styles.dayCircleToday : ''}`}
                                                >
                                                    {active ? <Check size={12} strokeWidth={2} /> : null}
                                                </span>
                                                <span
                                                    className={`${styles.dayLabel} ${active ? styles.dayLabelActive : ''}`}
                                                >
                                                    {letter}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className={styles.statsRow}>
                                    <div className={styles.statChip}>
                                        <span className={styles.statChipValue}>
                                            {totalWords.toLocaleString()}
                                        </span>
                                        <span className={styles.statChipLabel}>Total words</span>
                                    </div>
                                    <div className={styles.statChip}>
                                        <span className={styles.statChipValue}>
                                            {learningWords.toLocaleString()}
                                        </span>
                                        <span className={styles.statChipLabel}>Learning</span>
                                    </div>
                                    <div className={styles.statChip}>
                                        <span className={styles.statChipValue}>
                                            {sessionCards ?? dueToday}
                                        </span>
                                        <span className={styles.statChipLabel}>Due today</span>
                                    </div>
                                </div>

                                <div className={styles.cardFooter}>
                                    <span className={styles.footerTagline}>Active immersion</span>
                                    <span className={styles.footerDomain}>substreamedu.com</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className={styles.controlsSection}>
                        <div className={styles.sectionBlock}>
                            <span className={styles.sectionLabel}>Surface</span>
                            <div className={styles.themeGrid}>
                                {THEME_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        className={`${styles.themeOptionBtn} ${theme === opt.id ? styles.themeOptionBtnActive : ''}`}
                                        onClick={() => setTheme(opt.id)}
                                    >
                                        <span className={`${styles.themeSwatch} ${opt.swatchClass}`} />
                                        <span>{opt.label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className={styles.sectionBlock}>
                            <span className={styles.sectionLabel}>Export</span>
                            <div className={styles.actionButtonsGroup}>
                                <button
                                    type="button"
                                    className={`${styles.btnPrimary} ${copiedImageSuccess ? styles.btnPrimarySuccess : ''}`}
                                    onClick={handleCopyImage}
                                    disabled={isCopyingImage}
                                >
                                    {copiedImageSuccess ? (
                                        <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                                    ) : (
                                        <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
                                    )}
                                    <span>
                                        {copiedImageSuccess ? 'Copied image' : 'Copy image'}
                                    </span>
                                </button>

                                <div className={styles.secondaryButtonsGrid}>
                                    <button
                                        type="button"
                                        className={styles.btnSecondary}
                                        onClick={handleDownloadPng}
                                    >
                                        <Download size={16} strokeWidth={1.75} aria-hidden="true" />
                                        <span>Save PNG</span>
                                    </button>
                                    <button
                                        type="button"
                                        className={styles.btnSecondary}
                                        onClick={handleCopyText}
                                    >
                                        {copiedTextSuccess ? (
                                            <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                                        ) : (
                                            <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
                                        )}
                                        <span>{copiedTextSuccess ? 'Copied text' : 'Copy text'}</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className={styles.sectionBlock}>
                            <span className={styles.sectionLabel}>Share</span>
                            <div className={styles.socialRow}>
                                <button
                                    type="button"
                                    className={`${styles.socialBtn} ${styles.socialBtnTelegram}`}
                                    onClick={handleShareTelegram}
                                >
                                    <Send size={15} strokeWidth={1.75} aria-hidden="true" />
                                    <span>Telegram</span>
                                </button>
                                <button
                                    type="button"
                                    className={`${styles.socialBtn} ${styles.socialBtnTwitter}`}
                                    onClick={handleShareTwitter}
                                >
                                    <ExternalLink size={15} strokeWidth={1.75} aria-hidden="true" />
                                    <span>X / Twitter</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {toastMessage && (
                    <div className={styles.toastNotice} role="status">
                        {toastMessage}
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
};

export default StreakShareModal;
