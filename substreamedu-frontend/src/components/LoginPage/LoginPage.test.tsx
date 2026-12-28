import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../store/AuthContext';
import { AuthService } from '../../services/AuthService';
import { axiosService } from '../../services/AxiosService';
import { getLocaleMessages, HomeLocale } from '../../locales/homeTranslations';

jest.mock('lucide-react/dist/esm/icons/x', () => () => <span data-testid="icon-x" />);
jest.mock('lucide-react/dist/esm/icons/edit-2', () => () => <span data-testid="icon-edit" />);
jest.mock('lucide-react/dist/esm/icons/alert-circle', () => () => <span data-testid="icon-alert" />);
jest.mock('@react-oauth/google', () => ({
  GoogleLogin: ({ onSuccess }: { onSuccess: (response: { credential: string }) => void }) => (
    <div role="button" data-testid="google-login-sdk" onClick={() => onSuccess({ credential: 'test-credential' })} />
  ),
}));

import LoginPage from './LoginPage';

describe('LoginPage', () => {
  beforeEach(() => {
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue(null);
    localStorage.clear();
    document.body.className = '';
    jest.restoreAllMocks();
  });

  const renderLoginPage = (locale: HomeLocale = 'en') => {
    const setIsLoggedIn = jest.fn();
    const view = render(
      <IntlProvider locale={locale} messages={locale === 'en' ? {} : getLocaleMessages(locale)}>
        <AuthContext.Provider value={{ isLoggedIn: false, setIsLoggedIn, authorities: [], setAuthorities: jest.fn() }}>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthContext.Provider>
      </IntlProvider>,
    );
    return { ...view, setIsLoggedIn };
  };

  it('shows the email form, Google and the phrase, and takes the page theme with it', async () => {
    const { container, unmount } = renderLoginPage();

    expect(document.body.classList.contains('pixzen')).toBe(true);
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in without a password' })).toBeInTheDocument();
    expect(await screen.findByText(/LET/)).toBeInTheDocument(); // Plain text instead of WebGL.
    expect(container.querySelector('canvas')).toHaveAttribute('data-ready', 'false');
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /get code/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();

    unmount();
    expect(document.body.classList.contains('pixzen')).toBe(false);
  });

  const openCodeStep = async () => {
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'learner@substreamedu.com' } });
    fireEvent.click(screen.getByRole('button', { name: /get code/i }));
    return screen.findByLabelText(/confirmation code/i);
  };

  it('judges an address only when it is finished', () => {
    jest.spyOn(AuthService, 'login').mockResolvedValue('ok');
    renderLoginPage();
    const email = screen.getByLabelText(/email address/i);
    fireEvent.change(email, { target: { value: 'invalid-email' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /get code/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/email must contain @/i);
    expect(email).toHaveFocus();
    expect(AuthService.login).not.toHaveBeenCalled();

    fireEvent.change(email, { target: { value: 'learner@substreamedu.com' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('connects a delivery failure to the address and clears it on edit', async () => {
    jest.spyOn(AuthService, 'login').mockRejectedValue(new Error('Mail unavailable'));
    renderLoginPage();
    const email = screen.getByLabelText(/email address/i);
    fireEvent.change(email, { target: { value: 'learner@substreamedu.com' } });
    fireEvent.click(screen.getByRole('button', { name: /get code/i }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/failed to send code/i);
    expect(email).toHaveAttribute('aria-describedby', alert.id);
    fireEvent.change(email, { target: { value: 'reader@substreamedu.com' } });
    expect(email).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each(['ru', 'uk', 'es', 'pl', 'de', 'pt', 'tr'] as HomeLocale[])('localizes delivery and retry errors in %s', async locale => {
    const messages = getLocaleMessages(locale);
    jest.spyOn(AuthService, 'login')
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce('ok')
      .mockRejectedValueOnce(new Error('Please wait before requesting a new code'));
    renderLoginPage(locale);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'learner@substreamedu.com' } });
    const send = screen.getByRole('button', { name: messages.signInButton });
    fireEvent.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent(messages['known.login.sendFailed']);
    fireEvent.click(send);
    fireEvent.click(await screen.findByRole('button', { name: messages.resendCode }));
    expect(await screen.findByRole('alert')).toHaveTextContent(messages['known.login.wait']);
  });

  it('offers email when Google has not loaded', () => {
    renderLoginPage();
    screen.getByTestId('google-login-sdk').removeAttribute('role');
    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/email/i);
    expect(screen.getByLabelText(/email address/i)).toBeEnabled();
  });

  it('prevents overlapping requests while Google is signing in and recovers on failure', async () => {
    const post = jest.spyOn(axiosService, 'post').mockRejectedValueOnce(new Error('Unavailable'));
    renderLoginPage();
    const google = screen.getByRole('button', { name: /continue with google/i });
    fireEvent.click(google);
    expect(google).toBeDisabled();
    expect(screen.getByLabelText(/email address/i)).toBeDisabled();
    fireEvent.click(google);
    expect(post).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('alert')).toHaveTextContent(/google login failed/i);
    expect(screen.getByLabelText(/email address/i)).toBeEnabled();
    expect(google).toBeEnabled();
  });

  it('restores an unfinished sign-in directly at the code without sending another email', () => {
    localStorage.setItem('emailForOtp', 'learner@substreamedu.com');
    localStorage.setItem('waitingForOtp', 'true');
    const login = jest.spyOn(AuthService, 'login');
    renderLoginPage();
    expect(screen.getByLabelText(/confirmation code/i)).toHaveFocus();
    expect(screen.getByText('learner@substreamedu.com')).toBeVisible();
    expect(screen.queryByLabelText(/email address/i)).not.toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('verifies a pasted code with a separator once, then describes the error at the input', async () => {
    jest.spyOn(AuthService, 'login').mockResolvedValue('ok');
    jest.spyOn(AuthService, 'verify').mockResolvedValue(false);
    renderLoginPage();
    const code = await openCodeStep();
    fireEvent.paste(code, { clipboardData: { getData: () => '482 916' } });
    expect(AuthService.verify).toHaveBeenCalledTimes(1);
    expect(AuthService.verify).toHaveBeenCalledWith('learner@substreamedu.com', '482916');
    const alert = await screen.findByRole('alert');
    expect(code).toHaveAttribute('aria-invalid', 'true');
    expect(code).toHaveAttribute('aria-describedby', `otp-helper ${alert.id}`);
    expect(code).toHaveFocus();
  });

  it('locks the address and code during resend and restores focus after it', async () => {
    let finish!: (value: string) => void;
    const pending = new Promise<string>(resolve => { finish = resolve; });
    jest.spyOn(AuthService, 'login').mockResolvedValueOnce('ok').mockReturnValueOnce(pending);
    renderLoginPage();
    const code = await openCodeStep();
    fireEvent.change(code, { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /resend code/i }));
    expect(code).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Change email' })).toBeDisabled();
    expect(screen.getByText(/sending/i)).toHaveAttribute('role', 'status');
    await act(async () => { finish('ok'); });
    expect(code).toHaveValue('');
    expect(code).toHaveFocus();
  });

  it('checks the code by itself once and signs in after the doors open', async () => {
    jest.spyOn(AuthService, 'login').mockResolvedValue('ok');
    jest.spyOn(AuthService, 'verify').mockResolvedValue(true);
    jest.spyOn(AuthService, 'getUserId').mockReturnValue('user-1');
    const { setIsLoggedIn } = renderLoginPage();
    const code = await openCodeStep();
    expect(AuthService.login).toHaveBeenCalledWith('learner@substreamedu.com');

    fireEvent.change(code, { target: { value: '48a29' } });
    expect(code).toHaveValue('4829');
    expect(AuthService.verify).not.toHaveBeenCalled();
    fireEvent.change(code, { target: { value: '482916' } });
    fireEvent.keyDown(code, { key: 'Enter' });

    expect(await screen.findByText('Verified')).toBeVisible();
    expect(code.closest('[data-entering]')).toHaveAttribute('data-opening', 'false');
    await waitFor(() => expect(setIsLoggedIn).toHaveBeenCalledWith(true));
    expect(AuthService.verify).toHaveBeenCalledTimes(1);
    expect(AuthService.verify).toHaveBeenCalledWith('learner@substreamedu.com', '482916');
    expect(localStorage.getItem('waitingForOtp')).toBeNull();
  });

  it.each([
    [401, /invalid code/i],
    [400, /too many attempts/i],
    [500, /verification failed/i],
  ])('explains a code rejected with %s and confirms a resend', async (status, message) => {
    jest.spyOn(AuthService, 'login').mockResolvedValue('ok');
    jest.spyOn(AuthService, 'verify').mockRejectedValue({ response: { status } });
    renderLoginPage();
    const code = await openCodeStep();
    fireEvent.change(code, { target: { value: '482916' } });
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(code).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: /resend code/i }));
    expect(await screen.findByText(/new code is on its way/i)).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('goes back to the same address to fix it', async () => {
    jest.spyOn(AuthService, 'login').mockResolvedValue('ok');
    renderLoginPage();
    await openCodeStep();
    fireEvent.click(screen.getByRole('button', { name: 'Change email' }));
    expect(await screen.findByLabelText(/email address/i)).toHaveValue('learner@substreamedu.com');
    expect(localStorage.getItem('waitingForOtp')).toBeNull();
  });

  it('turns the phrase over on request', () => {
    renderLoginPage();
    const phrase = screen.getByRole('button', { name: /open sesame/i });
    expect(screen.getByText('let me in')).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(phrase);
    expect(phrase).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('let me in')).toHaveAttribute('aria-hidden', 'false');
  });
});
