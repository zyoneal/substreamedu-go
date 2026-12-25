import React from 'react';
import { RoomColor, toneOf } from './room.logic';
import { useRoomHeader } from './useRoomHeader';
import styles from './Room.module.css';

/** A room without a sculpture, for reading and writing. */
export function PlainRoom({ room = 'memory', center = false, children }: { room?: RoomColor; center?: boolean; children: React.ReactNode }) {
  useRoomHeader(room);
  return <div className={`${styles.room} ${styles.quiet}`} data-room={room} data-tone={toneOf(room)}><div className={styles.plain} data-center={center}>{children}</div></div>;
}
