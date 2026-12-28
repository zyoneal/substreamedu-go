import React, { useContext, useEffect, useState } from 'react';
import { HeaderNavigation } from './HeaderNavigation';
import { AuthContext } from '../store/AuthContext';
import { AuthService } from '../services/AuthService';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import styles from './Header.module.css';
import { isMobile as isMobileDevice } from 'react-device-detect';
import { FormattedMessage, useIntl } from 'react-intl';
import LogOut from 'lucide-react/dist/esm/icons/log-out';
import { User } from 'lucide-react';
import LanguageSelector from './LanguageSelector/LanguageSelector';
import { LanguageContext } from './LanguageContext';
import { RegionService } from '../services/RegionService';
import { SUPPORTED_LANGUAGES } from '../constants/languageConfig';

const TELEGRAM_SUPPORT_URL = 'https://t.me/substreamEdu';

const TelegramIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
    >
        <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
);

const Header = () => {
    const intl = useIntl();
    const supportLabel = intl.formatMessage({ id: 'nav.Support', defaultMessage: 'Telegram support' });
    const profileLabel = intl.formatMessage({ id: 'nav.Profile', defaultMessage: 'Profile' });
    const logoutLabel = intl.formatMessage({ id: 'nav.Logout', defaultMessage: 'Log out' });
    const { isLoggedIn, setIsLoggedIn, authorities } = useContext(AuthContext);
    const { isPlayerActive, fluentLanguage, setFluentLanguage } = useContext(LanguageContext);
    const [detectedRegion, setDetectedRegion] = useState<string>('US');
    const [isScrolled, setIsScrolled] = useState<boolean>(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 4);
        };
        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const handleFluentLangSelect = (code: string) => {
        if (!code || code === 'en' || !SUPPORTED_LANGUAGES.some(l => l.code === code)) {
            setFluentLanguage('');
            try {
                localStorage.removeItem('fluentLanguage');
            } catch { /* Keep the in-memory language when storage is unavailable. */ }
            return;
        }
        setFluentLanguage(code);
        try {
            localStorage.setItem('fluentLanguage', code);
        } catch { /* Keep the in-memory language when storage is unavailable. */ }
    };

    const navigate = useNavigate();
    const location = useLocation();
    const showPageLanguage = ['/text-paste', '/texts-demo', '/songs', '/subtitles', '/books']
        .some(path => location.pathname.startsWith(path));
    const showLanguage = isPlayerActive || showPageLanguage;

    // The region comes from an external service, so ask only when the selector needs it.
    useEffect(() => {
        if (showLanguage) RegionService.getRegion().then(setDetectedRegion);
    }, [showLanguage]);

    const [isMobileScreen, setIsMobileScreen] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth <= 768 || isMobileDevice : isMobileDevice
    );
    const [isMobileNav, setIsMobileNav] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth <= 1140 || isMobileDevice : isMobileDevice
    );

    useEffect(() => {
        const handleResize = () => {
            setIsMobileScreen(window.innerWidth <= 768 || isMobileDevice);
            setIsMobileNav(window.innerWidth <= 1140 || isMobileDevice);
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const handleLogout = () => {
        AuthService.logout();
        setIsLoggedIn(false);
        navigate('/login');
    };

    const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(() => {
        if (typeof window === 'undefined') return true;
        return localStorage.getItem('substreamedu_onboarding_completed') === 'true';
    });

    useEffect(() => {
        const handleCompleted = () => setOnboardingCompleted(true);
        window.addEventListener('substreamedu:onboarding_completed', handleCompleted);
        return () => window.removeEventListener('substreamedu:onboarding_completed', handleCompleted);
    }, []);

    const isOnboarding = !onboardingCompleted && new URLSearchParams(location.search).get('onboarding') === 'true';
    const isHomepage = location.pathname === '/';
    const showDesktopTelegramUtility = !isMobileScreen || !isLoggedIn;

    const navigation = isLoggedIn && !isOnboarding && !isPlayerActive && (
        <HeaderNavigation compact={isMobileNav} mobile={isMobileScreen}
            admin={authorities.includes('SYSTEM_ADMIN')} logout={handleLogout}
            support={close =>
                <a href={TELEGRAM_SUPPORT_URL} target="_blank" rel="noopener noreferrer"
                    className={styles.bottomSheetSupportLink} onClick={close}>
                    <TelegramIcon size={16} /> {supportLabel}
                </a>
            }
        />
    );

    return (
        <header
            data-scrolled={isScrolled ? 'true' : 'false'}
            className={`${styles.header_container} ${!isLoggedIn && isHomepage ? styles.unauthenticatedLanding : ''}`.trim()}
        >
            {!isLoggedIn && (
                <Link to="/" aria-label="SubStreamEdu"
                    className={`${styles.guestBrand} ${isHomepage ? '' : styles.guestBrandInner}`.trim()}>
                    <img src="/logo192.png" width={32} height={32} alt="" />
                    SubStreamEdu
                </Link>
            )}
            {!isLoggedIn && isHomepage && (
                <nav className={styles.landingNav}>
                    <a className={styles.navItem} href="#materials"><FormattedMessage id="nav.Materials" defaultMessage="Materials" /></a>
                    <a className={styles.navItem} href="#teachers"><FormattedMessage id="homePage.nav.teachers" defaultMessage="For teachers" /></a>
                    <a className={styles.navItem} href="#faq"><FormattedMessage id="homePage.faq.sectionTitle" defaultMessage="Questions and answers" /></a>
                </nav>
            )}
            {navigation && (
                <Link to="/dashboard" className={styles.brandLink}
                    aria-label={`SubStreamEdu — ${intl.formatMessage({ id: 'nav.Today', defaultMessage: 'Today' })}`}
                    aria-current={isHomepage || location.pathname === '/dashboard' ? 'page' : undefined}>
                    <img src="/logo192.png" width={32} height={32} alt="" />
                </Link>
            )}
            {!isMobileNav && navigation}

            {isPlayerActive && (
                <div className={styles.headerPlayerLangContainer}>
                    <LanguageSelector
                        currentLanguage={fluentLanguage}
                        onLanguageSelect={handleFluentLangSelect}
                        detectedRegion={detectedRegion}
                    />
                </div>
            )}

            <div className={styles.rightControlsContainer}>
                {showPageLanguage && (
                    <div className={styles.headerPlayerLangContainerInline}>
                        <LanguageSelector
                            currentLanguage={fluentLanguage}
                            onLanguageSelect={handleFluentLangSelect}
                            detectedRegion={detectedRegion}
                        />
                    </div>
                )}

                {showDesktopTelegramUtility && (
                    <a
                        href={TELEGRAM_SUPPORT_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={supportLabel}
                        data-tip={supportLabel}
                        className={styles.utilityIconButton}
                    >
                        <TelegramIcon size={18} />
                    </a>
                )}

                {isLoggedIn && (
                    <Link
                        to="/profile"
                        aria-label={profileLabel}
                        data-tip={profileLabel}
                        className={`${styles.utilityIconButton} ${location.pathname === '/profile' ? styles.utilityIconButtonActive : ''} ${location.pathname !== '/dashboard' && location.pathname !== '/' ? styles.desktopOnly : ''}`.trim()}
                    >
                        <User size={16} strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                )}

                {!isLoggedIn && location.pathname !== '/login' && !['/youtube-demo', '/demo', '/movies'].includes(location.pathname) && (
                    <div className={styles.languageSelectCompact}>
                        <Link to="/login" className={`${styles.signUpButton} ${isHomepage ? styles.signUpButtonQuiet : ''}`.trim()}>
                            <FormattedMessage id="signIn" defaultMessage="Login" />
                        </Link>
                    </div>
                )}

                {isLoggedIn && (
                    <div className={`${styles.user_container} ${location.pathname !== '/dashboard' && location.pathname !== '/' ? styles.desktopOnly : ''}`}>
                        <button type="button" aria-label={logoutLabel} data-tip={logoutLabel}
                            className={styles.userProfile} onClick={handleLogout}>
                            <span className={styles.logoutIconButton}>
                                <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                            </span>
                        </button>
                    </div>
                )}
            </div>
            {isMobileNav && navigation}
        </header>
    );
};

export default Header;
