import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../store/AuthContext';
import { AuthService } from '../../services/AuthService';

jest.mock('lucide-react/dist/esm/icons/x', () => () => <span data-testid="icon-x" />);
jest.mock('lucide-react/dist/esm/icons/edit-2', () => () => <span data-testid="icon-edit" />);
jest.mock('lucide-react/dist/esm/icons/alert-circle', () => () => <span data-testid="icon-alert" />);
jest.mock('@react-oauth/google', () => ({
  GoogleLogin: () => <div role="button" data-testid="google-login-sdk" />,
}));

import LoginPage from './LoginPage';

describe('LoginPage', () => {
  beforeEach(() => {
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue(null);
    localStorage.clear();
    document.body.className = '';
    jest.restoreAllMocks();
  });

  const renderLoginPage = () => {
    const setIsLoggedIn = jest.fn();
    const view = render(
      <IntlProvider locale="en" messages={{}}>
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
    expect(await screen.findByRole('status')).toHaveTextContent(/new code is on its way/i);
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
    fireEvent.click(phrase);
    expect(phrase).toHaveAttribute('aria-pressed', 'true');
  });
});
