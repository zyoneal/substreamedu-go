import React from 'react';
import { FormattedMessage } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../ui/button';
import { Modal } from '../../ui/modal';
import parts from '../../ui/windowParts.module.css';
import styles from './WelcomeModal.module.css';

interface WelcomeModalProps {
    isOpen: boolean;
    onClose: () => void;
}

/** The number stands apart from its text. */
const withoutNumber = (text: React.ReactNode) => String(text).replace(/^\d+\.\s*/, '');

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ isOpen, onClose }) => {
    const navigate = useNavigate();

    const handleStart = () => {
        onClose();
        navigate('/youtube-demo?onboarding=true');
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="md" tone="film">
            <Modal.Header title={<FormattedMessage id="onboarding.welcome.title" defaultMessage="Welcome to SubStreamEdu" />} onClose={onClose} />
            <Modal.Body className={parts.stack}>
                <p className={parts.lead}>
                    <FormattedMessage id="onboarding.welcome.desc" defaultMessage="Learn how to use the app in 3 simple steps:" />
                </p>
                <ol className={styles.steps}>
                    <li><FormattedMessage id="onboarding.welcome.step1" defaultMessage="1. Watch the demo video">{text => <span>{withoutNumber(text)}</span>}</FormattedMessage></li>
                    <li><FormattedMessage id="onboarding.welcome.step2" defaultMessage="2. Highlight an unknown word">{text => <span>{withoutNumber(text)}</span>}</FormattedMessage></li>
                    <li><FormattedMessage id="onboarding.welcome.step3" defaultMessage="3. Save it to your dictionary">{text => <span>{withoutNumber(text)}</span>}</FormattedMessage></li>
                </ol>
            </Modal.Body>
            <Modal.Footer>
                <Button type="button" onClick={handleStart}>
                    <FormattedMessage id="onboarding.welcome.startInteractive" defaultMessage="Start Interactive Demo" />
                    <ArrowRight aria-hidden="true" />
                </Button>
            </Modal.Footer>
        </Modal>
    );
};
