import React, { useState, useCallback, useEffect } from 'react';
import { SceneReplay } from './SceneReplay';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { GuestLimitService } from '../../../services/GuestLimitService';
import {
    GuestMiniSessionState,
    clearGuestMiniSession,
    demoCardId,
    loadGuestMiniSession,
    rateGuestCard,
    stageGuestProgressForTransfer,
} from '../utils/guestMiniSession';

export const GuestMiniSession: React.FC = () => {
    const navigate = useNavigate();
    const [session, setSession] = useState<GuestMiniSessionState>(() =>
        loadGuestMiniSession(GuestLimitService.getPendingSaveWord()),
    );
    const [revealed, setRevealed] = useState(false);

    const intl = useIntl();
    const message = (key: string, values?: Record<string, number>) =>
        intl.formatMessage({ id: 'guestPractice.' + key }, values);
    const deck = React.useMemo(() => {
        const translations: Record<string, string> = {
            curated_call_it_a_day: 'homePage.intro.meaning',
            curated_resilient: 'guestPractice.resilient',
            curated_perspective: 'guestPractice.perspective',
        };
        return session.deck.map(card => {
            const demoId = demoCardId(card);
            const id = demoId && translations[demoId];
            if (!id) return card;
            return { ...card, translation: intl.formatMessage({ id }) };
        });
    }, [session.deck, intl]);
    const currentId = session.queueIds[0];
    const currentCard = deck.find((c) => c.id === currentId) || null;
    const isFinished = session.queueIds.length === 0;
    const recalledCount = session.recalledIds.length;
    const totalCount = session.deck.length;

    const handleRate = useCallback(
        (rating: 'remember' | 'forgot') => {
            if (!currentCard) return;
            setSession((prev) => rateGuestCard(prev, currentCard.id, rating));
            setRevealed(false);
        },
        [currentCard],
    );

    const handleRestart = useCallback(() => {
        clearGuestMiniSession();
        setSession(loadGuestMiniSession(GuestLimitService.getPendingSaveWord()));
        setRevealed(false);
    }, []);

    const handleSaveToAccount = useCallback(() => {
        stageGuestProgressForTransfer({ ...session, deck });
        navigate('/login', { state: { from: '/learning' } });
    }, [navigate, session, deck]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (isFinished || !currentCard) return;
            if (e.key === ' ' || e.key === 'Enter') {
                if (!revealed) {
                    e.preventDefault();
                    setRevealed(true);
                }
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isFinished, currentCard, revealed]);

    return (
        <section
            aria-label={message('session')}
            style={{
                maxWidth: '640px',
                margin: '0 auto',
                padding: '24px 16px',
                color: 'var(--color-ink, var(--color-text))',
            }}
        >
            {/* Temporary local storage notice */}
            <div
                role="status"
                style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    padding: '10px 14px',
                    marginBottom: '20px',
                    borderRadius: 'var(--radius-sm, 8px)',
                    border: '1px solid var(--color-line, var(--color-border))',
                    background: 'var(--color-surface)',
                    fontSize: '0.84rem',
                    color: 'var(--color-mute)',
                }}
            >
                <span>
                    {message('notice')}
                </span>
                <span style={{ fontWeight: 600, color: 'var(--color-ink, var(--color-text))' }}>
                    {message('recalled', { count: recalledCount, total: totalCount })}
                </span>
            </div>

            {!isFinished && currentCard ? (
                <div
                    style={{
                        padding: '28px 24px',
                        borderRadius: 'var(--radius-md, 12px)',
                        border: '1px solid var(--color-line, var(--color-border))',
                        background: 'var(--color-surface)',
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '16px',
                            fontSize: '0.78rem',
                            color: 'var(--color-mute)',
                        }}
                    >
                        <span>
                            {currentCard.isFromGuestSelection
                                ? message('selected')
                                : message('scene')}
                            {currentCard.isFromGuestSelection && currentCard.sourceLabel &&
                                !['Your Selected Scene', 'Curated Demo Scene'].includes(currentCard.sourceLabel) &&
                                <> · {currentCard.sourceLabel}</>}
                        </span>
                        <span>{message('remaining', { count: session.queueIds.length })}</span>
                    </div>

                    <h2 lang="en"
                        style={{
                            fontSize: '1.6rem',
                            fontWeight: 600,
                            margin: '0 0 12px 0',
                            color: 'var(--color-ink, var(--color-text))',
                        }}
                    >
                        {currentCard.word}
                    </h2>

                    <p lang="en"
                        style={{
                            fontSize: '0.95rem',
                            lineHeight: 1.55,
                            margin: '0 0 20px 0',
                            color: 'var(--color-mute)',
                            fontStyle: 'italic',
                        }}
                    >
                        "{currentCard.context}"
                    </p>

                    {revealed && (
                        <SceneReplay key={currentCard.id} context={currentCard.context}
                            resourceName={currentCard.sourceLabel} sourceUrl={currentCard.videoUrl}
                            timestampSec={currentCard.timecode} />
                    )}
                    {!revealed ? (
                        <button
                            type="button"
                            onClick={() => setRevealed(true)}
                            style={{
                                width: '100%',
                                padding: '12px 16px',
                                borderRadius: 'var(--radius-sm, 8px)',
                                border: '1px solid var(--color-ink, var(--color-text))',
                                background: 'var(--color-ink, var(--color-text))',
                                color: 'var(--color-canvas, var(--color-surface))',
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            {message('reveal')}
                        </button>
                    ) : (
                        <div>
                            <div
                                style={{
                                    padding: '14px 16px',
                                    marginBottom: '18px',
                                    borderRadius: 'var(--radius-sm, 8px)',
                                    border: '1px solid var(--color-line, var(--color-border))',
                                    background: 'var(--color-canvas)',
                                }}
                            >
                                {currentCard.translation && currentCard.translation !== currentCard.definition && (
                                    <div style={{ fontWeight: 600, marginBottom: '6px' }}>
                                        {currentCard.translation}
                                    </div>
                                )}
                                <div lang="en" style={{ fontSize: '0.9rem', color: 'var(--color-mute)' }}>
                                    {currentCard.definition}
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '12px' }}>
                                <button
                                    type="button"
                                    onClick={() => handleRate('forgot')}
                                    style={{
                                        flex: 1,
                                        padding: '11px 14px',
                                        borderRadius: 'var(--radius-sm, 8px)',
                                        border: '1px solid var(--color-line, var(--color-border))',
                                        background: 'transparent',
                                        color: 'var(--color-ink, var(--color-text))',
                                        fontWeight: 500,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {message('forgot')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleRate('remember')}
                                    style={{
                                        flex: 1,
                                        padding: '11px 14px',
                                        borderRadius: 'var(--radius-sm, 8px)',
                                        border: '1px solid var(--color-ink, var(--color-text))',
                                        background: 'var(--color-ink, var(--color-text))',
                                        color: 'var(--color-canvas, var(--color-surface))',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {message('remember')}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                <div
                    style={{
                        padding: '28px 24px',
                        borderRadius: 'var(--radius-md, 12px)',
                        border: '1px solid var(--color-line, var(--color-border))',
                        background: 'var(--color-surface)',
                        textAlign: 'center',
                    }}
                >
                    <h2 style={{ fontSize: '1.4rem', fontWeight: 600, margin: '0 0 10px 0' }}>
                        {message('done')}
                    </h2>
                    <p style={{ fontSize: '0.92rem', color: 'var(--color-mute)', margin: '0 0 20px 0' }}>
                        {message('summary', { total: totalCount })}
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center' }}>
                        <button
                            type="button"
                            onClick={handleSaveToAccount}
                            style={{
                                padding: '10px 18px',
                                borderRadius: 'var(--radius-sm, 8px)',
                                border: '1px solid var(--color-ink, var(--color-text))',
                                background: 'var(--color-ink, var(--color-text))',
                                color: 'var(--color-canvas, var(--color-surface))',
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            {message('save')}
                        </button>
                        <button
                            type="button"
                            onClick={handleRestart}
                            style={{
                                padding: '10px 16px',
                                borderRadius: 'var(--radius-sm, 8px)',
                                border: '1px solid var(--color-line, var(--color-border))',
                                background: 'transparent',
                                color: 'var(--color-ink, var(--color-text))',
                                cursor: 'pointer',
                            }}
                        >
                            {message('again')}
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/demo')}
                            style={{
                                padding: '10px 16px',
                                borderRadius: 'var(--radius-sm, 8px)',
                                border: '1px solid var(--color-line, var(--color-border))',
                                background: 'transparent',
                                color: 'var(--color-ink, var(--color-text))',
                                cursor: 'pointer',
                            }}
                        >
                            {message('video')}
                        </button>
                    </div>
                </div>
            )}

            {/* Offer account save immediately after the first successful recall */}
            {!isFinished && recalledCount >= 1 && (
                <div
                    role="region"
                    aria-label={message('saveRegion')}
                    style={{
                        marginTop: '16px',
                        padding: '14px 16px',
                        borderRadius: 'var(--radius-sm, 8px)',
                        border: '1px solid var(--color-line, var(--color-border))',
                        background: 'var(--color-surface)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                    }}
                >
                    <div style={{ fontSize: '0.86rem', color: 'var(--color-mute)', flex: '1 1 240px' }}>
                        <strong style={{ color: 'var(--color-ink, var(--color-text))' }}>
                            {message('nice')}
                        </strong>{' '}
                        {message('prompt')}
                    </div>
                    <button
                        type="button"
                        onClick={handleSaveToAccount}
                        style={{
                            padding: '8px 14px',
                            borderRadius: 'var(--radius-sm, 8px)',
                            border: '1px solid var(--color-ink, var(--color-text))',
                            background: 'var(--color-ink, var(--color-text))',
                            color: 'var(--color-canvas, var(--color-surface))',
                            fontSize: '0.84rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                        }}
                    >
                        {message('save')}
                    </button>
                </div>
            )}
        </section>
    );
};

export default GuestMiniSession;
