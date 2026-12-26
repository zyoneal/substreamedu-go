import React, { useState, useEffect } from 'react';
import { useIntl } from 'react-intl';
import { SubDLSearchResult } from '../../../services/SubtitleService';

import X from 'lucide-react/dist/esm/icons/x';
import Film from 'lucide-react/dist/esm/icons/film';
import Tv from 'lucide-react/dist/esm/icons/tv';
import Calendar from 'lucide-react/dist/esm/icons/calendar';
import CheckCircle from 'lucide-react/dist/esm/icons/check-circle';
import Search from 'lucide-react/dist/esm/icons/search';
import styles from './FilmSelectionModal.module.css';
import { useDialog } from '../../../hooks/useDialog';

interface FilmSelectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    films: SubDLSearchResult[];
    onSelectFilm: (film: SubDLSearchResult) => void;
    isLoading?: boolean;
    searchQuery?: string;
    onSearchAgain?: (query: string) => void;
}

export const FilmSelectionModal: React.FC<FilmSelectionModalProps> = ({
    isOpen,
    onClose,
    films,
    onSelectFilm,
    isLoading = false,
    searchQuery,
    onSearchAgain,
}) => {
    const intl = useIntl();
    const dialog = useDialog(isOpen, onClose);
    const [inputQuery, setInputQuery] = useState(searchQuery || '');

    useEffect(() => {
        setInputQuery(searchQuery || '');
    }, [searchQuery]);

    if (!isOpen) return null;

    const getTypeIcon = (type: string) => {
        return type === 'tv' ? <Tv className={styles.typeIcon} /> : <Film className={styles.typeIcon} />;
    };

    const getTypeLabel = (type: string) => {
        return type === 'tv' ? intl.formatMessage({ id: 'film.tv', defaultMessage: 'TV Series' }) : intl.formatMessage({ id: 'film.movie', defaultMessage: 'Movie' });
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = inputQuery.trim();
        if (trimmed && onSearchAgain) {
            onSearchAgain(trimmed);
        }
    };

    return (
        <div
            className={styles.modalOverlay}
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div ref={dialog} className={styles.modalContainer} role="dialog" aria-modal="true" aria-label={intl.formatMessage({ id: 'film.dialog', defaultMessage: 'Select film title' })}>
                <div className={styles.modalHeader}>
                    <div>
                        <h2 className={styles.modalTitle}>
                            {films.length > 0 ? intl.formatMessage({ id: 'film.select', defaultMessage: 'Select Correct Title' }) : intl.formatMessage({ id: 'film.search', defaultMessage: 'Search Subtitles' })}
                        </h2>
                        <p className={styles.searchInfo}>
                            {films.length > 0
                                ? intl.formatMessage({ id: 'film.found', defaultMessage: '{count, plural, one {Found # matching title for "{query}"} other {Found # matching titles for "{query}"}}' }, { count: films.length, query: searchQuery || intl.formatMessage({ id: 'film.yourSearch', defaultMessage: 'your search' }) })
                                : searchQuery
                                    ? intl.formatMessage({ id: 'film.none', defaultMessage: 'No titles found for "{query}"' }, { query: searchQuery })
                                    : intl.formatMessage({ id: 'film.hint', defaultMessage: 'Search SubDL database by movie or series title' })}
                        </p>
                    </div>
                    <button onClick={onClose} className={styles.closeButton} aria-label={intl.formatMessage({ id: 'common.close', defaultMessage: 'Close' })}>
                        <X className={styles.closeIcon} />
                    </button>
                </div>

                <div className={styles.searchBarWrapper}>
                    <form className={styles.searchForm} onSubmit={handleSearchSubmit}>
                        <div className={styles.searchInputContainer}>
                            <Search className={styles.searchIcon} />
                            <input
                                type="text"
                                aria-label={intl.formatMessage({ id: 'film.inputLabel', defaultMessage: 'Search film or series title' })}
                                value={inputQuery}
                                onChange={(e) => setInputQuery(e.target.value)}
                                placeholder={intl.formatMessage({ id: 'film.placeholder', defaultMessage: 'Search film or series title (e.g. Inception, Friends S01E01)...' })}
                                className={styles.searchInput}
                                autoFocus={films.length === 0}
                            />
                            {inputQuery && (
                                <button
                                    type="button"
                                    onClick={() => setInputQuery('')}
                                    className={styles.clearSearchButton}
                                    data-tip={intl.formatMessage({ id: 'film.clear', defaultMessage: 'Clear search' })}
                                    aria-label={intl.formatMessage({ id: 'film.clearLabel', defaultMessage: 'Clear search input' })}
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>
                        <button
                            type="submit"
                            className={styles.searchSubmitButton}
                            disabled={!inputQuery.trim() || isLoading}
                        >
                            <Search size={14} />
                            <span>{intl.formatMessage({ id: 'film.searchButton', defaultMessage: 'Search' })}</span>
                        </button>
                    </form>
                </div>

                <div className={styles.modalContent}>
                    {isLoading ? (
                        <div className={styles.loadingContainer}>
                            <div className={styles.spinner}></div>
                        </div>
                    ) : films.length === 0 ? (
                        <div className={styles.emptyState}>
                            <p className={styles.emptyTitle}>
                                {searchQuery ? intl.formatMessage({ id: 'film.noResults', defaultMessage: 'No results found for "{query}"' }, { query: searchQuery }) : intl.formatMessage({ id: 'film.enterTitle', defaultMessage: 'Enter a title to search for subtitles' })}
                            </p>
                            <p className={styles.emptyDescription}>
                                {intl.formatMessage({ id: 'film.enterHint', defaultMessage: 'Type the movie or series title in the search bar above and click Search.' })}
                            </p>
                        </div>
                    ) : (
                        <div className={styles.filmsList}>
                            {films.map((film) => (
                                <div
                                    key={film.sdId || `${film.imdbId}-${film.name}`}
                                    className={styles.filmCard}
                                >
                                    <div className={styles.filmCardContent}>
                                        <div className={styles.filmInfo}>
                                            <div className={styles.filmHeader}>
                                                <h3 className={styles.filmName}>
                                                    <button
                                                        type="button"
                                                        onClick={() => onSelectFilm(film)}
                                                        style={{ all: 'inherit', background: 'transparent', border: 'none', padding: 0, margin: 0, cursor: 'pointer', textAlign: 'left' }}
                                                    >
                                                        {film.name}
                                                    </button>
                                                </h3>
                                            </div>

                                            <div className={styles.filmBadges}>
                                                <span className={`${styles.badge} ${styles.typeBadge}`}>
                                                    {getTypeIcon(film.type)}
                                                    {getTypeLabel(film.type)}
                                                </span>

                                                {film.year > 0 && (
                                                    <span className={`${styles.badge} ${styles.yearBadge}`}>
                                                        <Calendar className={styles.badgeIcon} />
                                                        {film.year}
                                                    </span>
                                                )}

                                                {film.imdbId && (
                                                    <span className={`${styles.badge} ${styles.imdbBadge}`}>
                                                        {film.imdbId}
                                                    </span>
                                                )}
                                            </div>

                                            <div className={styles.filmMeta}>
                                                {film.tmdbId && (
                                                    <span className={styles.metaItem}>TMDB: {film.tmdbId}</span>
                                                )}
                                                {film.sdId > 0 && (
                                                    <span className={styles.metaItem}>SD ID: {film.sdId}</span>
                                                )}
                                            </div>
                                        </div>

                                        <div className={styles.filmActions}>
                                            <button
                                                className={styles.selectButton}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onSelectFilm(film);
                                                }}
                                            >
                                                <CheckCircle className={styles.selectIcon} />
                                                <span className={styles.tooltip}>{intl.formatMessage({ id: 'film.choose', defaultMessage: 'Select Title' })}</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
