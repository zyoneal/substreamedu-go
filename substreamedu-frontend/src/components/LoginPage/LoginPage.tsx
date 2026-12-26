import React, { useContext, useState, useRef, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { GoogleLogin, CredentialResponse } from "@react-oauth/google";

import { translateKnown } from '../../locales/knownMessages';
import { axiosService } from "../../services/AxiosService";
import { urls } from "../../constants/urls";
import { debugLog, debugError } from "../../utils/debug";
import X from "lucide-react/dist/esm/icons/x";
import Edit2 from "lucide-react/dist/esm/icons/edit-2";
import AlertCircle from "lucide-react/dist/esm/icons/alert-circle";
import { ReactComponent as GoogleIcon } from "../../icons/google.svg";
import { AuthService } from "../../services/AuthService";
import { AnalyticsService } from "../../services/AnalyticsService";
import { GuestLimitService } from "../../services/GuestLimitService";
import { AuthContext } from "../../store/AuthContext";
import Login from "./Login/Login";
import { OtpCodeInput } from "./OtpCodeInput";
import { OPEN_SESAME, sesameFor } from "./openSesame";
import { OPEN_SECONDS } from "../PhraseStage/stage";
import { prefersReducedMotion, usePhraseStage } from "../PhraseStage/usePhraseStage";
import { useIntl } from "react-intl";
import { motion, AnimatePresence } from "framer-motion";
import styles from "./css/LoginPage.module.css";
import { constants } from "../../constants/constants";
import { usePixzenTheme } from "../HomePage/pixzen/usePixzenTheme";

interface LoginLocationState {
    returnUrl?: string;
}

const getPostLoginDestination = (locationState?: unknown): string => {
    const pendingWord = GuestLimitService.getPendingSaveWord();
    if (pendingWord) {
        if (pendingWord.videoUrl) {
            sessionStorage.setItem('videoUrl', pendingWord.videoUrl);
        }
        if (pendingWord.timecode !== undefined) {
            sessionStorage.setItem('videoCurrentTime', pendingWord.timecode.toString());
        }
        if (pendingWord.returnUrl) {
            return pendingWord.returnUrl;
        }
        if (pendingWord.videoUrl) {
            return "/videos";
        }
    }
    const state = locationState as LoginLocationState | null | undefined;
    if (state?.returnUrl) {
        return state.returnUrl;
    }
    return "/";
};

const CODE_LENGTH = 6;
/** Without the 3D scene the confirmation only needs to be noticed. */
const SHORT_WAIT_SECONDS = 0.4;

const LoginError: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className={styles.error} role="alert" aria-live="polite">
        <AlertCircle size={18} aria-hidden="true" />
        <span>{children}</span>
    </div>
);

const CustomGoogleButton: React.FC<{ onSignedIn: () => void }> = ({ onSignedIn }) => {
    const [loginError, setLoginError] = useState<string>("");
    const intl = useIntl();
    const googleButtonRef = useRef<HTMLDivElement>(null);

    const handleGoogleLoginSuccess = async (response: CredentialResponse) => {
        if (!response.credential) {
            debugError("No credential received");
            setLoginError(intl.formatMessage({ id: 'login.googleNoCredential', defaultMessage: 'Google login failed. No credential received.' }));
            return;
        }

        try {
            debugLog("Google Response:", response);

            const backendResponse = await axiosService.post(
                urls.auth.google,
                { token: response.credential }
            );

            debugLog("Backend Response:", backendResponse.data);

            const { userId, token, email, role, isNewUser, createdAt } = backendResponse.data;

            localStorage.setItem("jwt", token);
            if (email) {
                localStorage.setItem(constants.userId, userId);
                localStorage.setItem(constants.userEmail, email);
            }
            if (role) {
                AuthService.setAuthoritiesList([role]);
            }

            AnalyticsService.identify(userId, { role, createdAt });
            if (isNewUser) {
                AnalyticsService.trackSignup('google');
            }

            onSignedIn();
        } catch (error) {
            debugError("Google login failed:", error);
            setLoginError(intl.formatMessage({ id: 'login.googleFailed', defaultMessage: 'Google login failed. Please try again.' }));
        }
    };

    const handleCustomButtonClick = () => {
        const googleButton = googleButtonRef.current?.querySelector('div[role="button"]') as HTMLElement;
        if (googleButton) {
            googleButton.click();
        }
    };

    return (
        <div className={styles.googleSignIn}>
            <div ref={googleButtonRef} className={styles.hiddenGoogleButton}>
                <GoogleLogin
                    onSuccess={handleGoogleLoginSuccess}
                    onError={() => setLoginError(intl.formatMessage({ id: 'login.googleFailed', defaultMessage: 'Google login failed. Please try again.' }))}
                    theme="outline"
                    size="large"
                    text="signin_with"
                    locale={intl.locale}
                />
            </div>

            <button
                type="button"
                className={styles.customGoogleButton}
                onClick={handleCustomButtonClick}
                aria-label={intl.formatMessage({
                    id: "continueWithGoogle",
                    defaultMessage: "Continue with Google"
                })}
            >
                <span className={styles.googleTile}><GoogleIcon className={styles.googleIcon} aria-hidden="true" /></span>
                <span>
                    {intl.formatMessage({
                        id: "continueWithGoogle",
                        defaultMessage: "Continue with Google"
                    })}
                </span>
            </button>

            {loginError && <LoginError>{loginError}</LoginError>}
        </div>
    );
};

