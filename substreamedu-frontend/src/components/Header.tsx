import React, { useContext, useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AuthContext } from '../store/AuthContext';
import { AuthService } from '../services/AuthService';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import styles from './Header.module.css';
import { isMobile as isMobileDevice } from 'react-device-detect';
import { FormattedMessage } from 'react-intl';
import LogOut from 'lucide-react/dist/esm/icons/log-out';
import MenuIcon from 'lucide-react/dist/esm/icons/menu';
import X from 'lucide-react/dist/esm/icons/x';
import { Send, User } from 'lucide-react';
import LanguageSelector from './LanguageSelector/LanguageSelector';
import { LanguageContext } from './LanguageContext';
import { RegionService } from '../services/RegionService';
import { SUPPORTED_LANGUAGES } from '../constants/languageConfig';

const TELEGRAM_SUPPORT_URL = 'https://t.me/substreamEdu';

const Header = () => {
    const { isLoggedIn, setIsLoggedIn, authorities } = useContext(AuthContext);
    const { isPlayerActive, fluentLanguage, setFluentLanguage } = useContext(LanguageContext);
    const [detectedRegion, setDetectedRegion] = useState<string>('US');
    const [isScrolled, setIsScrolled] = useState<boolean>(false);

    useEffect(() => {
        RegionService.getRegion().then(setDetectedRegion);
    }, []);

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
            } catch {}
            return;
        }
        setFluentLanguage(code);
        try {
            localStorage.setItem('fluentLanguage', code);
        } catch {}
    };

    const navigate = useNavigate();
    const location = useLocation();
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const dropdownRef = useRef<HTMLLIElement>(null);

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

    useEffect(() => {
        setIsMobileMenuOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        if (!isMobileMenuOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setIsMobileMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isMobileMenuOpen]);

    useEffect(() => {
        if (!isMobileMenuOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setIsMobileMenuOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isMobileMenuOpen]);

    useEffect(() => {
        if (isMobileScreen && isMobileMenuOpen) {
            const originalOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
            return () => {
                document.body.style.overflow = originalOverflow;
            };
        }
    }, [isMobileScreen, isMobileMenuOpen]);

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
    const isDashboard = location.pathname === '/dashboard' || (isHomepage && isLoggedIn);
    const showDesktopTelegramUtility = !isMobileScreen || !isLoggedIn;

    return (
        <>
        <header
            data-scrolled={isScrolled ? 'true' : 'false'}
            className={`${styles.header_container} ${!isLoggedIn && isHomepage ? styles.unauthenticatedLanding : ''}`.trim()}
        >
            {isLoggedIn && !isDashboard && !isOnboarding && !isPlayerActive && (
                <nav className={styles.navigation} aria-label="Primary navigation">
                    <ul className={styles.navList}>
                        {!isMobileNav ? (
                            <>
                                <li>
                                    <Link
                                        to="/videos"
                                        className={`${styles.navItem} ${location.pathname === "/videos" ? styles.active : ""}`}
                                    >
                                        <FormattedMessage id="videoPlayer" defaultMessage="Video Player" />
                                    </Link>
                                </li>
                                <li>
                                    <Link
                                        to="/songs"
                                        className={`${styles.navItem} ${location.pathname.startsWith("/songs") ? styles.active : ""}`}
                                    >
                                        <FormattedMessage id="songs" defaultMessage="Songs" />
                                    </Link>
                                </li>
                                <li>
                                    <Link
                                        to="/books"
                                        className={`${styles.navItem} ${location.pathname.startsWith("/books") ? styles.active : ""}`}
                                    >
                                        <FormattedMessage id="booksMenu" defaultMessage="Books" />
                                    </Link>
                                </li>
                                <li>
                                    <Link
                                        to="/text-paste"
                                        className={`${styles.navItem} ${location.pathname.startsWith("/text-paste") ? styles.active : ""}`}
                                    >
                                        <FormattedMessage id="textPaste" defaultMessage="Text" />
                                    </Link>
                                </li>
                                <li>
                                    <Link
                                        to="/subtitles"
                                        className={`${styles.navItem} ${location.pathname.startsWith("/subtitles") ? styles.active : ""}`}
                                    >
                                        <FormattedMessage id="subtitles" defaultMessage="Subtitles" />
                                    </Link>
                                </li>
                                <li>
                                    <Link
                                        to="/dictionary"
                                        className={`${styles.navItem} ${location.pathname === "/dictionary" || location.pathname.startsWith("/dictionary/resources/") ? styles.active : ""}`}
                                    >
                                        <FormattedMessage id="dictionary" defaultMessage="Dictionary" />
                                    </Link>
                                </li>
                                <li>
                                    <Link
                                        to="/learning"
                                        className={`${styles.navItem} ${location.pathname.startsWith("/learning") ? `${styles.active} ${styles.activeNavItem}` : ""}`}
                                    >
                                        <FormattedMessage id="learning" defaultMessage="Learning" />
                                    </Link>
                                </li>
                                <li>
                                    <Link
                                        to="/groups"
                                        className={`${styles.navItem} ${location.pathname.startsWith("/groups") ? styles.active : ""}`}
                                    >
                                        <FormattedMessage id="groups" defaultMessage="Groups" />
                                    </Link>
                                </li>
                                <li>
                                    <Link
                                        to="/telegramBot"
                                        className={`${styles.navItem} ${location.pathname.startsWith("/telegramBot") ? styles.active : ""}`}
                                    >
                                        <FormattedMessage id="telegramChannelMenu" defaultMessage="TelegramBot" />
                                    </Link>
                                </li>
                                {authorities.includes('SYSTEM_ADMIN') && (
                                    <li>
                                        <Link
                                            to="/admin"
                                            className={`${styles.navItem} ${location.pathname === "/admin" ? styles.active : ""}`}
                                        >
                                            <FormattedMessage id="admin" defaultMessage="Admin" />
                                        </Link>
                                    </li>
                                )}
                            </>
                        ) : (
                            <li ref={dropdownRef} className={styles.dropdown}>
                                <button
                                    type="button"
                                    className={styles.menu}
                                    aria-label="Menu"
                                    aria-expanded={isMobileMenuOpen}
                                    onClick={(e: React.MouseEvent) => {
                                        e.stopPropagation();
                                        setIsMobileMenuOpen(!isMobileMenuOpen);
                                    }}
                                >
                                    {isMobileMenuOpen ? (
                                        <X size={20} strokeWidth={1.75} />
                                    ) : (
                                        <MenuIcon size={20} strokeWidth={1.75} />
                                    )}
                                </button>
                                {!isMobileScreen && (
                                    <div className={`${styles.dropdownContent} ${isMobileMenuOpen ? styles.showMobileMenu : ''}`}>
                                        <Link
                                            to="/videos"
                                            className={`${styles.dropdownLink} ${location.pathname === "/videos" ? styles.active : ""}`}
                                            onClick={() => setIsMobileMenuOpen(false)}
                                        >
                                            <FormattedMessage id="videoPlayer" defaultMessage="Video Player" />
                                        </Link>
                                        <Link
                                            to="/songs"
                                            className={`${styles.dropdownLink} ${location.pathname.startsWith("/songs") ? styles.active : ""}`}
                                            onClick={() => setIsMobileMenuOpen(false)}
                                        >
                                            <FormattedMessage id="songs" defaultMessage="Songs" />
                                        </Link>
                                        <Link
                                            to="/books"
                                            className={`${styles.dropdownLink} ${location.pathname.startsWith("/books") ? styles.active : ""}`}
                                            onClick={() => setIsMobileMenuOpen(false)}
                                        >
                                            <FormattedMessage id="booksMenu" defaultMessage="Books" />
                                        </Link>
                                        <Link
                                            to="/text-paste"
                                            className={`${styles.dropdownLink} ${location.pathname.startsWith("/text-paste") ? styles.active : ""}`}
                                            onClick={() => setIsMobileMenuOpen(false)}
                                        >
                                            <FormattedMessage id="textPaste" defaultMessage="Text" />
                                        </Link>
                                        <Link
                                            to="/subtitles"
                                            className={`${styles.dropdownLink} ${location.pathname.startsWith("/subtitles") ? styles.active : ""}`}
                                            onClick={() => setIsMobileMenuOpen(false)}
                                        >
                                            <FormattedMessage id="subtitles" defaultMessage="Subtitles" />
                                        </Link>
                                        <Link
                                            to="/dictionary"
                                            className={`${styles.dropdownLink} ${location.pathname === "/dictionary" || location.pathname.startsWith("/dictionary/resources/") ? styles.active : ""}`}
                                            onClick={() => setIsMobileMenuOpen(false)}
                                        >
                                            <FormattedMessage id="dictionary" defaultMessage="Dictionary" />
                                        </Link>
                                        <Link
                                            to="/learning"
                                            className={`${styles.dropdownLink} ${location.pathname.startsWith("/learning") ? `${styles.active} ${styles.activeNavItem}` : ""}`}
                                            onClick={() => setIsMobileMenuOpen(false)}
                                        >
                                            <FormattedMessage id="learning" defaultMessage="Learning" />
                                        </Link>
                                        <Link
                                            to="/groups"
                                            className={`${styles.dropdownLink} ${location.pathname.startsWith("/groups") ? styles.active : ""}`}
                                            onClick={() => setIsMobileMenuOpen(false)}
                                        >
                                            <FormattedMessage id="groups" defaultMessage="Groups" />
                                        </Link>
                                        <div className={styles.dropdownItem}>
                                            <Link
                                                to="/telegramBot"
                                                className={`${styles.dropdownLink} ${location.pathname.startsWith("/telegramBot") ? styles.active : ""}`}
                                                onClick={() => setIsMobileMenuOpen(false)}
                                            >
                                                <FormattedMessage id="telegramChannelMenu" defaultMessage="TelegramBot" />
                                            </Link>
                                        </div>
                                        {authorities.includes('SYSTEM_ADMIN') && (
                                            <Link
                                                to="/admin"
                                                className={`${styles.dropdownLink} ${location.pathname === "/admin" ? styles.active : ""}`}
                                                onClick={() => setIsMobileMenuOpen(false)}
                                            >
                                                <FormattedMessage id="admin" defaultMessage="Admin" />
                                            </Link>
                                        )}
                                        {isLoggedIn && (
                                            <Link
                                                to="/profile"
                                                className={`${styles.dropdownLink} ${location.pathname === "/profile" ? styles.active : ""}`}
                                                onClick={() => setIsMobileMenuOpen(false)}
                                            >
                                                <FormattedMessage id="profile" defaultMessage="Profile" />
                                            </Link>
                                        )}
                                        {isLoggedIn && (
                                            <button
                                                type="button"
                                                className={styles.logoutLink}
                                                onClick={() => {
                                                    setIsMobileMenuOpen(false);
                                                    handleLogout();
                                                }}
                                            >
                                                <FormattedMessage id="exit" defaultMessage="Exit" />
                                            </button>
                                        )}
                                    </div>
                                )}
                            </li>
                        )}
                    </ul>
                </nav>
            )}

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
                {(location.pathname.startsWith('/text-paste') || location.pathname.startsWith('/texts-demo') || location.pathname.startsWith('/songs') || location.pathname.startsWith('/subtitles') || location.pathname.startsWith('/books')) && (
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
                        aria-label="Telegram support"
                        title="Telegram support"
                        className={styles.utilityIconButton}
                    >
                        <Send size={16} strokeWidth={1.75} aria-hidden="true" />
                    </a>
                )}

                {isLoggedIn && (
                    <Link
                        to="/profile"
                        aria-label="Profile"
                        title="Profile"
                        className={`${styles.utilityIconButton} ${location.pathname === '/profile' ? styles.utilityIconButtonActive : ''} ${location.pathname !== '/dashboard' && location.pathname !== '/' ? styles.desktopOnly : ''}`.trim()}
                    >
                        <User size={16} strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                )}

                {!isLoggedIn && location.pathname !== '/login' && !['/youtube-demo', '/demo', '/movies'].includes(location.pathname) && (
                    <div className={styles.languageSelectCompact}>
                        <Link to="/login" className={styles.signUpButton}>
                            <FormattedMessage id="signIn" defaultMessage="Login" />
                        </Link>
                    </div>
                )}

                {isLoggedIn && (
                    <div className={`${styles.user_container} ${location.pathname !== '/dashboard' && location.pathname !== '/' ? styles.desktopOnly : ''}`}>
                        <div
                            aria-label="User Logout Button"
                            title="Log out"
                            tabIndex={0}
                            role="button"
                            className={styles.userProfile}
                            onClick={handleLogout}
                            onKeyDown={(e: React.KeyboardEvent) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleLogout();
                                }
                            }}
                        >
                            <div className={styles.logoutIconButton}>
                                <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </header>
        {typeof document !== 'undefined' && isMobileScreen && createPortal(
            <AnimatePresence>
                {isMobileMenuOpen && (
                    <>
                        <motion.div
                            key="bottom-sheet-backdrop"
                            className={styles.bottomSheetBackdrop}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            onClick={() => setIsMobileMenuOpen(false)}
                        />
                        <motion.div
                            key="bottom-sheet-content"
                            className={styles.bottomSheet}
                            drag="y"
                            dragConstraints={{ top: 0 }}
                            dragElastic={{ top: 0, bottom: 0.5 }}
                            onDragEnd={(_e, info) => {
                                if (info.offset.y > 80 || info.velocity.y > 400) {
                                    setIsMobileMenuOpen(false);
                                }
                            }}
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', bounce: 0, duration: 0.25 }}
                        >
                            <div className={styles.dragHandleContainer}>
                                <div className={styles.dragHandle} />
                            </div>
                            <nav className={styles.bottomSheetNav} aria-label="Mobile navigation">
                                <Link
                                    to="/videos"
                                    className={`${styles.bottomSheetLink} ${location.pathname === "/videos" ? styles.active : ""}`}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <FormattedMessage id="videoPlayer" defaultMessage="Video Player" />
                                </Link>
                                <Link
                                    to="/songs"
                                    className={`${styles.bottomSheetLink} ${location.pathname.startsWith("/songs") ? styles.active : ""}`}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <FormattedMessage id="songs" defaultMessage="Songs" />
                                </Link>
                                <Link
                                    to="/books"
                                    className={`${styles.bottomSheetLink} ${location.pathname.startsWith("/books") ? styles.active : ""}`}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <FormattedMessage id="booksMenu" defaultMessage="Books" />
                                </Link>
                                <Link
                                    to="/text-paste"
                                    className={`${styles.bottomSheetLink} ${location.pathname.startsWith("/text-paste") ? styles.active : ""}`}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <FormattedMessage id="textPaste" defaultMessage="Text" />
                                </Link>
                                <Link
                                    to="/subtitles"
                                    className={`${styles.bottomSheetLink} ${location.pathname.startsWith("/subtitles") ? styles.active : ""}`}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <FormattedMessage id="subtitles" defaultMessage="Subtitles" />
                                </Link>
                                <Link
                                    to="/dictionary"
                                    className={`${styles.bottomSheetLink} ${location.pathname === "/dictionary" || location.pathname.startsWith("/dictionary/resources/") ? styles.active : ""}`}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <FormattedMessage id="dictionary" defaultMessage="Dictionary" />
                                </Link>
                                <Link
                                    to="/learning"
                                    className={`${styles.bottomSheetLink} ${location.pathname.startsWith("/learning") ? styles.active : ""}`}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <FormattedMessage id="learning" defaultMessage="Learning" />
                                </Link>
                                <Link
                                    to="/groups"
                                    className={`${styles.bottomSheetLink} ${location.pathname.startsWith("/groups") ? styles.active : ""}`}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <FormattedMessage id="groups" defaultMessage="Groups" />
                                </Link>
                                <Link
                                    to="/telegramBot"
                                    className={`${styles.bottomSheetLink} ${location.pathname.startsWith("/telegramBot") ? styles.active : ""}`}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <FormattedMessage id="telegramChannelMenu" defaultMessage="TelegramBot" />
                                </Link>
                                <a
                                    href={TELEGRAM_SUPPORT_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={styles.bottomSheetSupportLink}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    <Send size={16} strokeWidth={1.75} aria-hidden="true" />
                                    <span>Telegram support</span>
                                </a>
                                {authorities.includes('SYSTEM_ADMIN') && (
                                    <Link
                                        to="/admin"
                                        className={`${styles.bottomSheetLink} ${location.pathname === "/admin" ? styles.active : ""}`}
                                        onClick={() => setIsMobileMenuOpen(false)}
                                    >
                                        <FormattedMessage id="admin" defaultMessage="Admin" />
                                    </Link>
                                )}
                                {isLoggedIn && (
                                    <Link
                                        to="/profile"
                                        className={`${styles.bottomSheetLink} ${location.pathname === "/profile" ? styles.active : ""}`}
                                        onClick={() => setIsMobileMenuOpen(false)}
                                    >
                                        <FormattedMessage id="profile" defaultMessage="Profile" />
                                    </Link>
                                )}
                                {isLoggedIn && (
                                    <button
                                        type="button"
                                        className={styles.bottomSheetLogout}
                                        onClick={() => {
                                            setIsMobileMenuOpen(false);
                                            handleLogout();
                                        }}
                                    >
                                        <FormattedMessage id="exit" defaultMessage="Exit" />
                                    </button>
                                )}
                            </nav>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>,
            document.body
        )}
        </>
    );
};

export default Header;
