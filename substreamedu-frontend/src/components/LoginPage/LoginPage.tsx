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
import { CODE_LENGTH, OtpCodeInput } from "./OtpCodeInput";
import { OPEN_SESAME, sesameFor } from "./openSesame";
import { OPEN_SECONDS } from "../PhraseStage/stage";
import { prefersReducedMotion, usePhraseStage } from "../PhraseStage/usePhraseStage";
import { useIntl } from "react-intl";
import { Button } from "../ui/button";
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

/** Without the 3D scene the confirmation only needs to be noticed. */
const SHORT_WAIT_SECONDS = 0.4;

const LoginError: React.FC<{ children: React.ReactNode; id?: string }> = ({ children, id }) => (
    <div id={id} className={styles.error} role="alert">
        <AlertCircle size={18} aria-hidden="true" />
        <span>{children}</span>
    </div>
);

interface GoogleButtonProps {
    onSignedIn: () => void;
    disabled: boolean;
    pending: boolean;
    setPending: (pending: boolean) => void;
}

const CustomGoogleButton = ({ onSignedIn, disabled, pending, setPending }: GoogleButtonProps) => {
    const [loginError, setLoginError] = useState<string>("");
    const intl = useIntl();
    const googleButtonRef = useRef<HTMLDivElement>(null);

    const handleGoogleLoginSuccess = async (response: CredentialResponse) => {
        if (disabled || pending) return;
        if (!response.credential) {
            debugError("No credential received");
            setLoginError(intl.formatMessage({ id: 'login.googleNoCredential', defaultMessage: 'Google login failed. No credential received.' }));
            return;
        }

        try {
            setPending(true);
            setLoginError("");

            const backendResponse = await axiosService.post(
                urls.auth.google,
                { token: response.credential }
            );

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
            setPending(false);
            debugError("Google login failed:", error);
            setLoginError(intl.formatMessage({ id: 'login.googleFailed', defaultMessage: 'Google login failed. Please try again.' }));
        }
    };

    const handleCustomButtonClick = () => {
        const googleButton = googleButtonRef.current?.querySelector<HTMLElement>('div[role="button"]');
        if (!googleButton) {
            setLoginError(intl.formatMessage({
                id: 'login.googleUnavailable',
                defaultMessage: 'Google sign-in is unavailable. Try again or use your email.',
            }));
            return;
        }
        setLoginError("");
        googleButton.click();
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

            <Button variant="outline" type="button" className={styles.customGoogleButton}
                onClick={handleCustomButtonClick} disabled={disabled || pending} aria-busy={pending}>
                <span className={styles.googleTile}><GoogleIcon className={styles.googleIcon} aria-hidden="true" /></span>
                {pending
                    ? intl.formatMessage({ id: "verifying", defaultMessage: "Verifying…" })
                    : intl.formatMessage({ id: "continueWithGoogle", defaultMessage: "Continue with Google" })}
            </Button>

            {loginError && <LoginError>{loginError}</LoginError>}
        </div>
    );
};

