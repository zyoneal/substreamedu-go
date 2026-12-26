import { useContext, useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { AuthContext } from '../../store/AuthContext';
import { DictionaryService, Encounter } from '../../services/DictionaryService';
import styles from './TranslationPopover.module.css';

interface Props {
    term: string;
    /** The list has come, was opened or closed: the popover has to find room for it. */
    onChange?: (isOpen: boolean) => void;
}

/** More of them do not fit into a popover. The dictionary has the rest. */
const SHOWN = 3;

export function EncounterHistory({ term, onChange }: Props) {
    const { isLoggedIn } = useContext(AuthContext);
    return isLoggedIn && term.trim() ? <SavedEncounters key={term} term={term} onChange={onChange} /> : null;
}

function SavedEncounters({ term, onChange }: Props) {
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

    useEffect(() => { onChange?.(open); }, [items, onChange, open]);

    if (!items.length) return null;

    return <div className={styles.history}>
        <button type="button" className={styles.link} aria-expanded={open} onClick={() => setOpen(value => !value)}>
            {intl.formatMessage({ id: 'selection.history' })} <span aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
        {open && items.slice(0, SHOWN).map(item => (
            <article key={item.source}>
                <div>{item.source} · <time dateTime={item.createdAt}>{intl.formatDate(item.createdAt)}</time></div>
                <strong>{item.translation}</strong>
                {item.context && <p>{item.context}</p>}
            </article>
        ))}
    </div>;
}
