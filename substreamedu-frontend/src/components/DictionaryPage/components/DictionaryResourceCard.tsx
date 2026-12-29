import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Trash2 } from 'lucide-react';
import { useSourceTitle } from '../../../hooks/useSourceTitle';
import { translateSource } from '../../../locales/knownMessages';
import {
    DictionaryResource,
    getSourceType,
    getSourceIcon,
} from '../utils/dictionaryUtils';
import styles from '../DictionaryPage.module.css';

export interface DictionaryResourceCardProps {
    resource: DictionaryResource;
    deleting?: boolean;
    layout: 'grid' | 'list';
    onDelete: (groupName: string) => void;
}

const SAMPLES = 4;

/** Every source is a room in the color its format has on the homepage and the dashboard. */
export const DictionaryResourceCard: React.FC<DictionaryResourceCardProps> = ({ resource, layout, deleting, onDelete }) => {
    const intl = useIntl();
    const sourceType = getSourceType(resource.groupName || '');
    const SourceIcon = getSourceIcon(sourceType);
    const rawName = resource.groupName || '';
    const displayTitle = translateSource(intl, useSourceTitle(rawName)) || intl.formatMessage({ id: 'dictionary.untitledGroup', defaultMessage: 'Untitled Group' });
    const count = intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: resource.numberOfWords });
    const deleteLabel = intl.formatMessage({ id: 'dictionary.deleteCollection', defaultMessage: 'Delete collection' });
    const path = `/dictionary/resources/${encodeURIComponent(resource.groupName || 'unknown')}`;
    const samples = (resource.sampleWords || []).slice(0, SAMPLES);
    const remove = (
        <button type="button" className={styles.remove} disabled={deleting} onClick={() => onDelete(rawName)} data-tip={deleteLabel} aria-label={deleteLabel}>
            <Trash2 size={18} aria-hidden="true" />
        </button>
    );

    if (layout === 'list') {
        return (
            <div className={styles.shelfItem} data-source={sourceType}>
                <Link to={path}>
                    <span className={styles.shelfIcon}><SourceIcon size={18} aria-hidden="true" /></span>
                    <h3>{displayTitle}</h3>
                    <span className={styles.shelfCount}>{count}</span>
                </Link>
                {remove}
            </div>
        );
    }

    return (
        <div className={styles.roomBox} data-source={sourceType}>
            <Link to={path} className={styles.room}>
                <span className={styles.roomTop}><SourceIcon size={22} aria-hidden="true" /><span>{count}</span></span>
                <span>
                    <h3 className={styles.roomName}>{displayTitle} <ArrowUpRight size={22} aria-hidden="true" /></h3>
                    {samples.length > 0 && (
                        <span className={styles.samples}>
                            {samples.map((word, i) => <span key={i} lang="en">{word}</span>)}
                        </span>
                    )}
                </span>
            </Link>
            {remove}
        </div>
    );
};
