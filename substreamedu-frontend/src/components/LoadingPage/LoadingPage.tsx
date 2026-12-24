import React from 'react';
import { useIntl } from 'react-intl';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import styles from './css/LoadingPage.module.css';

const LoadingPage: React.FC = () => {
  const intl = useIntl();
    usePixzenTheme();

    return (
        <div className={styles.loadingContainer} role="status" aria-label={intl.formatMessage({ id: 'common.loadingLabel', defaultMessage: 'Loading' })}>
            <span className={styles.spinner} aria-hidden="true" />
        </div>
    );
};

export default LoadingPage;
