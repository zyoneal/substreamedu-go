import React, { FormEvent, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Plus, Trash2, X } from 'lucide-react';
import { translateKnown } from '../../../locales/knownMessages';
import type { CreateWordSetPayload, WordSet, WordSetItem } from '../../../services/GroupService';
import base from '../GroupsPage.module.css';
import { parseWordLines, wordKey } from './classroom.logic';
import { useMyLessons } from './useMyLessons';
import styles from './Classroom.module.css';

export interface OwnWord {
  readonly id: number;
  readonly resourceName: string;
}

interface Props {
  sets: readonly WordSet[];
  isTeacher: boolean;
  /** The words of the class that are in the dictionary of the visitor, by `wordKey`. */
  own: Readonly<Record<string, OwnWord>>;
  onAdd: (set: WordSet, item: WordSetItem) => Promise<void>;
  onRemove: (word: OwnWord) => Promise<void>;
  /** Says what has happened. */
  onAdopt: (set: WordSet) => Promise<string>;
  onDelete: (set: WordSet) => void;
  onPublish: (payload: CreateWordSetPayload) => Promise<void>;
}

const EMPTY = { from: 'manual' as 'manual' | 'lesson', title: '', lessonId: '', text: '' };
/** As many bricks of a new set are shown while it is being written. */
const PREVIEW = 60;

