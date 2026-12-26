import React from 'react';
import { useIntl } from 'react-intl';
import { X } from 'lucide-react';
import { usePromo } from '../hooks/usePromo';
import { LoadingToSuccessButton, LoadingButtonState } from '../../ui/LoadingToSuccessButton';
import room from '../../shared/RoomPage.module.css';
import styles from '../pile/Pile.module.css';

export const PromoSection: React.FC = () => {
    const intl = useIntl();
    const { promoCode, setPromoCode, status, message, applyPromo, resetStatus } = usePromo();

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            applyPromo();
        }
    };

    const placeholderText = intl.formatMessage({
        id: 'paymentPage.promo.placeholder',
        defaultMessage: 'Enter promo code',
    });

    return (
        <div className={styles.side}>
            <div className={styles.promo}>
                <div className={room.field}>
                    <input
                        placeholder={placeholderText}
                        aria-label={placeholderText}
                        aria-invalid={status === 'error' || undefined}
                        value={promoCode}
                        onChange={(e) => {
                            setPromoCode(e.target.value);
                            resetStatus();
                        }}
                        onKeyDown={handleKeyDown}
                        disabled={status === 'loading'}
                        autoComplete="off"
                        spellCheck="false"
                    />
                    {promoCode && (
                        <button
                            type="button"
                            className={room.clear}
                            onClick={() => {
                                setPromoCode('');
                                resetStatus();
                            }}
                            aria-label={intl.formatMessage({ id: 'paymentPage.promo.clear', defaultMessage: 'Clear promo code' })}
                        >
                            <X size={22} aria-hidden="true" />
                        </button>
                    )}
                </div>
                <LoadingToSuccessButton
                    state={(status === 'loading' ? 'loading' : status === 'success' ? 'success' : 'idle') as LoadingButtonState}
                    className={styles.promoButton}
                    onClick={applyPromo}
                    idleLabel={intl.formatMessage({ id: 'paymentPage.promo.apply', defaultMessage: 'Apply' })}
                    loadingLabel="..."
                    successLabel={intl.formatMessage({ id: 'paymentPage.promo.applied', defaultMessage: 'Applied' })}
                />
            </div>
            {message && <p className={room.alert} role={status === 'success' ? 'status' : 'alert'}>{message}</p>}
        </div>
    );
};
