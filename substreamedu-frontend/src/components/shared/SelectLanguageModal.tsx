import React from 'react';
import { useIntl } from 'react-intl';
import { Button } from '../ui/button';
import { Modal } from '../ui/modal';

/** A word was pressed, but nobody knows yet what language to translate it to. */
export function SelectLanguageModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const intl = useIntl();
    return (
        <Modal isOpen={isOpen} onClose={onClose} size="sm">
            <Modal.Header title={intl.formatMessage({ id: 'selectLanguage', defaultMessage: 'Select language' })} onClose={onClose} />
            <Modal.Body>{intl.formatMessage({ id: 'selectLanguageToTranslate', defaultMessage: 'Select a language in the header to translate' })}</Modal.Body>
            <Modal.Footer>
                <Button type="button" onClick={onClose}>{intl.formatMessage({ id: 'common.ok', defaultMessage: 'OK' })}</Button>
            </Modal.Footer>
        </Modal>
    );
}
