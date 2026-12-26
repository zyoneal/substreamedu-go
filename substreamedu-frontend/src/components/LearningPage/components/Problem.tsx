import React, { useEffect, useRef } from 'react';
import { AlertCircle } from 'lucide-react';
import styles from './Workspace.module.css';

/** What went wrong, moved out from under the bar with the buttons when the window is low. */
export function Problem({ children }: { children: React.ReactNode }) {
    const ref = useRef<HTMLParagraphElement>(null);
    useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest' }); }, []);
    return <p ref={ref} className={styles.error} role="alert"><AlertCircle size={24} aria-hidden="true" /><span>{children}</span></p>;
}
