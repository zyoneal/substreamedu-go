import React, { useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { Modal } from '../../ui/modal';
import { Button } from '../../ui/button';
import { Input, Textarea } from '../../ui/input';
import { FileDropZone } from '../../ui/FileDropZone';
import { DictionaryService } from '../../../services/DictionaryService';
import { parseImportText } from '../utils/importParser';
import styles from '../DictionaryPage.module.css';

export interface DictionaryImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onImportComplete: () => Promise<void> | void;
}

export const DictionaryImportModal: React.FC<DictionaryImportModalProps> = ({
    isOpen,
    onClose,
    onImportComplete,
}) => {
    const intl = useIntl();
    const defaultName = intl.formatMessage({ id: 'dictionary.importDefaultName', defaultMessage: 'Imported Vocabulary' });
    const [resourceName, setResourceName] = useState(defaultName);
    const [rawText, setRawText] = useState('');
    const [selectedFileName, setSelectedFileName] = useState('');
    const [isImporting, setIsImporting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [resultSummary, setResultSummary] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setResourceName(defaultName);
        setRawText('');
        setSelectedFileName('');
        setError(null);
        setResultSummary(null);
    }, [isOpen, defaultName]);

    const parsed = useMemo(() => parseImportText(rawText), [rawText]);

    const handleFilesSelected = (files: FileList) => {
        const file = files[0];
        if (!file) return;
        setSelectedFileName(file.name);
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setRawText(reader.result);
                setError(null);
                setResultSummary(null);
            }
        };
        reader.readAsText(file);
    };

    const handleSubmit = async () => {
        if (parsed.items.length === 0 || isImporting) return;
        setIsImporting(true);
        setError(null);
        setResultSummary(null);
        try {
            const typedName = resourceName.trim();
            // The server and the source filter recognise the English default name.
            const name = !typedName || typedName === defaultName ? 'Imported Vocabulary' : typedName;
            const res = await DictionaryService.importDictionaryWords(
                /^(import:|imported vocabulary$)/i.test(name) ? name : `Import: ${name}`,
                parsed.items
            );
            setResultSummary(intl.formatMessage({ id: 'dictionary.importResult', defaultMessage: 'Imported {imported} word(s), {duplicates} duplicate(s) in input, {invalid} invalid row(s), {skipped} skipped by server.' }, {
                imported: res.importedCount,
                duplicates: parsed.duplicateCount,
                invalid: parsed.invalidLines.length,
                skipped: res.skippedCount,
            }));
            await onImportComplete();
            setRawText('');
        } catch (err) {
            setError(err instanceof Error ? err.message : intl.formatMessage({ id: 'dictionary.importFailed', defaultMessage: 'Failed to import words.' }));
        } finally {
            setIsImporting(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="md" tone="city">
            <Modal.Header
                title={intl.formatMessage({ id: 'dictionary.importTitle', defaultMessage: 'Import Vocabulary (CSV / TXT)' })}
                onClose={onClose}
            />
            <Modal.Body>
                <div className={styles.modalFieldGroup}>
                    <label htmlFor="import-collection-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.importCollection', defaultMessage: 'Collection Name' })}
                    </label>
                    <Input
                        id="import-collection-input"
                        value={resourceName}
                        onChange={(e) => setResourceName(e.target.value)}
                        placeholder={defaultName}
                    />
                </div>

                <div className={styles.modalFieldGroup}>
                    <label htmlFor="import-file-input" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.importFile', defaultMessage: 'Upload .csv / .txt file (optional)' })}
                    </label>
                    <FileDropZone
                        inputId="import-file-input"
                        accept=".csv,.txt,.tsv"
                        compact
                        className={styles.importDrop}
                        variant="light"
                        title={intl.formatMessage({ id: 'dictionary.importDrop', defaultMessage: 'Drop .csv or .txt file here, or click to browse' })}
                        hint={intl.formatMessage({ id: 'dictionary.importFormats', defaultMessage: 'Supports comma, tab, semicolon, or dash-separated lists' })}
                        selectedFileName={selectedFileName}
                        isBusy={isImporting}
                        onFilesSelected={handleFilesSelected}
                    />
                </div>

                <div className={styles.modalFieldGroup}>
                    <label htmlFor="import-text-area" className={styles.modalLabel}>
                        {intl.formatMessage({ id: 'dictionary.importPaste', defaultMessage: 'Or paste words (one per line, CSV, or "word - meaning")' })}
                    </label>
                    <Textarea
                        id="import-text-area"
                        rows={6}
                        value={rawText}
                        onChange={(e) => {
                            setRawText(e.target.value);
                            setError(null);
                            setResultSummary(null);
                        }}
                        placeholder={'serendipity - fortunate discovery by chance\ncall it a day, stop working for today\nresilient'}
                    />
                </div>

                {parsed.invalidLines.length > 0 && <p role="alert" className={styles.importErrorText}>
                    {intl.formatMessage({ id: 'dictionary.importInvalid', defaultMessage: 'Skipping rows with a missing word or unmatched quotes: {rows}' }, { rows: parsed.invalidLines.join(', ') })}
                </p>}
                {parsed.duplicateCount > 0 && <p className={styles.importPreviewMeta}>
                    {intl.formatMessage({ id: 'dictionary.importDuplicates', defaultMessage: 'Duplicate rows in input: {count}' }, { count: parsed.duplicateCount })}
                </p>}
                {parsed.items.length > 0 && (
                    <p className={styles.importPreviewMeta}>
                        {intl.formatMessage({ id: 'dictionary.importReady', defaultMessage: 'Ready to import {count} word(s).' }, { count: parsed.items.length })}
                        {parsed.truncatedCount > 0 && ` ${intl.formatMessage({ id: 'dictionary.importTruncated', defaultMessage: '{count} extra lines truncated at 200-item batch limit.' }, { count: parsed.truncatedCount })}`}
                    </p>
                )}

                {error && <p className={styles.importErrorText}>{error}</p>}
                {resultSummary && <p className={styles.importSuccessText}>{resultSummary}</p>}
            </Modal.Body>
            <Modal.Footer>
                <Button type="button" variant="secondary" onClick={onClose}>
                    {intl.formatMessage({ id: 'common.close', defaultMessage: 'Close' })}
                </Button>
                <Button
                    type="button"
                    disabled={parsed.items.length === 0 || isImporting}
                    onClick={handleSubmit}
                >
                    {isImporting ? intl.formatMessage({ id: 'dictionary.importing', defaultMessage: 'Importing...' }) : intl.formatMessage({ id: 'dictionary.importSubmit', defaultMessage: '{count, plural, =0 {Import Words} one {Import # Word} other {Import # Words}}' }, { count: parsed.items.length })}
                </Button>
            </Modal.Footer>
        </Modal>
    );
};
