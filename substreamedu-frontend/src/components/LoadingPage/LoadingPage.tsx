import React from 'react';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import styles from './css/LoadingPage.module.css';

const LoadingPage: React.FC = () => {
    usePixzenTheme();

    return (
        <div className={styles.loadingContainer} role="status" aria-label="Loading">
            <span className={styles.spinner} aria-hidden="true" />
        </div>
    );
};

export default LoadingPage;
