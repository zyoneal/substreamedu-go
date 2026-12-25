import React, { useContext, useState, useRef, useEffect, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { GoogleLogin, CredentialResponse } from "@react-oauth/google";

import { translateKnown } from '../../locales/knownMessages';
import { axiosService } from "../../services/AxiosService";
import { urls } from "../../constants/urls";
import { debugLog, debugError } from "../../utils/debug";
import X from "lucide-react/dist/esm/icons/x";
import Edit2 from "lucide-react/dist/esm/icons/edit-2";
import { ReactComponent as GoogleIcon } from "../../icons/google.svg";
import { AuthService } from "../../services/AuthService";
import { AnalyticsService } from "../../services/AnalyticsService";
import { GuestLimitService } from "../../services/GuestLimitService";
import { AuthContext } from "../../store/AuthContext";
import Login from "./Login/Login";
import { OtpCodeInput } from "./OtpCodeInput";
import { StepProgress } from "../ui/StepProgress";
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

const CustomGoogleButton: React.FC = () => {
    const [loginError, setLoginError] = useState<string>("");
    const navigate = useNavigate();
    const location = useLocation();
    const { setIsLoggedIn } = useContext(AuthContext);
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

            setIsLoggedIn(true);
            const destination = getPostLoginDestination(location.state);
            navigate(destination, { replace: true });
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

            <motion.button
                className={styles.customGoogleButton}
                onClick={handleCustomButtonClick}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                aria-label={intl.formatMessage({
                    id: "continueWithGoogle",
                    defaultMessage: "Continue with Google"
                })}
            >
                <GoogleIcon className={styles.googleIcon} />
                <span className={styles.googleButtonText}>
                    {intl.formatMessage({
                        id: "continueWithGoogle",
                        defaultMessage: "Continue with Google"
                    })}
                </span>
            </motion.button>

            {loginError && <div className={styles.error}>{loginError}</div>}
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

    const currentStep = otpVerified ? 2 : otpSent ? 1 : 0;
    const loginSteps = useMemo(
        () => [
            {
                id: "email",
                label: intl.formatMessage({
                    id: "loginStepEmail",
                    defaultMessage: "Email",
                }),
            },
            {
                id: "verify",
                label: intl.formatMessage({
                    id: "loginStepVerify",
                    defaultMessage: "Verify",
                }),
            },
            {
                id: "ready",
                label: intl.formatMessage({
                    id: "loginStepReady",
                    defaultMessage: "Ready",
                }),
            },
        ],
        [intl]
    );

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

    const handleVerifyOtp = async () => {
        if (!otp.trim()) {
            setLoginError(intl.formatMessage({
                id: "codeRequired",
                defaultMessage: "Enter verification code"
            }));
            return;
        }

        setOtpLoading(true);
        setLoginError("");
        setCodeResent(false);

        try {
            const verifyResult = await AuthService.verify(email, otp);
            if (verifyResult) {
                const userId = (typeof verifyResult === 'object' ? verifyResult.userId : undefined) || AuthService.getUserId() || '';
                const isNewUser = typeof verifyResult === 'object' ? Boolean(verifyResult.isNewUser) : false;
                AnalyticsService.identify(userId);
                if (isNewUser) {
                    AnalyticsService.trackSignup('otp');
                }

                setOtpVerified(true);
                setTimeout(() => {
                    localStorage.removeItem('emailForOtp');
                    localStorage.removeItem('waitingForOtp');
                    setIsLoggedIn(true);
                    const destination = getPostLoginDestination(location.state);
                    navigate(destination, { replace: true });
                }, 950);
            } else {
                setLoginError(intl.formatMessage({
                    id: "invalidOtp",
                    defaultMessage: "Invalid code. Please check and try again."
                }));

                setOtpShake(true);
                setTimeout(() => setOtpShake(false), 500);
            }
        } catch (error) {
            debugError("OTP verification error:", error);
            const status = (error as { response?: { status?: number } })?.response?.status;
            setOtp("");
            setLoginError(status === 401
                ? intl.formatMessage({ id: "invalidOtp", defaultMessage: "Invalid code. Please check and try again." })
                : status === 400
                    ? intl.formatMessage({ id: "otpBlocked", defaultMessage: "Too many attempts. Request a new code." })
                    : intl.formatMessage({ id: "otpVerificationFailed", defaultMessage: "Verification failed. Please try again." }));
        } finally {
            setOtpLoading(false);
        }
    };

    const handleBackToEmail = () => {
        localStorage.removeItem('emailForOtp');
        localStorage.removeItem('waitingForOtp');
        setOtpSent(false);
        setOtp("");
        setOtpVerified(false);
        setOtpShake(false);
        setCodeResent(false);
        setLoginError("");
    };

    const handleResendCode = async () => {
        await handleLogin(email, true);
    };

    const handleClose = (e?: React.MouseEvent) => {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        navigate("/", { replace: true });
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                navigate("/", { replace: true });
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [navigate]);

    return (
        <motion.div
            className={styles.overlay}
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
        >
            <div className="pixzenGrain" aria-hidden="true" />
            <motion.div
                className={styles.modal}
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            >
                <div className={styles.header}>
                    <button
                        type="button"
                        onClick={handleClose}
                        className={styles.closeButton}
                        aria-label={intl.formatMessage({ id: 'login.close', defaultMessage: 'Close login' })}
                    >
                        <X size={18} strokeWidth={1.5} />
                    </button>
                </div>
                <div className={styles.content}>
                    {!otpSent && (
                        <div className={styles.brandHeader}>
                            <span className={styles.brandEyebrow}>{intl.formatMessage({ id: 'login.eyebrow', defaultMessage: 'Authentication' })}</span>
                            <h2 id="login-title" className={styles.brandTitle}>SubStreamEdu</h2>
                            <p className={styles.brandSubtitle}>
                                {intl.formatMessage({
                                    id: "loginWelcome",
                                    defaultMessage: "Enter your email to sign in and continue learning."
                                })}
                            </p>
                        </div>
                    )}

                    {otpSent && (
                        <div className={styles.progressContainer}>
                            <StepProgress
                                steps={loginSteps}
                                currentStep={currentStep}
                                onStepClick={(stepIndex) => {
                                    if (stepIndex === 0 && !otpVerified) {
                                        handleBackToEmail();
                                    }
                                }}
                                ariaLabel={intl.formatMessage({
                                    id: "loginProgressLabel",
                                    defaultMessage: "Sign-in progress",
                                })}
                            />
                        </div>
                    )}

                    <div className={`${styles.stepContainer} ${otpSent ? styles.stepContainerOtp : styles.stepContainerEmail}`}>
                        <AnimatePresence mode="wait">
                            {!otpSent ? (
                                <motion.div
                                    key="email-step"
                                    initial={{ opacity: 0, x: -12 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: 12 }}
                                    transition={{ duration: 0.2, ease: "easeInOut" }}
                                    className="w-full flex flex-col items-center"
                                >
                                    <Login
                                        onLogin={handleLogin}
                                        loginError={loginError}
                                        isLoading={isLoading}
                                    />

                                    <div className={styles.divider}>
                                        <span className={styles.dividerText}>
                                            {intl.formatMessage({
                                                id: "orContinueWithGoogle",
                                                defaultMessage: "or"
                                            })}
                                        </span>
                                    </div>

                                    <CustomGoogleButton />
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="otp-step"
                                    initial={{ opacity: 0, x: 12 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: -12 }}
                                    transition={{ duration: 0.2, ease: "easeInOut" }}
                                    className="w-full"
                                >
                                    <div className={styles.otpSection}>
                                        <div className={styles.otpHeader}>
                                            <h2 id="login-title" className={styles.otpTitle}>
                                                {intl.formatMessage({
                                                    id: "enterEmailCode",
                                                    defaultMessage: "Enter verification code"
                                                })}
                                            </h2>
                                            <p id="otp-helper" className={styles.otpHelper}>
                                                {intl.formatMessage({
                                                    id: "enterEmailCodeHelper",
                                                    defaultMessage: "We sent a code to your email. Check your spam folder if you don't see it."
                                                })}
                                            </p>
                                            <div className={styles.emailDisplayContainer}>
                                                <span className={styles.emailDisplay}>{email}</span>
                                                <button
                                                    type="button"
                                                    onClick={handleBackToEmail}
                                                    className={styles.changeEmailButton}
                                                    aria-label={intl.formatMessage({ id: 'login.changeEmail', defaultMessage: 'Change email' })}
                                                    title={intl.formatMessage({ id: 'login.changeEmail', defaultMessage: 'Change email' })}
                                                >
                                                    <Edit2 size={12} />
                                                </button>
                                            </div>
                                        </div>

                                        <div className={styles.otpInputGroup}>
                                            <OtpCodeInput
                                                value={otp}
                                                onChange={(nextOtp) => {
                                                    setOtp(nextOtp);
                                                    if (loginError) setLoginError("");
                                                }}
                                                onSubmit={handleVerifyOtp}
                                                isVerifying={otpLoading}
                                                isVerified={otpVerified}
                                                hasError={otpShake}
                                                verifiedLabel={intl.formatMessage({
                                                    id: "otpVerified",
                                                    defaultMessage: "Verified"
                                                })}
                                                ariaLabel={intl.formatMessage({ id: 'login.codeLabel', defaultMessage: 'Confirmation code' })}
                                                ariaDescribedBy="otp-helper"
                                            />

                                            <motion.button
                                                type="button"
                                                onClick={handleVerifyOtp}
                                                className={`${styles.verifyButton} ${otpLoading ? styles.verifyButtonLoading : ''} ${otpVerified ? styles.verifyButtonSuccess : ''} ${otp.length === 6 ? styles.verifyButtonReady : ''}`}
                                                disabled={otpLoading || otpVerified || otp.length < 6}
                                                whileHover={otp.length === 6 && !otpLoading && !otpVerified ? { scale: 1.01 } : {}}
                                                whileTap={otp.length === 6 && !otpLoading && !otpVerified ? { scale: 0.99 } : {}}
                                            >
                                                {otpLoading ? (
                                                    <div className={styles.loadingSpinner}>
                                                        <div className={styles.spinner}></div>
                                                        <span>{intl.formatMessage({ id: "verifying", defaultMessage: "Verifying..." })}</span>
                                                    </div>
                                                ) : otpVerified ? (
                                                    intl.formatMessage({ id: "otpVerified", defaultMessage: "Verified" })
                                                ) : (
                                                    intl.formatMessage({ id: "verifyCode", defaultMessage: "Verify" })
                                                )}
                                            </motion.button>
                                        </div>

                                        <div className={styles.otpActions}>
                                            <button
                                                onClick={handleResendCode}
                                                className={styles.resendButton}
                                                disabled={isLoading}
                                                aria-label={intl.formatMessage({ id: "resendCode", defaultMessage: "Resend code" })}
                                            >
                                                {intl.formatMessage({ id: "resendCode", defaultMessage: "Resend code" })}
                                            </button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    {codeResent && (
                        <p className={styles.notice} role="status">
                            {intl.formatMessage({ id: "codeResent", defaultMessage: "A new code is on its way." })}
                        </p>
                    )}

                    {loginError && (
                        <div className={styles.error} role="alert" aria-live="polite">
                            {translateKnown(intl, loginError)}
                        </div>
                    )}
                </div>
            </motion.div>
        </motion.div >
    );
};

export default LoginPage;