/** The words of the class are a wall of bricks: a pressed one turns yellow and is in your own dictionary. */
export function WordWall({ sets, isTeacher, own, onAdd, onRemove, onAdopt, onDelete, onPublish }: Props) {
  const intl = useIntl();
  const [draft, setDraft] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  /** The form gives the focus back to the button that opened it. */
  const closed = useRef(false);
  const close = () => { closed.current = true; setDraft(null); };
  const wall = useRef<HTMLDivElement>(null);
  const { lessons, loading } = useMyLessons(Boolean(draft));
  const written = draft?.from === 'manual' ? parseWordLines(draft.text) : [];

  const act = async (id: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(id);
    try {
      await action();
    } catch {
      setNotes(all => ({ ...all, [id.split(' ')[0]]: intl.formatMessage({ id: 'class.wordFailed', defaultMessage: 'It did not work. Please try again.' }) }));
    } finally {
      setBusy(null);
      // The pressed button is gone: the focus stays at its word.
      window.requestAnimationFrame(() => {
        if (document.activeElement === document.body) Array.from(wall.current?.querySelectorAll<HTMLElement>('[data-word]') ?? []).find(({ dataset }) => dataset.word === id)?.focus();
      });
    }
  };

  const publish = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft || busy) return;
    const lessonId = draft.lessonId || lessons[0]?.id;
    if (draft.from === 'lesson' ? !lessonId : !written.length) {
      setError(draft.from === 'lesson'
        ? intl.formatMessage({ id: 'group.wordSetNoLesson', defaultMessage: 'Select a saved lesson.' })
        : intl.formatMessage({ id: 'group.wordSetNoWords', defaultMessage: 'Enter at least one word (e.g. {example}).' }, { example: 'resilient - стійкий' }));
      return;
    }
    setBusy('new');
    setError(null);
    try {
      const title = draft.title.trim();
      await onPublish(draft.from === 'lesson' ? { title: title || undefined, sourceLessonId: lessonId } : { title: title || 'Class vocabulary', items: written });
      close();
    } catch (reason) {
      const message = (reason as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(translateKnown(intl, message || intl.formatMessage({ id: 'group.wordSetFailed', defaultMessage: 'Could not create word set.' })));
    } finally {
      setBusy(null);
    }
  };

  const change = (part: Partial<typeof EMPTY>) => { setDraft(value => value && { ...value, ...part }); setError(null); };
  return (
    <section className={styles.section} aria-labelledby="class-words">
      <div className={styles.aside}>
        <h2 id="class-words">{intl.formatMessage({ id: 'class.words', defaultMessage: 'Words of the class' })}</h2>
        {!draft ? <>
          {sets.length > 0 && <p>{intl.formatMessage({ id: 'class.wordsHint', defaultMessage: 'Press a word to add it to your dictionary. The yellow ones are already there.' })}</p>}
          {isTeacher && (
            <button type="button" className={`${base.boxButton} ${styles.add}`} autoFocus={closed.current} onClick={() => { setDraft(EMPTY); setError(null); }}>
              <Plus size={24} aria-hidden="true" />
              {intl.formatMessage({ id: 'group.addWordSet', defaultMessage: 'Add word set' })}
            </button>
          )}
        </> : (
          <form className={`${base.create} ${styles.form}`} onSubmit={publish} noValidate
            onKeyDown={event => { if (event.key === 'Escape' && !busy && !event.nativeEvent.isComposing) close(); }}>
            <div className={base.tabs} role="group" aria-label={intl.formatMessage({ id: 'group.wordSetSource', defaultMessage: 'Word set source' })}>
              <button type="button" aria-pressed={draft.from === 'manual'} onClick={() => change({ from: 'manual' })}>{intl.formatMessage({ id: 'group.sourceManual', defaultMessage: 'Manual list' })}</button>
              <button type="button" aria-pressed={draft.from === 'lesson'} onClick={() => change({ from: 'lesson' })}>{intl.formatMessage({ id: 'group.sourceLesson', defaultMessage: 'From saved lesson' })}</button>
            </div>
            {draft.from === 'manual' ? <>
              <label htmlFor="ws-lines">{intl.formatMessage({ id: 'group.wordLines', defaultMessage: 'Words (one per line: word - translation)' })}</label>
              <div className={base.field} data-invalid={Boolean(error)}>
                <textarea id="ws-lines" autoFocus rows={5} value={draft.text} placeholder={'resilient - стійкий\ntake off - злітати'}
                  aria-invalid={Boolean(error)} aria-describedby={error ? 'ws-error' : undefined} onChange={event => change({ text: event.target.value })} />
              </div>
            </> : loading ? <p role="status">{intl.formatMessage({ id: 'common.loading', defaultMessage: 'Loading…' })}</p> : lessons.length ? <>
              <label htmlFor="ws-lesson">{intl.formatMessage({ id: 'group.sourceLessonLabel', defaultMessage: 'Source lesson' })}</label>
              <div className={base.field}>
                <select id="ws-lesson" value={draft.lessonId || lessons[0].id} onChange={event => change({ lessonId: event.target.value })}>
                  {lessons.map(({ id, title, target_level }) => <option key={id} value={id}>[{target_level || 'B1'}] {title}</option>)}
                </select>
              </div>
            </> : <p>{intl.formatMessage({ id: 'group.noLessonsManual', defaultMessage: 'No saved lessons found. Save a lesson in Video Player first or use Manual list.' })}</p>}
            <label htmlFor="ws-title">{intl.formatMessage({ id: 'group.wordSetTitle', defaultMessage: 'Set title' })}</label>
            <div className={base.field}>
              <input id="ws-title" value={draft.title} autoComplete="off" onChange={event => change({ title: event.target.value })}
                placeholder={draft.from === 'lesson'
                  ? intl.formatMessage({ id: 'group.wordSetTitleLesson', defaultMessage: 'Optional (defaults to lesson title)' })
                  : intl.formatMessage({ id: 'group.wordSetTitleManual', defaultMessage: 'e.g. Unit 3 — Phrasal Verbs' })} />
            </div>
            {error && <p id="ws-error" role="alert" className={base.alert}>{error}</p>}
            <div className={base.actions}>
              <button type="submit" className={base.boxButton} disabled={Boolean(busy)}>
                {busy === 'new' ? intl.formatMessage({ id: 'group.publishing', defaultMessage: 'Publishing...' }) : intl.formatMessage({ id: 'group.publish', defaultMessage: 'Publish word set' })}
              </button>
              <button type="button" className={base.textButton} onClick={close} disabled={Boolean(busy)}>{intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}</button>
            </div>
          </form>
        )}
      </div>

      <div className={styles.sets} ref={wall}>
        {written.length > 0 && (
          <div aria-hidden="true">
            <h3 className={styles.setName}>{draft?.title.trim() || translateKnown(intl, 'Class vocabulary')}</h3>
            <ul className={styles.wall}>
              {written.slice(0, PREVIEW).map(({ text, translation }, index) => (
                <li key={index} className={styles.brick}><span className={styles.brickText}><b>{text}</b>{translation && <span>{translation}</span>}</span></li>
              ))}
            </ul>
          </div>
        )}
        {sets.map(set => {
          const title = translateKnown(intl, set.title);
          return (
            <article key={set.id}>
              <div className={styles.line}>
                <h3 className={styles.setName}>{title}</h3>
                <span>{intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: set.items.length })}</span>
                {isTeacher ? (
                  <button type="button" className={styles.icon} onClick={() => onDelete(set)}
                    aria-label={intl.formatMessage({ id: 'group.deleteNamed', defaultMessage: 'Delete {title}' }, { title })}>
                    <Trash2 size={20} aria-hidden="true" />
                  </button>
                ) : set.items.some(({ text }) => !own[wordKey(text)]) && (
                  <button type="button" className={base.textButton} disabled={Boolean(busy)}
                    onClick={() => act(`${set.id} all`, async () => { const note = await onAdopt(set); setNotes(all => ({ ...all, [set.id]: note })); })}>
                    {busy === `${set.id} all` ? intl.formatMessage({ id: 'group.adding', defaultMessage: 'Adding...' }) : intl.formatMessage({ id: 'class.addAll', defaultMessage: 'Add all to my dictionary' })}
                  </button>
                )}
              </div>
              <p role="status" className={styles.note}>{notes[set.id]}</p>
              <ul className={styles.wall}>
                {set.items.map(item => {
                  const mine = own[wordKey(item.text)];
                  const id = `${set.id} ${item.id}`;
                  const meaning = item.translation || item.definition;
                  const body = <>
                    <b>{item.text}</b>
                    {meaning && <span>{meaning}</span>}
                    {isTeacher && Boolean(item.adoptedCount || item.strugglingCount) && (
                      <small>
                        {[
                          intl.formatMessage({ id: 'group.wordStats', defaultMessage: '{saved} saved · {mastered} mastered' }, { saved: item.adoptedCount ?? 0, mastered: item.masteredCount ?? 0 }),
                          ...(item.strugglingCount ? [intl.formatMessage({ id: 'group.hard', defaultMessage: 'Hard ({count})' }, { count: item.strugglingCount })] : []),
                        ].join(' · ')}
                      </small>
                    )}
                  </>;
                  return (
                    <li key={item.id} className={styles.brick} data-word={id} tabIndex={-1} data-mine={Boolean(mine)} data-busy={busy === id}>
                      {mine ? <>
                        <span className={styles.brickText}>{body}</span>
                        <button type="button" className={styles.remove} disabled={Boolean(busy)} onClick={() => act(id, () => onRemove(mine))}
                          aria-label={intl.formatMessage({ id: 'group.removeWord', defaultMessage: 'Remove {word} from your dictionary' }, { word: item.text })}>
                          <X size={16} aria-hidden="true" />
                        </button>
                      </> : (
                        <button type="button" className={styles.brickText} onClick={() => act(id, () => onAdd(set, item))}
                          data-tip={intl.formatMessage({ id: 'group.addWord', defaultMessage: 'Add {word} to your FSRS deck' }, { word: item.text })}>
                          {body}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
        {!sets.length && !written.length && (
          <p className={styles.none}>{isTeacher
            ? intl.formatMessage({ id: 'group.noWordSetsTeacher', defaultMessage: 'Extract vocabulary from any saved lesson or paste a list of words for your class.' })
            : intl.formatMessage({ id: 'group.noWordSetsStudent', defaultMessage: 'Your teacher has not published any vocabulary sets yet.' })}</p>
        )}
      </div>
    </section>
  );
}
