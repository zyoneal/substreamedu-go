import React, { useRef } from 'react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { Button } from './ui/button';
import { Modal } from './ui/modal';
import parts from './ui/windowParts.module.css';
import { getGuestTranslationLimit } from '../constants/limits';
import styles from './PremiumLimitModal.module.css';

interface PremiumLimitModalProps {
    type: 'translation' | 'save' | 'guest_limit' | 'guest_save' | null;
    onClose: () => void;
}

const PremiumLimitModal: React.FC<PremiumLimitModalProps> = ({ type, onClose }) => {
    const navigate = useNavigate();
    const intl = useIntl();

    // The window keeps its text while it folds up.
    const last = useRef(type);
    if (type) last.current = type;
    const shown = last.current;
    if (!shown) return null;

    const guestLimit = getGuestTranslationLimit();
    const currentReturnUrl = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/';

    const messages: Record<string, { title: string; description: string; buttonText: string; action: () => void }> = {
        translation: {
            title: intl.formatMessage({ id: 'limit.translation.title', defaultMessage: 'You\'re learning fast!' }),
            description: intl.formatMessage({ id: 'limit.translation.description', defaultMessage: 'You\'ve translated 100 phrases. Upgrade to Premium to translate unlimited phrases and master this movie.' }),
            buttonText: intl.formatMessage({ id: 'limit.upgrade', defaultMessage: 'Upgrade to Premium' }),
            action: () => {
                onClose();
                navigate('/subscribe');
            },
        },
        save: {
            title: intl.formatMessage({ id: 'limit.save.title', defaultMessage: 'Your vocabulary is growing!' }),
            description: intl.formatMessage({ id: 'limit.save.description', defaultMessage: 'You\'ve saved 50 words. If you stop now, you might forget them. Premium includes unlimited saves and spaced-repetition to lock them into your long-term memory.' }),
            buttonText: intl.formatMessage({ id: 'limit.upgrade', defaultMessage: 'Upgrade to Premium' }),
            action: () => {
                onClose();
                navigate('/subscribe');
            },
        },
        guest_limit: {
            title: intl.formatMessage({ id: 'limit.guest.title', defaultMessage: 'Guest limit reached ({limit}/{limit})' }, { limit: guestLimit }),
            description: intl.formatMessage({ id: 'limit.guest.description', defaultMessage: 'You’ve used all {limit} free guest highlights! Create a free account in 10 seconds to get full access to 100 translations, save words, and repeat them with our Telegram bot.' }, { limit: guestLimit }),
            buttonText: intl.formatMessage({ id: 'limit.guest.button', defaultMessage: 'Sign up for free' }),
            action: () => {
                onClose();
                navigate('/login', { state: { returnUrl: currentReturnUrl } });
            },
        },
        guest_save: {
            title: intl.formatMessage({ id: 'limit.guestSave.title', defaultMessage: 'Sign in to save words' }),
            description: intl.formatMessage({ id: 'limit.guestSave.description', defaultMessage: 'Save any phrase or idiom with context, audio, and spaced-repetition scheduling. Free account includes 50 word saves!' }),
            buttonText: intl.formatMessage({ id: 'limit.guestSave.button', defaultMessage: 'Sign up / Login' }),
            action: () => {
                onClose();
                navigate('/login', { state: { returnUrl: currentReturnUrl } });
            },
        },
    };

    const msg = messages[shown] || messages.save;

    return (
        <Modal isOpen={!!type} onClose={onClose} size="md" tone="open">
            <Modal.Header title={msg.title} onClose={onClose} />
            <Modal.Body>
                <p className={parts.lead}>{msg.description}</p>
                {(shown === 'translation' || shown === 'save') && (
                    <div className={styles.quote}>
                        <p>{intl.formatMessage({ id: 'limit.quote', defaultMessage: '"Upgrading was the best decision. I learned more in 2 months than in 2 years of classes."' })}</p>
                        <span>Maria K.</span>
                    </div>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button type="button" variant="secondary" onClick={onClose}>
                    {intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}
                </Button>
                <Button type="button" onClick={msg.action}>{msg.buttonText}</Button>
            </Modal.Footer>
        </Modal>
    );
};

export default PremiumLimitModal;
