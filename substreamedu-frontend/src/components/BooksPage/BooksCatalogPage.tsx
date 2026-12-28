import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LibraryBig, Loader2, Search, SearchX, Upload, X } from 'lucide-react';
import { translateKnown } from '../../locales/knownMessages';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { useFileDrop } from '../shared/useFileDrop';
import { Button } from '../ui/button';
import { ConfirmModal } from '../ui/modal';
import { CURATED_BOOKS } from './data/curatedBooks';
import { BookFileError, readText } from './services/bookFile';
import { BookStorage } from './services/bookStorage';
import { parseEpubFile } from './services/epubParser';
import { parsePlainText } from './services/txtParser';
import { BookCaption } from './shelf/BookCaption';
import { BookShelf } from './shelf/BookShelf';
import { chooseBooks, filterOf, firstChoice, SHELF_FILTERS, ShelfFilter } from './shelf/shelf.logic';
import { Book, ReadingProgress } from './types/book.types';
import { bookLevelName } from './utils/bookLevelName';
import room from '../shared/RoomPage.module.css';
import styles from './shelf/Catalog.module.css';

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
  const [deleting, setDeleting] = useState(false);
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
  const preferred = useMemo(() => firstChoice(shown, progress), [shown, progress]);
  const chosen = shown.find(({ id }) => id === picked) ?? shown.find(({ id }) => id === preferred);
  const at = chosen ? shown.indexOf(chosen) : -1;

  const setFilter = (next: ShelfFilter) => {
    const query = new URLSearchParams(params);
    if (next === 'ALL') query.delete('level');
    else query.set('level', next);
    setParams(query);
    if (next === 'MY_BOOKS' && !own.length) setSearch('');
    setAdded(null);
    setError(null);
  };

  const upload = async (file: File | undefined) => {
    if (!file || uploading || removing || leaving) return;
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
    if (!removing || deleting) return;
    const { id } = removing;
    setDeleting(true);
    setError(null);
    try {
      await BookStorage.deleteCustomBook(id);
      setOwn(before => before.filter(book => book.id !== id));
    } catch {
      setError(intl.formatMessage({ id: 'shelf.deleteFailed', defaultMessage: 'Could not delete the book. Please try again.' }));
    } finally {
      setRemoving(null);
      setDeleting(false);
    }
  };

  const open = (id: string) => {
    if (leaving) return;
    setLeaving(true);
    leave.current = window.setTimeout(() => navigate(`/books/${id}`), prefersReducedMotion() ? 0 : LEAVE_MS);
  };

  const mine = filter === 'MY_BOOKS';
  const ownLabel = intl.formatMessage({ id: 'shelf.own', defaultMessage: 'My books' });
  const clearLabel = intl.formatMessage({ id: 'common.clearSearch', defaultMessage: 'Clear search query' });
  const clear = () => { setSearch(''); searchField.current?.focus(); };
  const otherMatches = !chosen && filter !== 'ALL' && search.trim() && chooseBooks(books, 'ALL', search).length > 0;
  const empty = mine && loaded && !own.length;
  const uploadLabel = intl.formatMessage({ id: 'books.uploadBtn', defaultMessage: 'Upload Book' });
  const addLabel = intl.formatMessage({ id: 'shelf.add', defaultMessage: 'Add a book' });
  const busyLabel = intl.formatMessage({ id: 'books.uploading', defaultMessage: 'Parsing and importing book...' });
  const local = intl.formatMessage({ id: 'shelf.local', defaultMessage: 'Your books and reading progress stay in this browser.' });

  return (
    <section className={`${room.page} ${room.split} ${styles.catalog}`} data-room="book" aria-labelledby="books-title">
      <div className={`${room.panel} ${styles.panel}`}>
        <div className={styles.heading}>
          <h1 id="books-title">{intl.formatMessage({ id: 'nav.Books', defaultMessage: 'Books' })}</h1>
          <button type="button" className={styles.own} aria-pressed={mine} onClick={() => setFilter(mine ? 'ALL' : 'MY_BOOKS')}>
            <LibraryBig size={20} aria-hidden="true" />{ownLabel}
            {own.length > 0 && <span>{own.length}</span>}
          </button>
        </div>
        <div className={styles.levels} role="group" aria-label={intl.formatMessage({ id: 'books.filterLabel', defaultMessage: 'Filter by level' })}>
          {SHELF_FILTERS.map(tab => tab !== 'MY_BOOKS' && (
            <button key={tab} type="button" aria-pressed={filter === tab} onClick={() => setFilter(tab)}
              title={tab === 'ALL' ? undefined : bookLevelName(intl, tab)}>
              {tab === 'ALL' ? intl.formatMessage({ id: 'shelf.all', defaultMessage: 'All' }) : tab}
            </button>
          ))}
        </div>
        {!empty && (
          <div className={`${room.field} ${styles.search}`} role="search">
            <Search size={21} aria-hidden="true" />
            <input
              ref={searchField}
              type="text"
              inputMode="search"
              aria-label={intl.formatMessage({ id: 'books.searchPlaceholder', defaultMessage: 'Search by title or author...' })}
              placeholder={intl.formatMessage({ id: 'shelf.find', defaultMessage: 'Title or author' })}
              value={search}
              onChange={event => { setAdded(null); setSearch(event.target.value); }}
              onKeyDown={event => { if (event.key === 'Escape' && !event.nativeEvent.isComposing) clear(); }}
              autoComplete="off"
              spellCheck="false"
            />
            {search && <button type="button" className={room.clear} onClick={clear} aria-label={clearLabel}>
              <X size={21} aria-hidden="true" />
            </button>}
          </div>
        )}
        {!empty && <Button type="button" variant="ghost" className={styles.add} disabled={uploading} aria-busy={uploading}
          onClick={() => picker.current?.click()} title={local} aria-label={uploading ? busyLabel : `${addLabel} (EPUB, TXT)`}>
          {uploading ? <Loader2 aria-hidden="true" /> : <Upload aria-hidden="true" />}
          <span>{uploading ? busyLabel : addLabel}</span>
          {!uploading && <span className={styles.formats}>EPUB · TXT</span>}
        </Button>}
        <input ref={picker} type="file" hidden accept=".epub,.txt" aria-label={uploadLabel}
          onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
        {error && <p className={room.alert} role="alert">{error}</p>}
      </div>

      {!loaded ? <div className={styles.message} role="status">
        <span className={room.wait}>{intl.formatMessage({ id: 'common.loading', defaultMessage: 'Loading…' })}</span>
      </div> : chosen ? (
        <BookShelf books={shown} progress={progress} chosen={chosen.id} onChoose={setPicked} onOpen={open} leaving={leaving} added={added}
          labelOf={book => (book.isCustom ? ownLabel : book.level)}>
          <BookCaption book={chosen} progress={progress[chosen.id]} at={at} total={shown.length}
            onStep={index => setPicked(shown[index].id)} onOpen={open} onRemove={setRemoving} />
        </BookShelf>
      ) : (
        <div className={`${room.message} ${styles.message}`} role="status">
          {empty ? (
            <>
              <div className={styles.bookends} aria-hidden="true"><i /><i /><i /></div>
              <h2>{intl.formatMessage({ id: 'shelf.empty', defaultMessage: 'Your shelf is empty' })}</h2>
              <p>{intl.formatMessage({ id: 'shelf.noOwn', defaultMessage: 'Put your first book here: an EPUB or TXT file.' })}</p>
              <Button variant="ghost" type="button" className={styles.read} aria-busy={uploading} disabled={uploading} onClick={() => picker.current?.click()}>
                <Upload aria-hidden="true" />{uploading ? busyLabel : uploadLabel}
              </Button>
              <p className={styles.local}>{local}</p>
            </>
          ) : (
            <>
              <SearchX size={52} strokeWidth={1.6} aria-hidden="true" />
              <h2>{search.trim()
                ? intl.formatMessage({ id: 'books.emptySearch', defaultMessage: 'No titles or authors match your query.' })
                : intl.formatMessage({ id: 'books.emptyFilter', defaultMessage: 'No books available in this level.' })}</h2>
              {otherMatches ? (
                <button type="button" className={room.boxButton} onClick={() => setFilter('ALL')}>
                  {intl.formatMessage({ id: 'shelf.searchAll', defaultMessage: 'Search all books' })}
                </button>
              ) : <button type="button" className={room.boxButton} onClick={clear}>{clearLabel}</button>}
            </>
          )}
        </div>
      )}
      {dragging && !uploading && <div className={styles.drop} role="status">
        <Upload aria-hidden="true" />{intl.formatMessage({ id: 'shelf.drop', defaultMessage: 'Drop an EPUB or TXT file here' })}
      </div>}

      <ConfirmModal
        isOpen={Boolean(removing)}
        isLoading={deleting}
        onClose={() => { if (!deleting) setRemoving(null); }}
        onConfirm={remove}
        variant="danger"
        title={intl.formatMessage({ id: 'books.deleteTitle', defaultMessage: 'Delete book' })}
        message={<><strong className={styles.filename} dir="auto">{removing?.title}</strong>
          {intl.formatMessage({ id: 'books.confirmDelete', defaultMessage: 'Are you sure you want to remove this book from your library?' })}</>}
        confirmText={intl.formatMessage({ id: 'common.delete', defaultMessage: 'Delete' })}
      />
    </section>
  );
};

export default BooksCatalogPage;
