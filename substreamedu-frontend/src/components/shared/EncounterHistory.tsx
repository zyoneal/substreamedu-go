import React, { useContext, useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { AuthContext } from '../../store/AuthContext';
import { DictionaryService, Encounter } from '../../services/DictionaryService';
import styles from './SelectionTools.module.css';

export function EncounterHistory({ term }: { term: string }) {
    const { isLoggedIn } = useContext(AuthContext);
    return isLoggedIn && term.trim() ? <SavedEncounters key={term} term={term} /> : null;
}

function SavedEncounters({ term }: { term: string }) {
    const intl = useIntl();
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState<Encounter[]>([]);

    useEffect(() => {
        let active = true;
        DictionaryService.fetchEncounters(term).then(entries => {
            if (active && Array.isArray(entries)) setItems(entries);
        }).catch(() => {
            // History is optional. Translation and saving remain available.
        });
        return () => { active = false; };
    }, [term]);

    if (!items.length) return null;

    return <div className={styles.history}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}>
            {intl.formatMessage({ id: 'selection.history' })} {open ? '−' : '+'}
        </button>
        {open && items.map(item => (
            <article key={item.source}>
                <div>{item.source} · <time dateTime={item.createdAt}>{intl.formatDate(item.createdAt)}</time></div>
                <strong>{item.translation}</strong>
                {item.context && <p>{item.context}</p>}
            </article>
        ))}
    </div>;
}
