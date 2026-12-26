import React, { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight, Search, X } from 'lucide-react';
import { SubDLSearchResult } from '../../../services/SubtitleService';
import { Modal } from '../../ui/modal';
import parts from '../../ui/windowParts.module.css';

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
    const [inputQuery, setInputQuery] = useState(searchQuery || '');

    useEffect(() => {
        setInputQuery(searchQuery || '');
    }, [searchQuery]);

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

    const searchLabel = intl.formatMessage({ id: 'film.searchButton', defaultMessage: 'Search' });

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="lg" tone="film" ariaLabel={intl.formatMessage({ id: 'film.dialog', defaultMessage: 'Select film title' })}>
            <Modal.Header
                title={films.length > 0 ? intl.formatMessage({ id: 'film.select', defaultMessage: 'Select Correct Title' }) : intl.formatMessage({ id: 'film.search', defaultMessage: 'Search Subtitles' })}
                subtitle={films.length > 0
                    ? intl.formatMessage({ id: 'film.found', defaultMessage: '{count, plural, one {Found # matching title for "{query}"} other {Found # matching titles for "{query}"}}' }, { count: films.length, query: searchQuery || intl.formatMessage({ id: 'film.yourSearch', defaultMessage: 'your search' }) })
                    : undefined}
                onClose={onClose}
            />
            <Modal.Body className={parts.stack}>
                <form className={parts.search} onSubmit={handleSearchSubmit}>
                    <input
                        type="text"
                        aria-label={intl.formatMessage({ id: 'film.inputLabel', defaultMessage: 'Search film or series title' })}
                        value={inputQuery}
                        onChange={(e) => setInputQuery(e.target.value)}
                        placeholder={intl.formatMessage({ id: 'film.placeholder', defaultMessage: 'Search film or series title (e.g. Inception, Friends S01E01)...' })}
                        autoFocus={films.length === 0}
                    />
                    {inputQuery && (
                        <button type="button" className={parts.icon} onClick={() => setInputQuery('')}
                            data-tip={intl.formatMessage({ id: 'film.clear', defaultMessage: 'Clear search' })}
                            aria-label={intl.formatMessage({ id: 'film.clearLabel', defaultMessage: 'Clear search input' })}>
                            <X size={20} aria-hidden="true" />
                        </button>
                    )}
                    <button type="submit" className={parts.icon} aria-label={searchLabel} data-tip={searchLabel} disabled={!inputQuery.trim() || isLoading}>
                        <Search size={22} aria-hidden="true" />
                    </button>
                </form>

                {isLoading ? (
                    <p role="status" className={parts.lead}>{intl.formatMessage({ id: 'window.searching', defaultMessage: 'Searching…' })}</p>
                ) : films.length === 0 ? (
                    <div>
                        <h3 className={parts.heading}>
                            {searchQuery ? intl.formatMessage({ id: 'film.noResults', defaultMessage: 'No results found for "{query}"' }, { query: searchQuery }) : intl.formatMessage({ id: 'film.enterTitle', defaultMessage: 'Enter a title to search for subtitles' })}
                        </h3>
                        <p className={parts.quiet}>
                            {intl.formatMessage({ id: 'film.enterHint', defaultMessage: 'Type the movie or series title in the search bar above and click Search.' })}
                        </p>
                    </div>
                ) : (
                    <ul className={parts.list}>
                        {films.map((film) => (
                            <li key={film.sdId || `${film.imdbId}-${film.name}`} className={parts.line}>
                                <button type="button" className={parts.row} onClick={() => onSelectFilm(film)}>
                                    <span>
                                        <b>{film.name}</b>
                                        <small>{[getTypeLabel(film.type), film.year > 0 && film.year].filter(Boolean).join(' · ')}</small>
                                    </span>
                                    <ArrowRight size={24} aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </Modal.Body>
        </Modal>
    );
};
