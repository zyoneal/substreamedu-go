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

describe('LoginPage (Pixzen Editorial)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.className = '';
    jest.restoreAllMocks();
  });

  const renderLoginPage = () =>
    render(
      <IntlProvider locale="en" messages={{}}>
        <AuthContext.Provider
          value={{
            isLoggedIn: false,
            setIsLoggedIn: jest.fn(),
            authorities: [],
            setAuthorities: jest.fn(),
          }}
        >
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthContext.Provider>
      </IntlProvider>,
    );

  it('activates the Pixzen theme on body and renders grain overlay, email form, and Google CTA', () => {
    const { container, unmount } = renderLoginPage();

    expect(document.body.classList.contains('pixzen')).toBe(true);
    expect(container.querySelector('.pixzenGrain')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /sign-in progress/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /get code/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();

    unmount();
    expect(document.body.classList.contains('pixzen')).toBe(false);
  });

  it('validates email format and transitions to OTP verification on submit', async () => {
    jest.spyOn(AuthService, 'login').mockResolvedValue('ok');
    jest.spyOn(AuthService, 'verify').mockResolvedValue(true);
    jest.spyOn(AuthService, 'getUserId').mockReturnValue('user-1');
    renderLoginPage();

    const emailInput = screen.getByLabelText(/email address/i);
    fireEvent.change(emailInput, { target: { value: 'invalid-email' } });
    expect(screen.getByText(/email must contain @/i)).toBeInTheDocument();

    fireEvent.change(emailInput, { target: { value: 'learner@substreamedu.com' } });
    const submitBtn = screen.getByRole('button', { name: /get code/i });
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(AuthService.login).toHaveBeenCalledWith('learner@substreamedu.com');
      expect(screen.getByLabelText(/confirmation code/i)).toBeInTheDocument();
    });

    const stepItems = screen.getAllByRole('listitem');
    expect(stepItems[0]).toHaveAttribute('data-step-state', 'done');
    expect(stepItems[1]).toHaveAttribute('data-step-state', 'current');
    expect(stepItems[2]).toHaveAttribute('data-step-state', 'upcoming');

    const otpInput = screen.getByLabelText(/confirmation code/i);
    fireEvent.change(otpInput, { target: { value: '48a2916' } });
    expect(otpInput).toHaveValue('482916');

    const verifyBtn = screen.getByRole('button', { name: /verify/i });
    expect(verifyBtn).not.toBeDisabled();

    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(AuthService.verify).toHaveBeenCalledWith('learner@substreamedu.com', '482916');
      expect(stepItems[1]).toHaveAttribute('data-step-state', 'done');
      expect(stepItems[2]).toHaveAttribute('data-step-state', 'done');
    });
  });

  it.each([
    [401, /invalid code/i],
    [400, /too many attempts/i],
    [500, /verification failed/i],
  ])('explains a code rejected with %s and confirms a resend', async (status, message) => {
    jest.spyOn(AuthService, 'login').mockResolvedValue('ok');
    jest.spyOn(AuthService, 'verify').mockRejectedValue({ response: { status } });
    renderLoginPage();
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'learner@substreamedu.com' } });
    fireEvent.click(screen.getByRole('button', { name: /get code/i }));

    const code = await screen.findByLabelText(/confirmation code/i);
    fireEvent.change(code, { target: { value: '482916' } });
    fireEvent.click(screen.getByRole('button', { name: /verify/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(code).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: /resend code/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/new code is on its way/i);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('allows stepping back to email by clicking the completed first step', async () => {
    jest.spyOn(AuthService, 'login').mockResolvedValue('ok');
    renderLoginPage();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'learner@substreamedu.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /get code/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/confirmation code/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Email' }));

    await waitFor(() => {
      expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: /sign-in progress/i })).not.toBeInTheDocument();
    });
  });
});
