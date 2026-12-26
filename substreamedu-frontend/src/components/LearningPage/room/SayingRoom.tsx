import React, { useEffect, useState } from 'react';
import { PhraseRoom } from './PhraseRoom';
import type { RoomColor, RoomPhrase } from './room.logic';

/** Long enough to read the English side before it turns to its meaning, once. */
const READ_MS = 2200;

export function useSelfTurn(active: boolean): boolean {
  const [turned, setTurned] = useState(false);
  useEffect(() => {
    if (!active) { setTurned(false); return; }
    const timer = window.setTimeout(() => setTurned(true), READ_MS);
    return () => window.clearTimeout(timer);
  }, [active]);
  return turned;
}

/** A room for a start or a finish: a saying turns to its meaning by itself. */
export function SayingRoom({ phrase, from, label, large, children }: { phrase: RoomPhrase; from?: RoomColor; label: string; large?: boolean; children: React.ReactNode }) {
  return <PhraseRoom phrase={phrase} from={from} answered={useSelfTurn(true)} label={label} large={large}>{children}</PhraseRoom>;
}
