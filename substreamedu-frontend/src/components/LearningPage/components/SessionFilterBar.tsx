import React, { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import SlidersHorizontal from 'lucide-react/dist/esm/icons/sliders-horizontal';
import RotateCcw from 'lucide-react/dist/esm/icons/rotate-ccw';
import { DictionaryService, SRSItemKind, SRSSessionFilters } from '../../../services/DictionaryService';
import { YouTubeService } from '../../../services/YouTubeService';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { translateKnown, translateSource } from '../../../locales/knownMessages';
import styles from '../Flashcards.module.css';

interface ResourceOption {
    groupName?: string;
    numberOfWords?: number;
    resourceName?: string;
    name?: string;
    source?: string;
}

interface NormalizedResourceOption {
    name: string;
    title?: string;
    numberOfWords?: number;
}

interface CategoryOption {
    categoryName: string;
    numberOfWords: number;
}

export interface SessionFilterBarProps {
    filters: SRSSessionFilters;
    hasActiveFilters: boolean;
    disabled?: boolean;
    onApplyFilters: (next: SRSSessionFilters) => void;
    onResetFilters: () => void;
}

const KIND_OPTIONS: { value: SRSItemKind; id: string; defaultMessage: string }[] = [
    { value: 'all', id: 'flashcards.filter.kindAll', defaultMessage: 'All' },
    { value: 'words', id: 'flashcards.filter.kindWords', defaultMessage: 'Words' },
    { value: 'phrases', id: 'flashcards.filter.kindPhrases', defaultMessage: 'Phrases' },
];

export const SessionFilterBar: React.FC<SessionFilterBarProps> = ({
    filters,
    hasActiveFilters,
    disabled = false,
    onApplyFilters,
    onResetFilters,
}) => {
    const intl = useIntl();
    /** Narrow windows hide the filters behind a button, so the phrase keeps the room. */
    const toggle = React.useRef<HTMLButtonElement>(null);
    const toggleLabel = intl.formatMessage({ id: 'flashcards.filter.toggle', defaultMessage: 'Filters' });
    const [open, setOpen] = useState(hasActiveFilters);
    const [failed, setFailed] = useState(false);
    const [retry, setRetry] = useState(0);
    const [resources, setResources] = useState<NormalizedResourceOption[]>([]);
    const [categories, setCategories] = useState<CategoryOption[]>([]);

    useEffect(() => {
        const hasResourceFn = typeof DictionaryService.fetchDictionaryResources === 'function';
        const hasCatFn = typeof DictionaryService.fetchDictionaryCategories === 'function';
        if (!hasResourceFn && !hasCatFn) return;

        let mounted = true;
        const loadOptions = async () => {
            try {
                const [resList, catList] = await Promise.all([
                    hasResourceFn ? DictionaryService.fetchDictionaryResources() : Promise.resolve([]),
                    hasCatFn ? DictionaryService.fetchDictionaryCategories() : Promise.resolve([]),
                ]);
                if (!mounted) return;
                const seenNames = new Set<string>();
                const normalizedResources: NormalizedResourceOption[] = Array.isArray(resList)
                    ? (resList as ResourceOption[]).reduce<NormalizedResourceOption[]>((acc, r) => {
                        const name = (r.groupName || r.resourceName || r.name || r.source || '').trim();
                        if (!name || seenNames.has(name)) return acc;
                        seenNames.add(name);
                        acc.push({
                            name,
                            numberOfWords: typeof r.numberOfWords === 'number' ? r.numberOfWords : undefined,
                        });
                        return acc;
                    }, [])
                    : [];
                if (normalizedResources.length > 0) {
                    setResources(normalizedResources);
                    Promise.all(normalizedResources.map(async r => ({
                        ...r, title: await YouTubeService.resolveTitleIfYouTubeId(r.name),
                    }))).then(titled => { if (mounted) setResources(titled); });
                }
                const validCats = Array.isArray(catList) ? catList.filter((c) => c.categoryName) : [];
                if (validCats.length > 0) setCategories(validCats);
            } catch {
                if (mounted) setFailed(true);
            }
        };
        setFailed(false);
        loadOptions();
        return () => {
            mounted = false;
        };
    }, [retry]);

    const activeKind: SRSItemKind = filters.kind || 'all';
    const segmentedOptions = KIND_OPTIONS.map((opt) => ({
        value: opt.value,
        label: intl.formatMessage({ id: opt.id, defaultMessage: opt.defaultMessage }),
    }));

    return (
        <>
        <button ref={toggle} type="button" className={styles.filterToggle} aria-label={toggleLabel}
            data-active={hasActiveFilters} aria-expanded={open} aria-controls="session-filters" onClick={() => setOpen(value => !value)}>
            <SlidersHorizontal size={18} aria-hidden="true" />
            <span>{toggleLabel}</span>
        </button>
        <div
            id="session-filters"
            className={styles.filterBar}
            data-open={open}
            onKeyDown={event => {
                if (event.key !== 'Escape' || !open) return;
                event.preventDefault();
                setOpen(false);
                toggle.current?.focus();
            }}
            role="region"
            aria-label={intl.formatMessage({ id: 'flashcards.filter.regionLabel', defaultMessage: 'Session filters' })}
        >
            {failed && <span role="alert">{intl.formatMessage({ id: 'flashcards.filter.loadFailed', defaultMessage: 'Could not load filters.' })} <button type="button"
                className={styles.filterResetButton} onClick={() => setRetry(value => value + 1)}>{intl.formatMessage({ id: 'common.retry', defaultMessage: 'Retry' })}</button></span>}
            <SegmentedControl
                className={styles.kind}
                options={segmentedOptions}
                value={activeKind}
                onChange={(nextKind) => onApplyFilters({ ...filters, kind: nextKind })}
                ariaLabel={intl.formatMessage({ id: 'flashcards.filter.kindLabel', defaultMessage: 'Card type' })}
                roleMode="group"
                variant="light"
                size="sm"
                disabled={disabled}
            />

            {resources.length > 0 && (
                <select
                    aria-label={intl.formatMessage({ id: 'flashcards.filter.sourceLabel', defaultMessage: 'Filter by source' })}
                    className={styles.filterSelect}
                    disabled={disabled}
                    value={filters.resource || ''}
                    onChange={(e) => onApplyFilters({ ...filters, resource: e.target.value })}
                >
                    <option value="">
                        {intl.formatMessage({ id: 'flashcards.filter.allSources', defaultMessage: 'All sources' })}
                    </option>
                    {resources.map((res) => (
                        <option key={res.name} value={res.name}>
                            {translateSource(intl, res.title || res.name)}{res.numberOfWords !== undefined && ` (${res.numberOfWords})`}
                        </option>
                    ))}
                </select>
            )}

            {categories.length > 0 && (
                <select
                    aria-label={intl.formatMessage({ id: 'flashcards.filter.categoryLabel', defaultMessage: 'Filter by category' })}
                    className={styles.filterSelect}
                    disabled={disabled}
                    value={filters.category || ''}
                    onChange={(e) => onApplyFilters({ ...filters, category: e.target.value })}
                >
                    <option value="">
                        {intl.formatMessage({ id: 'flashcards.filter.allCategories', defaultMessage: 'All categories' })}
                    </option>
                    {categories.map((cat) => (
                        <option key={cat.categoryName} value={cat.categoryName}>
                            {translateKnown(intl, cat.categoryName)} ({cat.numberOfWords})
                        </option>
                    ))}
                </select>
            )}

            {hasActiveFilters && (
                <button
                    type="button"
                    disabled={disabled}
                    onClick={onResetFilters}
                    className={styles.filterResetButton}
                    aria-label={intl.formatMessage({ id: 'flashcards.filter.reset', defaultMessage: 'Reset filters' })}
                >
                    <RotateCcw size={14} aria-hidden="true" />
                    <span>{intl.formatMessage({ id: 'flashcards.filter.reset', defaultMessage: 'Reset' })}</span>
                </button>
            )}
        </div>
        </>
    );
};
