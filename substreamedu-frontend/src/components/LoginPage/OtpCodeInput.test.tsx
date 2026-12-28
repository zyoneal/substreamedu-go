import React from 'react';
import { render, screen } from '@testing-library/react';
import { OtpCodeInput } from './OtpCodeInput';

describe('OtpCodeInput', () => {
    const props = { value: '', onChange: jest.fn(), isVerified: false, hasError: false };

    it('announces success only after verification', () => {
        const { rerender } = render(<OtpCodeInput {...props} isVerifying />);
        const status = screen.getByRole('status');
        expect(status).toBeEmptyDOMElement();
        expect(screen.queryByText('Verified')).not.toBeInTheDocument();
        rerender(<OtpCodeInput {...props} isVerifying={false} isVerified />);
        expect(status).toHaveTextContent('Verified');
    });

    it('is ready to type at once and again after a rejected code', () => {
        const { rerender } = render(<OtpCodeInput {...props} isVerifying={false} />);
        const input = screen.getByLabelText('Confirmation code');
        expect(input).toHaveFocus();

        rerender(<OtpCodeInput {...props} isVerifying />);
        input.blur();
        rerender(<OtpCodeInput {...props} isVerifying={false} />);
        expect(input).toHaveFocus();
    });
});
