import React from 'react';
import { RoomColor, toneOf } from './room.logic';
import { useRoomHeader } from './useRoomHeader';
import styles from './Room.module.css';

interface Props {
  room?: RoomColor;
  center?: boolean;
  /** The last child is a bar of buttons at the bottom of the window. */
  docked?: boolean;
  children: React.ReactNode;
}

/** A room without a sculpture, for reading and writing. */
export function PlainRoom({ room = 'memory', center = false, docked = false, children }: Props) {
  useRoomHeader(room);
  return <div className={`${styles.room} ${styles.quiet}`} data-room={room} data-tone={toneOf(room)}><div className={styles.plain} data-center={center} data-docked={docked}>{children}</div></div>;
}
