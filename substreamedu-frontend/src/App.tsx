import React, { useEffect, useMemo, useState, useRef } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import AppRoutes from './routes/routes';
import { PageProgress } from './routes/PageHold';
import Header from './components/Header';
import { urls } from './constants/urls';
import useAuth, { useBackgroundImage } from './hooks/useAuth';
import { setupInterceptors } from './services/AxiosService';
import { AuthContext } from './store/AuthContext';
import { LanguageContext } from "./components/LanguageContext";
import LoadingPage from "./components/LoadingPage/LoadingPage";
import { FormattedMessage, IntlProvider, useIntl } from 'react-intl';
import PremiumLimitModal from './components/PremiumLimitModal';
import { TooltipLayer } from './components/ui/Tooltip';
import ScrollToTop from './components/ScrollToTop';
import { isMemberPath } from './routes/memberPaths';
import { SUPPORTED_LANGUAGES } from './constants/languageConfig';
import { allowedLanguage, savedTranslationLanguage } from './utils/ukraine';

import { CheckCircle2, X } from 'lucide-react';
import { resolveBrowserLocale, getLocaleMessages } from './locales/homeTranslations';
import { AnalyticsService } from './services/AnalyticsService';
import { usePendingWordAutoSave } from './hooks/usePendingWordAutoSave';

const PendingSaveHandler: React.FC<{ isLoggedIn: boolean }> = ({ isLoggedIn }) => {
    const intl = useIntl();
    const { savedNotification, setSavedNotification } = usePendingWordAutoSave(isLoggedIn);

    if (!savedNotification) return null;

    return (
        <div
            role="status"
            aria-live="polite"
            style={{
                position: 'fixed',
                top: '80px',
                right: '24px',
                zIndex: 9999,
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                backgroundColor: 'var(--color-surface-elevated)',
                border: '1px solid var(--color-hairline-strong)',
                color: 'var(--color-ink)',
                padding: '16px 24px',
                borderRadius: 'var(--rounded-xl)',
                boxShadow: '0 24px 30px -10px rgba(0, 0, 0, 0.5)',
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontWeight: 600, fontSize: '15px' }}>
                <CheckCircle2 size={18} style={{ color: 'var(--color-success)', flexShrink: 0 }} aria-hidden="true" />
                <span>{savedNotification.alreadyExists
                    ? intl.formatMessage({ id: 'pendingSave.exists', defaultMessage: '"{word}" is already in your dictionary.' }, { word: savedNotification.word })
                    : intl.formatMessage({ id: 'pendingSave.saved', defaultMessage: 'Saved "{word}" to your dictionary!' }, { word: savedNotification.word })}</span>
                <button
                    type="button"
                    aria-label={intl.formatMessage({ id: 'notification.close', defaultMessage: 'Close notification' })}
                    onClick={() => setSavedNotification(null)}
                    style={{
                        marginLeft: 'auto',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--color-body)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minWidth: '32px',
                        minHeight: '32px',
                        padding: '6px',
                        borderRadius: 'var(--rounded-md)',
                    }}
                >
                    <X size={16} aria-hidden="true" />
                </button>
            </div>
            
            <div style={{ borderTop: '1px solid var(--color-hairline)', paddingTop: '10px', marginTop: '2px', fontSize: '13px' }}>
                <div style={{ marginBottom: '8px', color: 'var(--color-body)' }}>
                    {intl.formatMessage({ id: 'pendingSave.reminder', defaultMessage: 'Don\'t forget this word! Practice it tomorrow.' })}
                </div>
                <a 
                    href="/telegramBot" 
                    onClick={() => setSavedNotification(null)}
                    style={{ 
                        display: 'inline-block',
                        background: 'var(--accent)',
                        color: 'var(--color-canvas)',
                        padding: '6px 14px',
                        borderRadius: 'var(--rounded-full)',
                        textDecoration: 'none',
                        fontWeight: 700,
                        fontSize: '12px'
                    }}
                >
                    {intl.formatMessage({ id: 'pendingSave.telegram', defaultMessage: 'Connect Telegram Bot' })}
                </a>
            </div>
        </div>
    );
};

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 1000 * 60 * 5,
            gcTime: 1000 * 60 * 30,
            refetchOnWindowFocus: false,
            retry: 1,
        },
    },
});

/** PageHold renders this again until the sign-in page is ready: a new state object each time would navigate forever. */
const SignInFirst: React.FC<{ returnUrl: string }> = ({ returnUrl }) => {
    const state = useMemo(() => ({ returnUrl }), [returnUrl]);
    return <Navigate to={urls.login} replace state={state} />;
};

