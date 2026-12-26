import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUp, RotateCw, Trash2, Upload, X } from 'lucide-react';
import { AuthService } from '../../services/AuthService';
import { SubtitleService } from '../../services/SubtitleService';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { useFileDrop } from '../shared/useFileDrop';
import { ConfirmModal } from '../ui/modal';
import { SubtitleReel } from './reel/SubtitleReel';
import room from '../shared/RoomPage.module.css';
import styles from './reel/SubtitleReel.module.css';

interface SubtitleDto {
  name: string;
}

/** The drum rolls to the visitor, then the file is opened. */
const LEAVE_MS = 420;
const LONGEST_NAME = 50;

/** Subtitle files as the sides of a drum (Spec 214, DESIGN.md §12). */
const SubtitlesPage: React.FC = () => {
  usePixzenTheme();
  useRoomHeader('city');
  const intl = useIntl();
  const navigate = useNavigate();
  const [subtitles, setSubtitles] = useState<SubtitleDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const leave = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const files = AuthService.getUserEmail() ? await SubtitleService.fetchAllSubtitles() : [];
      setSubtitles(Array.isArray(files) ? files : []);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => window.clearTimeout(leave.current);
  }, [load]);

  const whyNot = (name: string) => {
    if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
      return intl.formatMessage({ id: 'subs.badName', defaultMessage: 'Invalid file name. Please use alphanumeric characters, dots, and underscores only.' });
    }
    if (name.length > LONGEST_NAME) {
      return intl.formatMessage({ id: 'subs.longName', defaultMessage: 'File name is too long. Please use a shorter name (less than 50 characters).' });
    }
    return '';
  };

  const busy = loading || uploading || deleting;

  const upload = async (file: File | undefined) => {
    if (!file || busy) return;
    const reason = whyNot(file.name);
    setError(reason);
    if (reason) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      await SubtitleService.uploadSubtitles(form);
      setSearch('');
      setPicked(file.name);
      await load();
    } catch {
      setError(intl.formatMessage({ id: 'subs.uploadFailed', defaultMessage: 'Failed to upload subtitles. Please try again.' }));
    } finally {
      setUploading(false);
    }
  };
  const dragging = useFileDrop(upload);

  const query = search.trim().toLowerCase();
  const names = subtitles.map(({ name }) => name).filter(name => name.toLowerCase().includes(query));
  const at = Math.max(0, names.indexOf(picked ?? ''));
  const chosen = names[at];

  const remove = async () => {
    const name = removing;
    setRemoving(null);
    if (!name || busy) return;
    setDeleting(true);
    setError('');
    try {
      await SubtitleService.deleteSubtitlesByName(name);
      setPicked(names[at + 1] ?? names[at - 1] ?? null);
      setSubtitles(before => before.filter(file => file.name !== name));
    } catch {
      setError(intl.formatMessage({ id: 'subs.deleteFailed', defaultMessage: 'Could not delete subtitles. Please try again.' }));
    } finally {
      setDeleting(false);
    }
  };

  const address = `/subtitles/${encodeURIComponent(chosen ?? '')}`;
  const open = () => {
    if (leaving) return;
    setLeaving(true);
    leave.current = window.setTimeout(() => navigate(address), prefersReducedMotion() ? 0 : LEAVE_MS);
  };

  const uploadLabel = intl.formatMessage({ id: 'uploadSubtitles', defaultMessage: 'Upload subtitles' });
  const searchLabel = intl.formatMessage({ id: 'searchSubtitle', defaultMessage: 'Search subtitle by name' });
  const none = !loading && !failed && subtitles.length === 0;
  const empty = intl.formatMessage({ id: 'subs.empty', defaultMessage: 'No subtitles yet' });
  const uploadButton = (
    <button type="button" className={none ? room.boxButton : room.textButton} disabled={busy} aria-busy={uploading} onClick={() => picker.current?.click()}>
      <Upload size={none ? 24 : 20} aria-hidden="true" />{uploadLabel}
    </button>
  );

  return (
    <section className={`${room.page} ${room.split}`} data-room="city" aria-labelledby="subtitles-title">
      <div className={room.panel}>
        <h1 id="subtitles-title">{intl.formatMessage({ id: 'nav.Subtitles', defaultMessage: 'Subtitles' })}</h1>
        {none && <p className={room.lead}>{intl.formatMessage({ id: 'subs.emptyHint', defaultMessage: 'Upload your first subtitle file (.srt or .vtt) to begin reading and translating.' })}</p>}
        {subtitles.length > 0 && (
          <div className={room.field} role="search">
            <input ref={searchField} type="text" inputMode="search" aria-label={searchLabel} placeholder={searchLabel} value={search}
              onChange={event => setSearch(event.target.value)} autoComplete="off" spellCheck="false" />
            {search && (
              <button type="button" className={room.clear} onClick={() => { setSearch(''); searchField.current?.focus(); }}
                aria-label={intl.formatMessage({ id: 'common.clearSearch', defaultMessage: 'Clear search query' })}>
                <X size={22} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        <div className={room.actions}>
          {uploadButton}
          {/* Stands still: what is written on the turning drum is out of sight half of the time. */}
          <span role="status">
            {uploading ? <strong>{intl.formatMessage({ id: 'reel.sending', defaultMessage: 'Sending the file…' })}</strong>
              : loading ? <strong className={room.wait}>{intl.formatMessage({ id: 'subs.loading', defaultMessage: 'Loading subtitles...' })}</strong>
              : names.length > 0 && intl.formatMessage({ id: 'subs.fileCount', defaultMessage: '{count, plural, one {# file} other {# files}}' }, { count: names.length })}
          </span>
          <input ref={picker} type="file" hidden accept=".srt,.vtt" aria-label={uploadLabel} disabled={busy}
            onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
        </div>
        {error && <p className={room.alert} role="alert">{error}</p>}
      </div>

      {(failed && !uploading) || (subtitles.length > 0 && !chosen && !uploading) ? (
        <div className={`${styles.view} ${styles.notice}`}>
          {failed ? (
            <div className={room.message} role="alert">
              <h2>{intl.formatMessage({ id: 'subs.listFailed', defaultMessage: 'Failed to load subtitles. Please try again later.' })}</h2>
              <button type="button" className={room.boxButton} onClick={load}>
                <RotateCw size={22} aria-hidden="true" />{intl.formatMessage({ id: 'reel.retry', defaultMessage: 'Load again' })}
              </button>
            </div>
          ) : (
            <div className={room.message} role="status">
              <h2>{intl.formatMessage({ id: 'subs.noResults', defaultMessage: 'No results for “{query}”' }, { query: search.trim() })}</h2>
              <button type="button" className={room.boxButton} onClick={() => { setSearch(''); searchField.current?.focus(); }}>
                {intl.formatMessage({ id: 'common.clearSearch', defaultMessage: 'Clear search query' })}
              </button>
            </div>
          )}
        </div>
      ) : (
        <SubtitleReel names={names} chosen={at} onChoose={next => setPicked(names[next])} onOpen={open} busy={busy} waiting={dragging} leaving={leaving}
          blank={none && !uploading && <p style={{ '--name': empty.length } as React.CSSProperties}>{empty}</p>}>
          <div className={styles.controls}>
            {chosen && (
              <>
                <Link to={address} className={room.boxButton} onClick={event => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  open();
                }}>
                  {intl.formatMessage({ id: 'books.read', defaultMessage: 'Read' })}
                  <ArrowRight size={24} aria-hidden="true" />
                </Link>
                {names.length > 1 && (
                  <span className={room.steps}>
                    <button type="button" disabled={at === 0} onClick={() => setPicked(names[at - 1])} aria-label={intl.formatMessage({ id: 'reel.previous', defaultMessage: 'Previous file' })}><ArrowUp size={24} aria-hidden="true" /></button>
                    <span>{at + 1} / {names.length}</span>
                    <button type="button" disabled={at === names.length - 1} onClick={() => setPicked(names[at + 1])} aria-label={intl.formatMessage({ id: 'reel.next', defaultMessage: 'Next file' })}><ArrowDown size={24} aria-hidden="true" /></button>
                  </span>
                )}
                <button type="button" className={room.textButton} disabled={busy} onClick={() => setRemoving(chosen)}
                  aria-label={intl.formatMessage({ id: 'subs.delete', defaultMessage: 'Delete {name}' }, { name: chosen })}>
                  <Trash2 size={18} aria-hidden="true" />{intl.formatMessage({ id: 'common.delete', defaultMessage: 'Delete' })}
                </button>
              </>
            )}
          </div>
        </SubtitleReel>
      )}

      <ConfirmModal
        isOpen={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        variant="danger"
        title={intl.formatMessage({ id: 'reel.deleteTitle', defaultMessage: 'Delete subtitles' })}
        message={intl.formatMessage({ id: 'reel.confirmDelete', defaultMessage: 'The file {name} will be deleted. The words you saved from it stay in the dictionary.' }, { name: removing ?? '' })}
        confirmText={intl.formatMessage({ id: 'common.delete', defaultMessage: 'Delete' })}
      />
    </section>
  );
};

export default SubtitlesPage;
