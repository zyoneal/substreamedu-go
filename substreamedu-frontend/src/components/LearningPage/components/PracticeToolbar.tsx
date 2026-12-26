import React from 'react';
import { ArrowLeft } from 'lucide-react';
import room from '../room/Room.module.css';
import styles from './Workspace.module.css';

interface Props {
    exitLabel: string;
    onExit: () => void;
    children: React.ReactNode;
}

/** The line over an exercise after a session: the way out, then where the learner is. */
export function PracticeToolbar({ exitLabel, onExit, children }: Props) {
    return (
        <div className={`${room.toolbar} w-full`}>
            <button type="button" className={`${styles.textButton} ${styles.back}`} onClick={onExit}>
                <ArrowLeft size={22} aria-hidden="true" />{exitLabel}
            </button>
            {children}
        </div>
    );
}
