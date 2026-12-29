import React, { useEffect, useRef } from 'react';
import { useIntl } from 'react-intl';
import type { Exit } from '../../PhraseStage/journey';
import { prefersReducedMotion } from '../../PhraseStage/usePhraseStage';
import { PhraseStageEngine, startStage, StageRoom } from '../../PhraseStage/stage';
import { flatText, RoomColor, RoomPhrase, toneOf } from './room.logic';
import { usePull } from './usePull';
import { useRoomHeader } from './useRoomHeader';
import styles from './Room.module.css';

interface Props {
  phrase: RoomPhrase;
  /** The room the visitor has been waiting in: its colour flows into the room of the first phrase. */
  from?: RoomColor;
  /** The phrase that will most likely come next: its room colours the way out. */
  next?: RoomPhrase;
  /** The question is answered and the sculpture shows its other side. */
  answered: boolean;
  /** The visitor rated the phrase and is on the way out of its room. */
  leaving?: Exit | null;
  /** How the last phrase was left, when the next one comes at once. */
  way?: Exit | null;
  /** Modes, filters and progress above the sculpture. */
  toolbar?: React.ReactNode;
  /** The answers, always at the bottom of the window. */
  bar?: React.ReactNode;
  footer?: React.ReactNode;
  /** Press or drag the phrase to see the answer. */
  onReveal?: () => void;
  onRate?: (direction: -1 | 1) => void;
  label: string;
  /** Little is written under the phrase, so it may be larger. */
  large?: boolean;
  children: React.ReactNode;
}

const toStage = ({ key, pair, room }: RoomPhrase): StageRoom => ({ key, pair, world: room });

function Flat({ text, language }: { text: string; language: string }) {
  const { text: capitals, width, height } = flatText(text, language);
  return <span style={{ fontSize: `min(${width.toFixed(1)}cqw, ${height.toFixed(1)}cqh)` }}>{capitals}</span>;
}

/** One phrase as a sculpture in its own coloured room (Spec 198). The canvas stays while the phrases change. */
export function PhraseRoom({ phrase, from = phrase.room, next, answered, leaving = null, way = null, toolbar, bar, footer, onReveal, onRate, label, large, children }: Props) {
  const { locale } = useIntl();
  const page = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const engine = useRef<PhraseStageEngine | null>(null);
  const [start] = React.useState(from);
  /** null: still loading; false: this browser shows plain text instead. */
  const [drawing, setDrawing] = React.useState<boolean | null>(null);
  useRoomHeader(phrase.room);

  useEffect(() => {
    if (!page.current || !canvas.current || !place.current) return;
    const stage = startStage(
      { page: page.current, canvas: canvas.current, place: place.current },
      { pairs: [], intro: 'gather', world: start, openWorld: start, reducedMotion: prefersReducedMotion(), onReady: setDrawing },
    );
    engine.current = stage;
    return () => {
      stage.dispose();
      engine.current = null;
    };
  }, [start]);

  // The keys stand for the whole phrase: a new object with the same key is the same phrase.
  const turn = phrase.turns[answered ? 1 : 0];
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => { if (leaving) engine.current?.leave(leaving); }, [leaving]);
  useEffect(() => {
    if (way) engine.current?.leave(way);
    engine.current?.enter(toStage(phrase));
  }, [phrase.key]);
  useEffect(() => { if (next) engine.current?.prepare(toStage(next)); }, [next?.key]);
  /* eslint-enable react-hooks/exhaustive-deps */
  useEffect(() => { engine.current?.turnTo(turn); }, [turn, phrase.key]);

  const pull = usePull({
    page, engine,
    enabled: !leaving && Boolean(answered ? onRate : onReveal),
    onTap: answered ? undefined : onReveal,
    onPull: direction => (answered ? onRate?.(direction) : onReveal?.()),
  });
  const pullable = Boolean(answered ? onRate : onReveal);

  // The first frame is painted before the engine sets the colour. The value never changes, so React leaves the engine's own.
  const look = { '--stage-room': `var(--scene-${start}-room)` } as React.CSSProperties;

  return (
    <section ref={page} className={styles.room} style={look} data-room={phrase.room} data-tone={toneOf(phrase.room)} data-leaving={Boolean(leaving)} data-large={large} aria-label={label}>
      <canvas ref={canvas} className={styles.canvas} data-ready={drawing === true} data-pullable={pullable} aria-hidden="true" {...pull} />
      <div className={styles.content} data-review={!large} data-controls={Boolean(bar)}>
        {toolbar && <div className={styles.top}>{toolbar}</div>}
        <div ref={place} className={styles.place} aria-hidden="true"
          data-fallback={drawing === false && pullable} {...(drawing === false ? pull : {})}>
          {(drawing === false || (drawing && !phrase.pair)) && (
            <div key={phrase.key} className={styles.flat}>
              <Flat text={answered && phrase.turns[0] !== phrase.turns[1] ? phrase.answer : phrase.question} language={locale} />
            </div>
          )}
        </div>
        <div key={phrase.key} className={styles.text}>{children}</div>
        {footer && <div className={styles.foot}>{footer}</div>}
        {bar}
      </div>
    </section>
  );
}
