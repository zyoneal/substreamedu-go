import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Trash2, Upload, X } from 'lucide-react';
import { translateKnown } from '../../locales/knownMessages';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { useFileDrop } from '../shared/useFileDrop';
import { ConfirmModal } from '../ui/modal';
import { CURATED_BOOKS } from './data/curatedBooks';
import { BookFileError, readText } from './services/bookFile';
import { BookStorage } from './services/bookStorage';
import { parseEpubFile } from './services/epubParser';
import { parsePlainText } from './services/txtParser';
import { BookShelf } from './shelf/BookShelf';
import { chooseBooks, filterOf, firstChoice, percentRead, SHELF_FILTERS, ShelfFilter } from './shelf/shelf.logic';
import { Book, ReadingProgress } from './types/book.types';
import { bookLevelName } from './utils/bookLevelName';
import room from '../shared/RoomPage.module.css';
import styles from './shelf/BookShelf.module.css';

/** The pressed book comes forward, then it is opened. */
const LEAVE_MS = 440;

/** Books as solid volumes on a shelf (Spec 214, DESIGN.md §12). */
export const BooksCatalogPage: React.FC = () => {
  usePixzenTheme();
  useRoomHeader('book');
  const intl = useIntl();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filter = filterOf(params.get('level'));

  const [own, setOwn] = useState<Book[]>([]);
  const [progress, setProgress] = useState<Record<string, ReadingProgress>>({});
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Book | null>(null);
  const [leaving, setLeaving] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const leave = useRef(0);

  useEffect(() => {
    let mounted = true;
    Promise.all([BookStorage.getCustomBooks(), BookStorage.getAllProgress()])
      .then(([books, saved]) => {
        if (!mounted) return;
        // A book can be put on the shelf before the saved ones are read.
        setOwn(before => [...before, ...books.filter(({ id }) => !before.some(book => book.id === id))]);
        setProgress(saved);
      })
      .catch(() => { /* The books of the site stay on the shelf. */ })
      .finally(() => { if (mounted) setLoaded(true); });
    return () => {
      mounted = false;
      window.clearTimeout(leave.current);
    };
  }, []);

  const books = useMemo(() => [...own, ...CURATED_BOOKS], [own]);
  const shown = useMemo(() => chooseBooks(books, filter, search), [books, filter, search]);
  const chosen = shown.find(({ id }) => id === picked) ?? shown.find(({ id }) => id === firstChoice(shown, progress)) ?? null;
  const at = chosen ? shown.indexOf(chosen) : -1;

  const setFilter = (next: ShelfFilter) => {
    const query = new URLSearchParams(params);
    if (next === 'ALL') query.delete('level');
    else query.set('level', next);
    setParams(query);
  };

  const upload = async (file: File | undefined) => {
    if (!file || uploading) return;
    setUploading(true);
    setError(null);
    try {
      const name = file.name.toLowerCase();
      if (!/\.(epub|txt)$/.test(name)) {
        setError(intl.formatMessage({ id: 'books.unsupportedFormat', defaultMessage: 'Please upload an .epub or .txt file.' }));
        return;
      }
      const book = name.endsWith('.epub') ? await parseEpubFile(file, file.name) : parsePlainText(readText(new Uint8Array(await file.arrayBuffer())), file.name);
      await BookStorage.saveCustomBook(book);
      setOwn(before => [book, ...before]);
      setSearch('');
      setFilter('MY_BOOKS');
      setPicked(book.id);
      setAdded(book.id);
      window.scrollTo(0, 0);
    } catch (reason) {
      setError(reason instanceof BookFileError
        ? translateKnown(intl, reason.message)
        : intl.formatMessage({ id: 'books.uploadFailed', defaultMessage: 'Failed to parse book file.' }));
    } finally {
      setUploading(false);
    }
  };
  const dragging = useFileDrop(upload);

  const remove = async () => {
    if (!removing) return;
    const { id } = removing;
    setRemoving(null);
    try {
      await BookStorage.deleteCustomBook(id);
      setOwn(before => before.filter(book => book.id !== id));
    } catch {
      setError(intl.formatMessage({ id: 'shelf.deleteFailed', defaultMessage: 'Could not delete the book. Please try again.' }));
    }
  };

  const open = (id: string) => {
    if (leaving) return;
    setLeaving(true);
    leave.current = window.setTimeout(() => navigate(`/books/${id}`), prefersReducedMotion() ? 0 : LEAVE_MS);
  };

  const nameOf = (tab: ShelfFilter) => {
    if (tab === 'ALL') return intl.formatMessage({ id: 'shelf.all', defaultMessage: 'All' });
    if (tab === 'MY_BOOKS') return intl.formatMessage({ id: 'shelf.own', defaultMessage: 'My books' });
    return tab;
  };
  const read = chosen ? percentRead(progress[chosen.id]) : 0;
  const noMatches = search.trim()
    ? intl.formatMessage({ id: 'books.emptySearch', defaultMessage: 'No titles or authors match your query.' })
    : filter === 'MY_BOOKS'
      ? intl.formatMessage({ id: 'shelf.noOwn', defaultMessage: 'Put your first book here: an EPUB or TXT file.' })
      : intl.formatMessage({ id: 'books.emptyFilter', defaultMessage: 'No books available in this level.' });

  return (
    <section className={`${room.page} ${room.split}`} data-room="book" aria-labelledby="books-title">
      <div className={room.panel}>
        <h1 id="books-title">{intl.formatMessage({ id: 'nav.Books', defaultMessage: 'Books' })}</h1>
        <div className={room.tabs} role="group" aria-label={intl.formatMessage({ id: 'books.filterLabel', defaultMessage: 'Filter by level' })}>
          {SHELF_FILTERS.map(tab => (
            <button key={tab} type="button" aria-pressed={filter === tab} onClick={() => setFilter(tab)}>{nameOf(tab)}</button>
          ))}
        </div>
        <div className={room.field} role="search">
          <input
            ref={searchField}
            type="text"
            inputMode="search"
            aria-label={intl.formatMessage({ id: 'books.searchPlaceholder', defaultMessage: 'Search by title or author...' })}
            placeholder={intl.formatMessage({ id: 'books.searchPlaceholder', defaultMessage: 'Search by title or author...' })}
            value={search}
            onChange={event => setSearch(event.target.value)}
            autoComplete="off"
            spellCheck="false"
          />
          {search && (
            <button type="button" className={room.clear} onClick={() => { setSearch(''); searchField.current?.focus(); }}
              aria-label={intl.formatMessage({ id: 'common.clearSearch', defaultMessage: 'Clear search query' })}>
              <X size={22} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className={room.actions}>
          <button type="button" className={room.textButton} disabled={uploading} aria-busy={uploading} onClick={() => picker.current?.click()}>
            <Upload size={20} aria-hidden="true" />
            {uploading
              ? intl.formatMessage({ id: 'books.uploading', defaultMessage: 'Parsing and importing book...' })
              : intl.formatMessage({ id: 'shelf.upload', defaultMessage: 'Your own book, EPUB or TXT' })}
          </button>
          <input ref={picker} type="file" hidden accept=".epub,.txt" aria-label={intl.formatMessage({ id: 'books.uploadBtn', defaultMessage: 'Upload Book' })}
            onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
        </div>
        {error && <p className={room.alert} role="alert">{error}</p>}
      </div>

      {!loaded ? <div className={styles.view} /> : chosen ? (
        <BookShelf key={`${filter} ${search.trim()}`} books={shown} progress={progress} chosen={chosen.id} onChoose={setPicked} onOpen={open} leaving={leaving} waiting={dragging} added={added}
          labelOf={book => (book.isCustom ? nameOf('MY_BOOKS') : book.level)}>
          <div className={styles.caption}>
            <h2 lang={chosen.isCustom ? undefined : 'en'}>{chosen.title}</h2>
            <p className={styles.meta}>
              {[
                translateKnown(intl, chosen.author),
                !chosen.isCustom && `${chosen.level} ${bookLevelName(intl, chosen.level)}`,
                intl.formatMessage({ id: 'books.minutes', defaultMessage: '{count} min' }, { count: chosen.estimatedMinutes }),
                read > 0 && intl.formatMessage({ id: 'books.percentDone', defaultMessage: '{percent}% completed' }, { percent: read }),
              ].filter(Boolean).join(' · ')}
            </p>
            {!chosen.isCustom && <p lang="en">{chosen.description}</p>}
            <div className={styles.controls}>
              <Link to={`/books/${chosen.id}`} className={room.boxButton} onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                open(chosen.id);
              }}>
                {read > 0 ? intl.formatMessage({ id: 'books.continue', defaultMessage: 'Continue' }) : intl.formatMessage({ id: 'books.read', defaultMessage: 'Read' })}
                <ArrowRight size={24} aria-hidden="true" />
              </Link>
              {shown.length > 1 && (
                <span className={room.steps}>
                  <button type="button" disabled={at === 0} onClick={() => setPicked(shown[at - 1].id)} aria-label={intl.formatMessage({ id: 'shelf.previous', defaultMessage: 'Previous book' })}><ArrowLeft size={24} aria-hidden="true" /></button>
                  <span>{at + 1} / {shown.length}</span>
                  <button type="button" disabled={at === shown.length - 1} onClick={() => setPicked(shown[at + 1].id)} aria-label={intl.formatMessage({ id: 'shelf.next', defaultMessage: 'Next book' })}><ArrowRight size={24} aria-hidden="true" /></button>
                </span>
              )}
              {chosen.isCustom && (
                <button type="button" className={room.textButton} onClick={() => setRemoving(chosen)}>
                  <Trash2 size={18} aria-hidden="true" />{intl.formatMessage({ id: 'books.deleteTitle', defaultMessage: 'Delete book' })}
                </button>
              )}
            </div>
          </div>
        </BookShelf>
      ) : (
        <div className={styles.view}>
          <div className={room.message} role="status">
            <h2>{noMatches}</h2>
            {search.trim()
              ? <button type="button" className={room.boxButton} onClick={() => { setSearch(''); searchField.current?.focus(); }}>{intl.formatMessage({ id: 'common.clearSearch', defaultMessage: 'Clear search query' })}</button>
              : filter === 'MY_BOOKS' && (
                <button type="button" className={room.boxButton} disabled={uploading} onClick={() => picker.current?.click()}>
                  <Upload size={22} aria-hidden="true" />{intl.formatMessage({ id: 'books.uploadBtn', defaultMessage: 'Upload Book' })}
                </button>
              )}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        variant="danger"
        title={intl.formatMessage({ id: 'books.deleteTitle', defaultMessage: 'Delete book' })}
        message={intl.formatMessage({ id: 'books.confirmDelete', defaultMessage: 'Are you sure you want to remove this book from your library?' })}
        confirmText={intl.formatMessage({ id: 'common.delete', defaultMessage: 'Delete' })}
      />
    </section>
  );
};

export default BooksCatalogPage;
