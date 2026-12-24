import { useState } from 'react';
import { useIntl } from 'react-intl';
import { axiosService } from '../../../services/AxiosService';
import { urls } from '../../../constants/urls';
import { translateKnown } from '../../../locales/knownMessages';

interface PromoError {
    response?: {
        data?: {
            message?: string;
        };
    };
}

export const usePromo = () => {
    const intl = useIntl();
    const [promoCode, setPromoCode] = useState('');
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('');

    const applyPromo = async () => {
        if (!promoCode.trim()) {
            setStatus('error');
            setMessage(intl.formatMessage({ id: 'paymentPage.promo.empty', defaultMessage: 'Please enter a code' }));
            return;
        }

        setStatus('loading');
        setMessage('');

        try {
            const response = await axiosService.post(urls.auth.promo, { code: promoCode });
            setStatus('success');
            const dataObj = response.data?.data || response.data;
            setMessage(translateKnown(intl, dataObj?.message || 'Premium activated.'));
            setPromoCode('');

            const token = dataObj?.token;
            if (token) {
                localStorage.setItem('jwt', token);
            }

            setTimeout(() => window.location.reload(), 1500);
        } catch (error: unknown) {
            setStatus('error');
            const promoErr = error as PromoError;
            const errorMsg =
                promoErr.response?.data?.message ||
                intl.formatMessage({ id: 'paymentPage.promo.invalid', defaultMessage: 'Invalid code' });
            setMessage(translateKnown(intl, errorMsg));
        }
    };

    const resetStatus = () => {
        if (status !== 'idle' && status !== 'loading') {
            setStatus('idle');
            setMessage('');
        }
    };

    return {
        promoCode,
        setPromoCode,
        status,
        message,
        applyPromo,
        resetStatus,
    };
};
