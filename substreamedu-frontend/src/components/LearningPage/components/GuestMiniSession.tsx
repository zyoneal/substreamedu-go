import React, { useState, useCallback } from 'react';
import { SceneReplay } from './SceneReplay';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { GuestLimitService } from '../../../services/GuestLimitService';
import type { Exit } from '../../PhraseStage/journey';
import { useFlashcardsKeyboard } from '../hooks/useFlashcardsKeyboard';
import { Bookmark, Layers, RotateCcw, Video } from 'lucide-react';
import { PhraseExample } from '../room/PhraseExample';
import { ReviewProgress } from '../room/ReviewProgress';
import { ReviewHint } from '../room/ReviewHint';
import { AnswerBar } from '../room/AnswerBar';
import { PhraseRoom } from '../room/PhraseRoom';
import { createRoomPlan, roomPhrase, sayingPhrase } from '../room/room.logic';
import { useSelfTurn } from '../room/SayingRoom';
import room from '../room/Room.module.css';
import {
    GuestMiniCard,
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

    const [roomOf] = useState(createRoomPlan);
    const [way, setWay] = useState<Exit | null>(null);
    const saying = useSelfTurn(isFinished);
    const phraseOf = (card: GuestMiniCard, attempts: number) => roomPhrase({
        key: `${card.id}:${attempts}`,
        room: roomOf(card.id),
        word: card.word,
        translation: card.translation,
        definition: card.definition,
        production: false,
    }, intl.locale);
    const finish = sayingPhrase('finish', 'open', 'film', intl.locale);
    const upcoming = deck.find(card => card.id === session.queueIds[1]);

    const reveal = () => setRevealed(true);
    const rate = (direction: -1 | 1) => {
        setWay(direction === 1 ? 'door' : 'dust');
        handleRate(direction === 1 ? 'remember' : 'forgot');
    };
    useFlashcardsKeyboard({
        enabled: !isFinished, currentIndex: 0, totalCards: 1, revealLevel: revealed ? 1 : 0,
        currentCard: currentCard && { id: 0 }, isInFlight: false,
        onPrevCard: () => undefined, onNextCard: () => undefined, onRevealNext: reveal,
        onRateAgain: () => rate(-1), onRateGood: () => rate(1),
    });

    return (
        <PhraseRoom
            phrase={currentCard ? phraseOf(currentCard, session.attempts) : finish}
            next={upcoming ? phraseOf(upcoming, session.attempts + 1) : finish}
            answered={isFinished ? saying : revealed}
            way={way}
            onReveal={isFinished ? undefined : reveal}
            onRate={isFinished ? undefined : rate}
            label={message('session')}
            toolbar={(
                <div role="status">
                    <ReviewProgress count={recalledCount} total={totalCount}>
                        <span className={room.guest}><Layers size={20} aria-hidden="true" />{message('session')}</span>
                    </ReviewProgress>
                    {!isFinished && <p className={room.notice}>{message('notice')}</p>}
                </div>
            )}
            footer={revealed ? <ReviewHint /> : recalledCount >= 1 && !isFinished && (
                <div role="region" aria-label={message('saveRegion')} className={room.offer}>
                    <button type="button" className={room.lineButton} onClick={handleSaveToAccount}>
                        <Bookmark size={18} aria-hidden="true" />{message('save')}
                    </button>
                </div>
            )}
            bar={isFinished ? undefined : (
                <AnswerBar answered={revealed} onReveal={reveal} onRate={rate}
                    reveal={message('reveal')} forgot={message('forgot')} remember={message('remember')} />
            )}
        >
            {currentCard ? (
                <>
                    <p className={room.kicker}>
                        {currentCard.isFromGuestSelection ? message('selected') : message('scene')}
                        {currentCard.isFromGuestSelection && currentCard.sourceLabel &&
                            !['Your Selected Scene', 'Curated Demo Scene'].includes(currentCard.sourceLabel) &&
                            <> · {currentCard.sourceLabel}</>}
                    </p>
                    <h1 className={room.word} data-long={currentCard.word.length > 26} lang="en">{currentCard.word}</h1>
                    <PhraseExample word={currentCard.word} context={currentCard.context} lang="en" />
                    <div className={room.answer} aria-live="polite">
                        {revealed && (
                            <>
                                {currentCard.translation && currentCard.translation !== currentCard.definition && (
                                    <h2 className={room.meaning} data-long={currentCard.translation.length > 60}>{currentCard.translation}</h2>
                                )}
                                <p className={room.definition} lang="en">{currentCard.definition}</p>
                            </>
                        )}
                    </div>
                    {revealed && (
                        <SceneReplay key={currentCard.id} context={currentCard.context}
                            resourceName={currentCard.sourceLabel} sourceUrl={currentCard.videoUrl}
                            timestampSec={currentCard.timecode} />
                    )}
                </>
            ) : (
                <>
                    <h1 className={room.title}>{message('done')}</h1>
                    <p className={room.lead}>{message('summary', { total: totalCount })}</p>
                    <div className={room.actions}>
                        <button type="button" className={room.boxButton} onClick={handleSaveToAccount}><Bookmark size={18} aria-hidden="true" />{message('save')}</button>
                        <button type="button" className={room.lineButton} onClick={handleRestart}><RotateCcw size={18} aria-hidden="true" />{message('again')}</button>
                        <button type="button" className={room.lineButton} onClick={() => navigate('/demo')}><Video size={18} aria-hidden="true" />{message('video')}</button>
                    </div>
                </>
            )}
        </PhraseRoom>
    );
};

export default GuestMiniSession;