const App: React.FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { isLoggedIn, setIsLoggedIn, isLoading, authorities, setAuthorities } = useAuth(navigate);

    const [learningLanguage, setLearningLanguage] = useState('');
    const [fluentLanguage, setFluentLanguage] = useState(() => {
        const saved = localStorage.getItem('fluentLanguage');
        if (saved) {
            if (saved !== 'en' && SUPPORTED_LANGUAGES.some(l => l.code === saved)) {
                const allowed = savedTranslationLanguage(saved);
                if (allowed !== saved) {
                    try {
                        localStorage.setItem('fluentLanguage', allowed);
                    } catch { /* The replacement still applies to this visit. */ }
                }
                return allowed;
            }
            try {
                localStorage.removeItem('fluentLanguage');
            } catch {}
        }
        const browserLang = allowedLanguage(typeof navigator !== 'undefined' && navigator.language ? navigator.language.split('-')[0].toLowerCase() : '');
        if (browserLang && browserLang !== 'en' && SUPPORTED_LANGUAGES.some(l => l.code === browserLang)) {
            try {
                localStorage.setItem('fluentLanguage', browserLang);
            } catch {}
            return browserLang;
        }
        return '';
    });

    const uiLocale = useMemo(() => resolveBrowserLocale(), []);
    const uiMessages = useMemo(() => getLocaleMessages(uiLocale), [uiLocale]);

    useEffect(() => {
        if (typeof document !== 'undefined') {
            document.documentElement.lang = uiLocale;
        }
    }, [uiLocale]);

    const authContextValue = useMemo(
        () => ({
            isLoggedIn,
            setIsLoggedIn,
            authorities,
            setAuthorities
        }),
        [isLoggedIn, setIsLoggedIn, authorities, setAuthorities]
    );

    const [isPlayerActive, setIsPlayerActive] = useState(false);

    useEffect(() => {
        if (!['/videos', '/youtube-demo', '/demo', '/movies'].includes(location.pathname)) {
            setIsPlayerActive(false);
        }
    }, [location.pathname]);

    const languageContextValue = useMemo(
        () => ({
            learningLanguage,
            setLearningLanguage,
            fluentLanguage,
            setFluentLanguage,
            isPlayerActive,
            setIsPlayerActive,
        }),
        [learningLanguage, setLearningLanguage, fluentLanguage, setFluentLanguage, isPlayerActive, setIsPlayerActive]
    );

    const [premiumLimitType, setPremiumLimitType] = useState<'translation' | 'save' | 'guest_limit' | 'guest_save' | null>(null);

    useEffect(() => {
        AnalyticsService.init();
    }, []);

    useEffect(() => {
        const handleGuestLimit = () => setPremiumLimitType('guest_limit');
        const handleGuestSave = () => setPremiumLimitType('guest_save');
        const handlePremiumLimit = (e: Event) => {
            const customEvent = e as CustomEvent<{ type?: 'translation' | 'save' }>;
            const type = customEvent.detail?.type || 'save';
            setPremiumLimitType(type);
        };

        window.addEventListener('substreamedu:guest_limit_reached', handleGuestLimit);
        window.addEventListener('substreamedu:guest_save_reached', handleGuestSave);
        window.addEventListener('substreamedu:premium_limit_reached', handlePremiumLimit);

        return () => {
            window.removeEventListener('substreamedu:guest_limit_reached', handleGuestLimit);
            window.removeEventListener('substreamedu:guest_save_reached', handleGuestSave);
            window.removeEventListener('substreamedu:premium_limit_reached', handlePremiumLimit);
        };
    }, []);

    const interceptorsSetup = useRef(false);
    if (!interceptorsSetup.current) {
        setupInterceptors(setIsLoggedIn, navigate, setPremiumLimitType);
        interceptorsSetup.current = true;
    }

    const { loadOptimized } = useBackgroundImage(isLoggedIn);

    useEffect(() => {
        loadOptimized();
    }, [isLoggedIn, loadOptimized]);

    if (isLoading) {
        return (
            <IntlProvider locale={uiLocale} defaultLocale="en" messages={uiMessages}>
                <LoadingPage />
            </IntlProvider>
        );
    }

    if (!isLoggedIn && isMemberPath(location.pathname)) {
        return <SignInFirst returnUrl={location.pathname + location.search} />;
    }

    const isTiktokPage = location.pathname === '/tt';
    const isLoginPage = location.pathname === urls.login;

    return (
        <QueryClientProvider client={queryClient}>
            <GoogleOAuthProvider clientId="887938283003-7t4hh8127tcpkltcmseo2gkht3qm7vss.apps.googleusercontent.com">
                <AuthContext.Provider value={authContextValue}>
                    <LanguageContext.Provider value={languageContextValue}>
                        <IntlProvider locale={uiLocale} defaultLocale="en" messages={uiMessages}>
                            <PendingSaveHandler isLoggedIn={isLoggedIn} />
                            <div className="flex flex-col min-h-[100dvh] bg-canvas">
                                <a
                                    href="#main-content"
                                    className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[10000] focus:px-4 focus:py-2 focus:rounded-md focus:bg-ink focus:text-canvas focus:font-medium"
                                >
                                    <FormattedMessage id="common.skipToContent" defaultMessage="Skip to main content" />
                                </a>
                                <ScrollToTop />
                                <PageProgress />
                                {!isTiktokPage && !isLoginPage && <Header />}
                                <main id="main-content" className="flex-1 bg-canvas pt-0 pb-0">
                                    <div className="min-h-full flex flex-col bg-canvas">
                                        <div className="flex-1 bg-canvas">
                                            <AppRoutes />
                                        </div>
                                    </div>
                                </main>
                            </div>
                            <TooltipLayer />
                            <PremiumLimitModal
                                type={premiumLimitType}
                                onClose={() => setPremiumLimitType(null)}
                            />
                        </IntlProvider>
                    </LanguageContext.Provider>
                </AuthContext.Provider>
            </GoogleOAuthProvider>
            <ReactQueryDevtools initialIsOpen={false} />
        </QueryClientProvider>
    );
};

export default App;