import React, { useState, useEffect } from 'react';
import { useIntl } from 'react-intl';
import { Modal } from '../../ui/modal';
import { Button } from '../../ui/button';
import { Input, Textarea } from '../../ui/input';
import { DictionaryItem } from '../utils/dictionaryUtils';
import styles from '../DictionaryPage.module.css';

export interface DictionaryEditModalProps {
    word: DictionaryItem | null;
    isOpen: boolean;
    onClose: () => void;
    onSave: (updatedWord: DictionaryItem) => void | Promise<void>;
}

export const DictionaryEditModal: React.FC<DictionaryEditModalProps> = ({
    word,
    isOpen,
    onClose,
    onSave,
}) => {
    const intl = useIntl();
    const [draftWord, setDraftWord] = useState<DictionaryItem | null>(word);

    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        setFailed(false);
        if (word) setDraftWord(word);
    }, [word]);

    if (!draftWord) return null;

    // A word that came without a translation can still get a note.
    const erased = Boolean(word?.translatedText?.trim()) && !draftWord.translatedText?.trim();

    const close = () => { if (!saving) onClose(); };
    const save = async () => {
        if (erased || saving) return;
        setSaving(true);
        setFailed(false);
        try {
            await onSave(draftWord);
        } catch {
            setFailed(true);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={close} size="md" tone="city">
            <Modal.Header
                title={intl.formatMessage({ id: 'dictionary.editTitle', defaultMessage: 'Edit: {word}' }, { word: draftWord.highlightedText })}
                onClose={close}
            />
            <Modal.Body>
                <div className={styles.modalFieldGroup}>
                    <label htmlFor="edit-word-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.fieldTranslation', defaultMessage: 'Translation' })}
                    </label>
                    <Input
                        disabled={saving}
                        id="edit-word-input"
                        value={draftWord.translatedText || ''}
                        onChange={(e) => setDraftWord({ ...draftWord, translatedText: e.target.value })}
                        placeholder={intl.formatMessage({ id: 'dictionary.fieldTranslationHint', defaultMessage: 'Enter translation...' })}
                        invalid={erased}
                        aria-describedby={erased ? 'edit-word-error' : undefined}
                    />
                    {erased && (
                        <p id="edit-word-error" role="alert" className={styles.editErrorText}>
                            {intl.formatMessage({ id: 'dictionary.translationRequired', defaultMessage: 'A word cannot be left without a translation.' })}
                        </p>
                    )}
                </div>

                <div className={styles.modalFieldGroup}>
                    <label htmlFor="edit-translation-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.fieldDefinition', defaultMessage: 'Definition' })}
                    </label>
                    <Input
                        disabled={saving}
                        id="edit-translation-input"
                        value={draftWord.definition || ''}
                        onChange={(e) => setDraftWord({ ...draftWord, definition: e.target.value })}
                        placeholder={intl.formatMessage({ id: 'dictionary.fieldDefinitionHint', defaultMessage: 'Enter English definition...' })}
                    />
                </div>

                <div className={styles.modalFieldGroup}>
                    <label htmlFor="edit-context-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.fieldContext', defaultMessage: 'Context Sentence' })}
                    </label>
                    <Textarea rows={2}
                        disabled={saving}
                        id="edit-context-input"
                        value={draftWord.context || ''}
                        onChange={(e) => setDraftWord({ ...draftWord, context: e.target.value })}
                        placeholder={intl.formatMessage({ id: 'dictionary.fieldContextHint', defaultMessage: 'Enter context sentence...' })}
                    />
                </div>

                <div className={styles.modalFieldGroup}>
                    <label htmlFor="edit-note-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.fieldNote', defaultMessage: 'Personal Note / Mnemonic' })}
                    </label>
                    <Textarea rows={2}
                        disabled={saving}
                        id="edit-note-input"
                        value={draftWord.note || ''}
                        onChange={(e) => setDraftWord({ ...draftWord, note: e.target.value })}
                        placeholder={intl.formatMessage({ id: 'dictionary.fieldNoteHint', defaultMessage: 'Add a mnemonic, nuance, or personal note...' })}
                    />
                </div>
                {failed && <p role="alert" className={styles.editErrorText}>
                    {intl.formatMessage({ id: 'city.saveFailed', defaultMessage: 'Could not save your changes. Try again.' })}
                </p>}
            </Modal.Body>
            <Modal.Footer>
                <Button type="button" variant="secondary" disabled={saving} onClick={close}>
                    {intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}
                </Button>
                <Button type="button" disabled={erased || saving} aria-busy={saving} onClick={save}>
                    {saving ? intl.formatMessage({ id: 'common.loading', defaultMessage: 'Loading…' })
                        : intl.formatMessage({ id: 'dictionary.saveChanges', defaultMessage: 'Save Changes' })}
                </Button>
            </Modal.Footer>
        </Modal>
    );
};
