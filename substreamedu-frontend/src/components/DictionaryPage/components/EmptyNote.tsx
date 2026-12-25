import React from 'react';
import styles from '../DictionaryPage.module.css';

export const EmptyNote: React.FC<{ title: string; text: string; children?: React.ReactNode }> = ({ title, text, children }) => (
    <div className={styles.emptyNote}>
        <h3>{title}</h3>
        <p>{text}</p>
        {children}
    </div>
);
