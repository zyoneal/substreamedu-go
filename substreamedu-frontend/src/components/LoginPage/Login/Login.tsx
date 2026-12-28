import React, { useEffect, useRef, useState } from "react";
import { useIntl } from "react-intl";
import AlertCircle from "lucide-react/dist/esm/icons/alert-circle";
import { ArrowRight, Mail } from "lucide-react";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import styles from "../css/Login.module.css";

interface ILoginProps {
	onLogin: (email: string) => void;
	onType?: () => void;
	initialEmail?: string;
	loginError: string;
	isLoading?: boolean;
	disabled?: boolean;
}

const Login: React.FC<ILoginProps> = ({ onLogin, onType, initialEmail = "", loginError, isLoading = false, disabled = false }) => {
	const [email, setEmail] = useState(initialEmail);
	const input = useRef<HTMLInputElement>(null);
	const [emailError, setEmailError] = useState("");

	const intl = useIntl();

	useEffect(() => { // On a touch screen this would open the keyboard over the page.
		if (typeof window.matchMedia === "function" && window.matchMedia("(hover: hover) and (pointer: fine)")?.matches) {
			input.current?.focus({ preventScroll: true });
		}
	}, []);

	const validateEmail = (email: string): { isValid: boolean; error?: string } => {
		if (!email.trim()) {
			return { isValid: false, error: intl.formatMessage({ id: "emailRequired", defaultMessage: "Enter your email address" }) };
		}

		const basicRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
		if (!basicRegex.test(email)) {

			if (!email.includes('@')) {
				return { isValid: false, error: intl.formatMessage({ id: "emailMissingAt", defaultMessage: "Email must contain @" }) };
			}
			if (email.split('@')[0].length === 0) {
				return { isValid: false, error: intl.formatMessage({ id: "emailMissingUsername", defaultMessage: "Enter username before @" }) };
			}
			if (!email.includes('.') || email.split('@')[1].split('.')[0].length === 0) {
				return { isValid: false, error: intl.formatMessage({ id: "emailInvalidDomain", defaultMessage: "Enter valid domain after @" }) };
			}
			if (email.split('.').pop()?.length === 0 || (email.split('.').pop()?.length ?? 0) < 2) {
				return { isValid: false, error: intl.formatMessage({ id: "emailInvalidTld", defaultMessage: "Enter valid domain extension" }) };
			}
			return { isValid: false, error: intl.formatMessage({ id: "emailInvalidFormat", defaultMessage: "Invalid email format" }) };
		}

		const strictRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
		if (!strictRegex.test(email)) {
			return { isValid: false, error: intl.formatMessage({ id: "emailInvalidFormat", defaultMessage: "Invalid email format" }) };
		}

		const localPart = email.split('@')[0];
		const domainPart = email.split('@')[1];

		if (localPart.length > 64) {
			return { isValid: false, error: intl.formatMessage({ id: "emailUsernameTooLong", defaultMessage: "Username is too long" }) };
		}

		if (domainPart.length > 255) {
			return { isValid: false, error: intl.formatMessage({ id: "emailDomainTooLong", defaultMessage: "Domain is too long" }) };
		}

		if (email.includes('..')) {
			return { isValid: false, error: intl.formatMessage({ id: "emailInvalidFormat", defaultMessage: "Invalid email format" }) };
		}

		return { isValid: true };
	};

	const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const value = e.target.value;
		setEmail(value);
		onType?.();
		// An address is judged only once it is finished; after that the message follows every fix.
		if (emailError) setEmailError(value.trim() ? validateEmail(value).error || "" : "");
	};

	const handleBlur = () => {
		if (email.trim()) setEmailError(validateEmail(email).error || "");
	};

	const handleSubmit = (event: React.FormEvent) => {
		event.preventDefault();
		if (isLoading || disabled) return;

		const validation = validateEmail(email);
		if (!validation.isValid) {
			setEmailError(validation.error || intl.formatMessage({
				id: "emailInvalid",
				defaultMessage: "Enter a valid email address"
			}));
			input.current?.focus();
			return;
		}

		onLogin(email);
	};

	const error = emailError || loginError;

	return (
		<form onSubmit={handleSubmit} className={styles.form} noValidate>
			<div>
				<label htmlFor="email" className="sr-only">
					{intl.formatMessage({ id: "emailLabel", defaultMessage: "Email address" })}
				</label>
				<div className={styles.field}>
					<Mail size={23} strokeWidth={1.75} aria-hidden="true" />
					<Input
						ref={input}
						id="email"
						name="email"
						type="email"
						placeholder={intl.formatMessage({ id: "emailPlaceholder", defaultMessage: "Your email address" })}
						value={email}
						onChange={handleEmailChange}
						onBlur={handleBlur}
						required
						className={styles.input}
						disabled={isLoading || disabled}
						autoComplete="email"
						autoCapitalize="none"
						spellCheck={false}
						aria-describedby={error ? "email-error" : undefined}
						aria-invalid={Boolean(error)}
					/>
				</div>
				{error && (
					<p id="email-error" className={styles.fieldError} role="alert">
						<AlertCircle size={18} aria-hidden="true" />
						{error}
					</p>
				)}
			</div>
			<Button type="submit" className={styles.button} aria-busy={isLoading}
				disabled={disabled || isLoading || !email.trim()}>
				{isLoading
					? intl.formatMessage({ id: "sending", defaultMessage: "Sending…" })
					: intl.formatMessage({ id: "signInButton", defaultMessage: "Get code" })}
				{!isLoading && <ArrowRight size={22} aria-hidden="true" />}
			</Button>
		</form>
	);
};

export default Login;