const LoginPage: React.FC = () => {
    const [loginError, setLoginError] = useState<string>("");
    const [otp, setOtp] = useState<string>("");
    const [email, setEmail] = useState<string>("");
    const [otpSent, setOtpSent] = useState<boolean>(false);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [otpLoading, setOtpLoading] = useState<boolean>(false);
    const [otpVerified, setOtpVerified] = useState<boolean>(false);
    const [otpShake, setOtpShake] = useState<boolean>(false);
    const [codeResent, setCodeResent] = useState<boolean>(false);

    const navigate = useNavigate();
    const location = useLocation();
    const { setIsLoggedIn } = useContext(AuthContext);
    const intl = useIntl();
    usePixzenTheme();

    const [entering, setEntering] = useState<boolean>(false);
    const [peek, setPeek] = useState<boolean>(false);
    const verifyingRef = useRef(false);
    const enteringRef = useRef(false);

    const meaning = sesameFor(intl.locale);
    const look = useMemo(() => ({
        pairs: [{ front: OPEN_SESAME.lines, side: meaning.lines, height: 1 }],
        intro: 'side' as const, world: 'login', openWorld: 'open',
    }), [meaning]);
    // Every digit of the code turns the phrase a little further, like a key in a lock.
    const { page, canvas, place, engine, drawing } = usePhraseStage(look, peek ? 1 : otpSent ? otp.length / CODE_LENGTH : 0);

    /** The doors open first, then the visitor walks in. */
    const enter = () => {
        if (enteringRef.current) return;
        enteringRef.current = true;
        setEntering(true);
        engine.current?.open();
        import("../DashboardPage/DashboardPage").catch(() => undefined); // Ready behind the doors; the router reports a failure.
        const wait = drawing && !prefersReducedMotion() ? OPEN_SECONDS : SHORT_WAIT_SECONDS;
        setTimeout(() => {
            localStorage.removeItem('emailForOtp');
            localStorage.removeItem('waitingForOtp');
            setIsLoggedIn(true);
            navigate(getPostLoginDestination(location.state), { replace: true });
        }, wait * 1000);
    };

    useEffect(() => {
        const savedEmail = localStorage.getItem('emailForOtp');
        const waitingForOtp = localStorage.getItem('waitingForOtp');

        if (savedEmail && waitingForOtp === 'true') {
            setEmail(savedEmail);
            setOtpSent(true);
        }
    }, []);

    const handleLogin = async (email: string, isResend = false) => {
        setLoginError("");
        setCodeResent(false);
        setEmail(email);
        setIsLoading(true);

        try {
            const loginResult = await AuthService.login(email);
            debugLog("Login result:", loginResult);

            // Success - proceed to OTP verification
            localStorage.setItem('emailForOtp', email);
            localStorage.setItem('waitingForOtp', 'true');
            setOtp("");
            setPeek(false);
            setOtpSent(true);
            setCodeResent(isResend);
        } catch (error: unknown) {
            debugError("Login error:", error);
            const errMessage = error instanceof Error ? error.message : "";
            const errorMessage = errMessage || intl.formatMessage({
                id: "incorrectLogin",
                defaultMessage: "Failed to send code. Please check your email."
            });
            setLoginError(errorMessage);
        } finally {
            setIsLoading(false);
        }
    };

    const rejectCode = (message: string) => {
        engine.current?.crumble();
        setOtp("");
        setLoginError(message);
        setOtpShake(true);
        setTimeout(() => setOtpShake(false), 500);
    };

    const handleVerifyOtp = async (code: string) => {
        if (code.length < CODE_LENGTH || verifyingRef.current || otpVerified) return;

        verifyingRef.current = true;
        setOtpLoading(true);
        setLoginError("");
        setCodeResent(false);

        try {
            const verifyResult = await AuthService.verify(email, code);
            if (verifyResult) {
                const userId = (typeof verifyResult === 'object' ? verifyResult.userId : undefined) || AuthService.getUserId() || '';
                const isNewUser = typeof verifyResult === 'object' ? Boolean(verifyResult.isNewUser) : false;
                AnalyticsService.identify(userId);
                if (isNewUser) {
                    AnalyticsService.trackSignup('otp');
                }

                setOtpVerified(true);
                enter();
            } else {
                rejectCode(intl.formatMessage({
                    id: "invalidOtp",
                    defaultMessage: "Invalid code. Please check and try again."
                }));
            }
        } catch (error) {
            debugError("OTP verification error:", error);
            const status = (error as { response?: { status?: number } })?.response?.status;
            rejectCode(status === 401
                ? intl.formatMessage({ id: "invalidOtp", defaultMessage: "Invalid code. Please check and try again." })
                : status === 400
                    ? intl.formatMessage({ id: "otpBlocked", defaultMessage: "Too many attempts. Request a new code." })
                    : intl.formatMessage({ id: "otpVerificationFailed", defaultMessage: "Verification failed. Please try again." }));
        } finally {
            verifyingRef.current = false;
            setOtpLoading(false);
        }
    };

    const handleBackToEmail = () => {
        localStorage.removeItem('emailForOtp');
        localStorage.removeItem('waitingForOtp');
        setOtpSent(false);
        setOtp("");
        setPeek(false);
        setOtpVerified(false);
        setOtpShake(false);
        setCodeResent(false);
        setLoginError("");
    };

    const handleResendCode = async () => {
        await handleLogin(email, true);
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && !enteringRef.current) {
                navigate("/", { replace: true });
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [navigate]);

    return (
        <div ref={page} className={styles.page} data-entering={entering}>
            <canvas ref={canvas} className={styles.canvas} data-ready={drawing === true} aria-hidden="true" />

            <header className={styles.header}>
                <Link to="/" className={styles.brand} aria-label="SubStreamEdu">
                    <img src="/logo192.png" width={32} height={32} alt="" />
                    SubStreamEdu
                </Link>
                <Link to="/" replace className={styles.closeButton}
                    aria-label={intl.formatMessage({ id: 'login.close', defaultMessage: 'Close login' })}>
                    <X size={24} strokeWidth={1.75} aria-hidden="true" />
                </Link>
            </header>

            <div className={styles.layout}>
                <div className={styles.panel}>
                    <AnimatePresence mode="wait" initial={false}>
                        {!otpSent ? (
                            <motion.section
                                key="email-step"
                                aria-labelledby="login-title"
                                initial={{ opacity: 0, x: -16 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -16 }}
                                transition={{ duration: 0.2, ease: "easeOut" }}
                            >
                                <h1 id="login-title">
                                    {intl.formatMessage({ id: "login.title", defaultMessage: "Sign in without a password" })}
                                </h1>
                                <p className={styles.lead}>
                                    {intl.formatMessage({
                                        id: "login.lead",
                                        defaultMessage: "We will email you a code. No account yet? It will be created for you."
                                    })}
                                </p>

                                <Login
                                    initialEmail={email}
                                    onLogin={handleLogin}
                                    onType={() => engine.current?.nudge()}
                                    loginError={loginError}
                                    isLoading={isLoading}
                                />

                                <p className={styles.divider}>
                                    {intl.formatMessage({ id: "orContinueWithGoogle", defaultMessage: "or" })}
                                </p>

                                <CustomGoogleButton onSignedIn={enter} />
                            </motion.section>
                        ) : (
                            <motion.section
                                key="otp-step"
                                aria-labelledby="login-title"
                                initial={{ opacity: 0, x: 16 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 16 }}
                                transition={{ duration: 0.2, ease: "easeOut" }}
                            >
                                <h1 id="login-title">
                                    {intl.formatMessage({ id: "enterEmailCode", defaultMessage: "Enter verification code" })}
                                </h1>
                                <div className={styles.emailDisplay}>
                                    <span>{email}</span>
                                    <button
                                        type="button"
                                        onClick={handleBackToEmail}
                                        disabled={otpLoading || entering}
                                        aria-label={intl.formatMessage({ id: 'login.changeEmail', defaultMessage: 'Change email' })}
                                        data-tip={intl.formatMessage({ id: 'login.changeEmail', defaultMessage: 'Change email' })}
                                    >
                                        <Edit2 size={18} aria-hidden="true" />
                                    </button>
                                </div>
                                <p id="otp-helper" className={styles.lead}>
                                    {intl.formatMessage({
                                        id: "enterEmailCodeHelper",
                                        defaultMessage: "We sent a code to your email. Check your spam folder if you don't see it."
                                    })}
                                </p>

                                <OtpCodeInput
                                    value={otp}
                                    onChange={(nextOtp) => {
                                        setOtp(nextOtp);
                                        setPeek(false);
                                        if (loginError) setLoginError("");
                                        handleVerifyOtp(nextOtp);
                                    }}
                                    onSubmit={() => handleVerifyOtp(otp)}
                                    isVerifying={otpLoading}
                                    isVerified={otpVerified}
                                    hasError={otpShake}
                                    verifiedLabel={intl.formatMessage({ id: "otpVerified", defaultMessage: "Verified" })}
                                    ariaLabel={intl.formatMessage({ id: 'login.codeLabel', defaultMessage: 'Confirmation code' })}
                                    ariaDescribedBy="otp-helper"
                                />

                                <div className={styles.otpActions}>
                                    {otpLoading ? (
                                        <p role="status">{intl.formatMessage({ id: "verifying", defaultMessage: "Verifying..." })}</p>
                                    ) : (
                                        <button type="button" onClick={handleResendCode} className={styles.resendButton}
                                            disabled={isLoading || entering}>
                                            {intl.formatMessage({ id: "resendCode", defaultMessage: "Resend code" })}
                                        </button>
                                    )}
                                </div>
                            </motion.section>
                        )}
                    </AnimatePresence>

                    {codeResent && (
                        <p className={styles.notice} role="status">
                            {intl.formatMessage({ id: "codeResent", defaultMessage: "A new code is on its way." })}
                        </p>
                    )}

                    {loginError && <LoginError>{translateKnown(intl, loginError)}</LoginError>}
                </div>

                <div className={styles.scene}>
                    <div ref={place} className={styles.place} aria-hidden="true">
                        {drawing === false && (
                            <div className={styles.flat}>
                                <span lang="en">{OPEN_SESAME.lines[0]}<br />{OPEN_SESAME.lines[1]}</span>
                                <span>{meaning.lines[0]}<br />{meaning.lines[1]}</span>
                            </div>
                        )}
                    </div>
                    <div className={styles.caption}>
                        <p lang="en">
                            {OPEN_SESAME.before}
                            <button type="button" className={styles.phrase} data-text={OPEN_SESAME.text}
                                aria-pressed={peek} onClick={() => setPeek(!peek)}>
                                {OPEN_SESAME.text}
                            </button>
                        </p>
                        <p className={styles.meaning}>{meaning.text}</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;
