import React, { useState, useEffect } from 'react';
import { useIntl } from 'react-intl';
import { Edit } from 'lucide-react';
import { Modal } from '../../ui/modal';
import { Input } from '../../ui/input';
import { DictionaryItem } from '../utils/dictionaryUtils';
import styles from '../DictionaryPage.module.css';

export interface DictionaryEditModalProps {
    word: DictionaryItem | null;
    isOpen: boolean;
    onClose: () => void;
    onSave: (updatedWord: DictionaryItem) => void;
}

export const DictionaryEditModal: React.FC<DictionaryEditModalProps> = ({
    word,
    isOpen,
    onClose,
    onSave,
}) => {
    const intl = useIntl();
    const [draftWord, setDraftWord] = useState<DictionaryItem | null>(word);

    useEffect(() => {
        setDraftWord(word);
    }, [word]);

    if (!draftWord || !isOpen) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="md">
            <Modal.Header
                title={intl.formatMessage({ id: 'dictionary.editTitle', defaultMessage: 'Edit: {word}' }, { word: draftWord.highlightedText })}
                icon={<Edit size={18} />}
                onClose={onClose}
            />
            <Modal.Body>
                <div className={styles.modalFieldGroup}>
                    <label htmlFor="edit-word-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.fieldTranslation', defaultMessage: 'Translation' })}
                    </label>
                    <Input
                        id="edit-word-input"
                        value={draftWord.translatedText || ''}
                        onChange={(e) => setDraftWord({ ...draftWord, translatedText: e.target.value })}
                        className={styles.modalInput}
                        placeholder={intl.formatMessage({ id: 'dictionary.fieldTranslationHint', defaultMessage: 'Enter translation...' })}
                    />
                </div>

                <div className={styles.modalFieldGroup}>
                    <label htmlFor="edit-translation-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.fieldDefinition', defaultMessage: 'Definition' })}
                    </label>
                    <Input
                        id="edit-translation-input"
                        value={draftWord.definition || ''}
                        onChange={(e) => setDraftWord({ ...draftWord, definition: e.target.value })}
                        className={styles.modalInput}
                        placeholder={intl.formatMessage({ id: 'dictionary.fieldDefinitionHint', defaultMessage: 'Enter English definition...' })}
                    />
                </div>

                <div className={styles.modalFieldGroup}>
                    <label htmlFor="edit-context-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.fieldContext', defaultMessage: 'Context Sentence' })}
                    </label>
                    <Input
                        id="edit-context-input"
                        value={draftWord.context || ''}
                        onChange={(e) => setDraftWord({ ...draftWord, context: e.target.value })}
                        className={styles.modalInput}
                        placeholder={intl.formatMessage({ id: 'dictionary.fieldContextHint', defaultMessage: 'Enter context sentence...' })}
                    />
                </div>

                <div className={styles.modalFieldGroup}>
                    <label htmlFor="edit-note-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.fieldNote', defaultMessage: 'Personal Note / Mnemonic' })}
                    </label>
                    <Input
                        id="edit-note-input"
                        value={draftWord.note || ''}
                        onChange={(e) => setDraftWord({ ...draftWord, note: e.target.value })}
                        className={styles.modalInput}
                        placeholder={intl.formatMessage({ id: 'dictionary.fieldNoteHint', defaultMessage: 'Add a mnemonic, nuance, or personal note...' })}
                    />
                </div>
            </Modal.Body>
            <Modal.Footer>
                <button
                    type="button"
                    onClick={onClose}
                    className={styles.modalCancelBtn}
                >
                    {intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}
                </button>
                <button
                    type="button"
                    onClick={() => onSave(draftWord)}
                    className={styles.modalSaveBtn}
                >
                    {intl.formatMessage({ id: 'dictionary.saveChanges', defaultMessage: 'Save Changes' })}
                </button>
            </Modal.Footer>
        </Modal>
    );
};
