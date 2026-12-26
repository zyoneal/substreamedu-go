import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import base from '../GroupsPage/GroupsPage.module.css';
import styles from './css/TiktokPage.module.css';

/** Opened inside another app: a solid arrow shows where the three dots of that app are (Spec 208). */
const TiktokPage: React.FC = () => {
    const intl = useIntl();
    usePixzenTheme();
    return (
        <div className={`${base.page} ${styles.page}`}>
            <div className={styles.dots} aria-hidden="true">
                <span className={styles.cube}><i /><i /><i /></span>
            </div>
            <div className={styles.text}>
                <h1>{intl.formatMessage({ id: 'tiktok.title', defaultMessage: 'For a better experience' })}</h1>
                <p className={styles.how}>
                    {intl.formatMessage({ id: 'tiktok.how', defaultMessage: 'Click on the three dots in the upper right corner of the screen and select "Open in browser" for a better service experience.' })}
                </p>
                <p>{intl.formatMessage({ id: 'tiktok.open', defaultMessage: 'Please open this page in your browser.' })}</p>
                <p>{intl.formatMessage({ id: 'tiktok.then', defaultMessage: 'After you switch to the browser, click the button below.' })}</p>
                <Link to="/" className={base.boxButton}>
                    {intl.formatMessage({ id: 'tiktok.continue', defaultMessage: 'Continue to site' })}
                    <ArrowRight size={24} aria-hidden="true" />
                </Link>
                <p className={styles.ps}>
                    {intl.formatMessage({ id: 'tiktok.ps', defaultMessage: 'P.S. For the best experience, use the site from a computer or laptop at' })}{' '}
                    <a href="https://substreamedu.com" target="_blank" rel="noopener noreferrer">substreamedu.com</a>
                </p>
            </div>
        </div>
    );
};

export default TiktokPage;
