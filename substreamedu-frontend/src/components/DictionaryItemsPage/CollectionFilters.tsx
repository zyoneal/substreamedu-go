import React, { useRef } from 'react';
import { useIntl } from 'react-intl';
import { Search, X } from 'lucide-react';
import { Input } from '../ui/input';
import type { useCollectionFilter } from './useCollectionFilter';
import styles from './DictionaryItemsPage.module.css';

interface Props {
  filter: ReturnType<typeof useCollectionFilter>;
  showLevels: boolean;
  incomplete: boolean;
  failed: boolean;
  onChange: () => void;
  onOpen: () => void;
}

export function CollectionFilters({ filter, showLevels, incomplete, failed, onChange, onOpen }: Props) {
  const intl = useIntl();
  const input = useRef<HTMLInputElement>(null);
  const { query, setQuery, level, setLevel, counts, filtered, visible } = filter;
  const placeholder = intl.formatMessage({ id: 'city.find', defaultMessage: 'Find a word' });
  const legend = [
    ['mastered', intl.formatMessage({ id: 'dashboard.stats.mastered', defaultMessage: 'Mastered' })],
    ['learning', intl.formatMessage({ id: 'dashboard.stats.learning', defaultMessage: 'In progress' })],
    ['new', intl.formatMessage({ id: 'dashboard.stats.new', defaultMessage: 'New' })],
  ] as const;

  const clear = (all: boolean) => {
    setQuery('');
    if (all) setLevel(null);
    onChange();
    input.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <form className={styles.find} role="search" onSubmit={event => { event.preventDefault(); if (visible.length) onOpen(); }}>
        <Search size={22} aria-hidden="true" />
        <Input ref={input} type="search" autoComplete="off" spellCheck={false} value={query}
          aria-label={placeholder} placeholder={placeholder}
          onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); clear(!query); } }}
          onChange={event => { setQuery(event.target.value); onChange(); }} />
        {query && (
          <button type="button" className={styles.iconButton} onClick={() => clear(false)}
            aria-label={intl.formatMessage({ id: 'dictionary.clearSearch', defaultMessage: 'Clear search' })}>
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </form>
      {showLevels && (
        <div className={styles.legend} role="group" aria-label={intl.formatMessage({ id: 'city.level', defaultMessage: 'Learning status' })}>
          {counts && <div className={styles.distribution} aria-hidden="true">
            {legend.map(([key]) => counts[key] > 0 && <span key={key} data-level={key} style={{ flexGrow: counts[key] }} />)}
          </div>}
          {legend.map(([key, name]) => (
            <button key={key} type="button" data-level={key} aria-pressed={level === key}
              disabled={counts?.[key] === 0 && level !== key} onClick={() => { setLevel(level === key ? null : key); onChange(); }}>
              {counts && <b>{intl.formatNumber(counts[key])}</b>} {name}
            </button>
          ))}
        </div>
      )}
      {filtered ? (
        <div className={styles.results}>
          <span role="status">
            {incomplete ? !failed && intl.formatMessage({ id: 'wall.loading', defaultMessage: 'Loading the words…' })
              : visible.length ? intl.formatMessage({ id: 'city.results', defaultMessage: 'Results: {count}' }, { count: intl.formatNumber(visible.length) })
              : intl.formatMessage({ id: 'city.noMatches', defaultMessage: 'No matches for these filters' })}
          </span>
          <button type="button" className={styles.textButton} onClick={() => clear(true)}>
            {intl.formatMessage({ id: 'city.reset', defaultMessage: 'Reset filters' })}
          </button>
        </div>
      ) : (
        <p className={styles.about}>{intl.formatMessage({ id: 'wall.about', defaultMessage: 'Press a word to check its meaning.' })}</p>
      )}
    </>
  );
}