const LoginPage: React.FC = () => {
    const [loginError, setLoginError] = useState<string>("");
    const [otp, setOtp] = useState<string>("");
    const [email, setEmail] = useState(() => localStorage.getItem('waitingForOtp') === 'true'
        ? localStorage.getItem('emailForOtp') || '' : '');
    const [otpSent, setOtpSent] = useState(Boolean(email));
    const [googlePending, setGooglePending] = useState(false);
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

    const [entry, setEntry] = useState<'idle' | 'confirmed' | 'opening'>('idle');
    const entering = entry !== 'idle';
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
        const animate = drawing && !prefersReducedMotion();
        setEntry(animate ? 'opening' : 'confirmed');
        if (animate) engine.current?.open();
        import("../DashboardPage/DashboardPage").catch(() => undefined); // Ready behind the doors; the router reports a failure.
        const wait = animate ? OPEN_SECONDS : SHORT_WAIT_SECONDS;
        setTimeout(() => {
            localStorage.removeItem('emailForOtp');
            localStorage.removeItem('waitingForOtp');
            setIsLoggedIn(true);
            navigate(getPostLoginDestination(location.state), { replace: true });
        }, wait * 1000);
    };

    const handleLogin = async (email: string, isResend = false) => {
        if (isLoading || googlePending || verifyingRef.current || enteringRef.current) return;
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
            const fallback = intl.formatMessage({
                id: "known.login.sendFailed",
                defaultMessage: "Failed to send code. Please try again."
            });
            setLoginError(translateKnown(intl, errMessage, fallback));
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
        if (code.length !== CODE_LENGTH || isLoading || verifyingRef.current || otpVerified) return;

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
        <div ref={page} className={styles.page} data-entering={entering} data-opening={entry === 'opening'}>
            <div className={styles.room}>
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
                    <div className={styles.panel} data-step={otpSent ? "code" : "email"}>
                        {!otpSent ? (
                            <section key="email-step" aria-labelledby="login-title">
                                <h1 id="login-title">
                                    {intl.formatMessage({ id: "login.title", defaultMessage: "Sign in without a password" })}
                                </h1>
                                <p className={styles.lead}>
                                    {intl.formatMessage({
                                        id: "login.lead",
                                        defaultMessage: "We’ll email you a 6-digit code. If you’re new, we’ll create your account when you sign in."
                                    })}
                                </p>

                                <Login
                                    initialEmail={email}
                                    onLogin={handleLogin}
                                    onType={() => {
                                        if (loginError) setLoginError("");
                                        engine.current?.nudge();
                                    }}
                                    loginError={loginError}
                                    isLoading={isLoading}
                                    disabled={googlePending || entering}
                                />

                                <p className={styles.divider}>
                                    {intl.formatMessage({ id: "orContinueWithGoogle", defaultMessage: "or" })}
                                </p>

                                <CustomGoogleButton onSignedIn={enter} disabled={isLoading || entering}
                                    pending={googlePending} setPending={setGooglePending} />
                            </section>
                        ) : (
                            <section key="otp-step" aria-labelledby="login-title">
                                <h1 id="login-title">
                                    {intl.formatMessage({ id: "enterEmailCode", defaultMessage: "Enter your code" })}
                                </h1>
                                <div className={styles.emailDisplay}>
                                    <span>{email}</span>
                                    <button
                                        type="button"
                                        onClick={handleBackToEmail}
                                        disabled={isLoading || otpLoading || entering}
                                        aria-label={intl.formatMessage({ id: 'login.changeEmail', defaultMessage: 'Change email' })}
                                        data-tip={intl.formatMessage({ id: 'login.changeEmail', defaultMessage: 'Change email' })}
                                    >
                                        <Edit2 size={18} aria-hidden="true" />
                                    </button>
                                </div>
                                <p id="otp-helper" className={styles.lead}>
                                    {intl.formatMessage({
                                        id: "enterEmailCodeHelper",
                                        defaultMessage: "Enter all 6 digits to sign in. No email? Check your spam folder."
                                    })}
                                </p>

                                <div className={otpShake ? styles.inputShake : undefined}>
                                    <OtpCodeInput
                                        value={otp}
                                        onChange={(nextOtp) => {
                                            setOtp(nextOtp);
                                            setPeek(false);
                                            if (codeResent) setCodeResent(false);
                                            if (loginError) setLoginError("");
                                            handleVerifyOtp(nextOtp);
                                        }}
                                        onSubmit={() => handleVerifyOtp(otp)}
                                        isSending={isLoading}
                                        isVerifying={otpLoading}
                                        isVerified={otpVerified}
                                        hasError={Boolean(loginError)}
                                        verifiedLabel={intl.formatMessage({ id: "otpVerified", defaultMessage: "Verified" })}
                                        ariaLabel={intl.formatMessage({ id: 'login.codeLabel', defaultMessage: 'Confirmation code' })}
                                        ariaDescribedBy={loginError ? "otp-helper otp-error" : "otp-helper"}
                                    />
                                </div>
                                {loginError && <LoginError id="otp-error">{loginError}</LoginError>}

                                <div className={styles.otpActions}>
                                    {isLoading ? (
                                        <p role="status">{intl.formatMessage({ id: "sending", defaultMessage: "Sending…" })}</p>
                                    ) : otpLoading ? (
                                        <p role="status">{intl.formatMessage({ id: "verifying", defaultMessage: "Verifying..." })}</p>
                                    ) : !entering && (
                                        <button type="button" onClick={handleResendCode} className={styles.resendButton}>
                                            {intl.formatMessage({ id: "resendCode", defaultMessage: "Resend code" })}
                                        </button>
                                    )}
                                    {codeResent && (
                                        <p role="status">{intl.formatMessage({ id: "codeResent", defaultMessage: "A new code is on its way." })}</p>
                                    )}
                                </div>
                            </section>
                        )}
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
                                    aria-pressed={peek} aria-controls="login-meaning" onClick={() => setPeek(!peek)}>
                                    {OPEN_SESAME.text}
                                </button>
                            </p>
                            <p className={styles.meaning} id="login-meaning" aria-hidden={!peek}>{meaning.text}</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;
