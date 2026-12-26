import { useLayoutEffect } from 'react';
import { RoomColor, toneOf } from './room.logic';

/** The page header takes the colour of the room under it (Header.module.css). Null: a page without a room. */
export function useRoomHeader(room: RoomColor | null) {
  useLayoutEffect(() => {
    if (!room) return undefined;
    const root = document.documentElement;
    root.dataset.practiceRoom = toneOf(room);
    root.style.setProperty('--practice-room', `var(--scene-${room}-room)`);
    return () => {
      delete root.dataset.practiceRoom;
      root.style.removeProperty('--practice-room');
    };
  }, [room]);
}
