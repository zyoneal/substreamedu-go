import React, { CSSProperties } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { Figure } from '../GroupsPage/ClassBench';
import { nameSize } from '../GroupsPage/classes.logic';
import bench from '../GroupsPage/GroupsPage.module.css';
import { numberSize, stackHeight, usedShare, wordSize } from './account.logic';
import styles from './ProfilePage.module.css';

export interface Count {
    value: number;
    /** Only while the plan has limits. */
    limit?: number;
}

interface Props {
    /** Empty while the account is loading: the bench is already there. */
    name: string;
    photo: string;
    onPhotoError: () => void;
    counts?: { translations: Count; words: Count };
    onEdit?: () => void;
}

const YOU = { row: 0, column: 0, who: 'you', tall: 1.2 } as const;

/** The visitor as the yellow figure they are in every class, beside what they have collected (Spec 208). */
export function AccountScene({ name, photo, onPhotoError, counts, onEdit }: Props) {
    const intl = useIntl();
    const { lines, size } = nameSize(name);

    const stack = (kind: 'words' | 'translations', { value, limit }: Count, label: string, usage: string) => {
        const text = limit ? `${value} / ${limit}` : intl.formatNumber(value);
        const face = <>
            <span className={styles.number} style={{ '--size': numberSize(text).toFixed(3) } as CSSProperties}>{text}</span>
            <span className={styles.what} style={{ '--size': wordSize(label).toFixed(3) } as CSSProperties}>{label}</span>
            {limit && <progress className={styles.meter} value={usedShare(value, limit)} max={1} aria-label={usage} />}
        </>;
        return (
            <div className={styles.stack} data-kind={kind} style={{ '--tall': stackHeight(value).toFixed(3) } as CSSProperties}>
                {kind === 'words' ? <Link to="/dictionary" className={styles.face}>{face}</Link> : <div className={styles.face}>{face}</div>}
            </div>
        );
    };

    return (
        <div className={`${bench.benches} ${styles.benches}`} style={{ '--columns': 6, '--b': 0 } as CSSProperties}>
            <div className={bench.space}>
                <div className={bench.bench}>
                    <span className={bench.shadow} />
                    <span className={bench.end} />
                    <span className={bench.seat} />
                    <div className={bench.front}>
                        <span data-private className={bench.name} data-lines={lines} style={{ '--size': size.toFixed(4) } as CSSProperties}>{name}</span>
                    </div>
                    {name && (
                        <Figure person={YOU} place={0}>
                            {photo && <img data-private src={photo} alt="" className={styles.photo} onError={onPhotoError} />}
                            {onEdit && (
                                <button type="button" className={styles.press} onClick={onEdit}
                                    aria-label={intl.formatMessage({ id: 'profile.editLabel', defaultMessage: 'Edit profile photo and name' })} />
                            )}
                        </Figure>
                    )}
                    {counts && <>
                        {stack('words', counts.words,
                            intl.formatMessage({ id: 'profile.savedWords', defaultMessage: 'Saved words' }),
                            intl.formatMessage({ id: 'profile.savedWordsUsage', defaultMessage: 'Saved words usage' }))}
                        {stack('translations', counts.translations,
                            intl.formatMessage({ id: 'profile.translations', defaultMessage: 'Translations' }),
                            intl.formatMessage({ id: 'profile.translationsUsage', defaultMessage: 'Translations usage' }))}
                    </>}
                </div>
            </div>
        </div>
    );
}
