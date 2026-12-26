import React from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Button } from '../ui/button';
import { Modal } from '../ui/modal';
import styles from './MobileHint.module.css';
import { MobileHintProps, DEFAULT_MOBILE_HINT_KEYS } from './MobileHint.types';

const MobileHint: React.FC<MobileHintProps> = ({
    isVisible,
    onClose,
    steps,
    titleKey = DEFAULT_MOBILE_HINT_KEYS.TITLE,
    closeButtonKey = DEFAULT_MOBILE_HINT_KEYS.CLOSE_BUTTON
}) => {
    const intl = useIntl();
    return (
        <Modal isOpen={isVisible} onClose={onClose} size="sm">
            <Modal.Header title={intl.formatMessage({ id: titleKey })} />
            <Modal.Body>
                <ol className={styles.steps}>
                    {steps.map(step => (
                        <li key={step.key}>
                            <span><FormattedMessage id={step.key} values={{ highlight: chunks => <mark>{chunks}</mark> }} /></span>
                        </li>
                    ))}
                </ol>
            </Modal.Body>
            <Modal.Footer>
                <Button type="button" onClick={onClose} autoFocus>{intl.formatMessage({ id: closeButtonKey })}</Button>
            </Modal.Footer>
        </Modal>
    );
};

export default MobileHint;
