import React, { FormEvent } from 'react';
import { useIntl } from 'react-intl';
import { useTeacherCopy } from '../../../locales/teacher';
import { CEFR_LEVELS } from '../../GroupsPage/classes.logic';
import base from '../../GroupsPage/GroupsPage.module.css';
import { Book } from './Book';
import { thickness } from './lessonRoom.logic';
import styles from './LessonRoom.module.css';

export const LESSON_TEMPLATES = [
  { id: 'article', name: 'article', label: 'Article / Text', focus: 'Reading comprehension, key vocabulary, and discussion questions' },
  { id: 'song', name: 'song', label: 'Song lyrics', focus: 'Idioms, colloquial expressions, and gap-fill listening practice' },
  { id: 'speaking', name: 'speakingClub', label: 'Speaking club', focus: 'Debate prompts, functional phrases, and real-world opinion expressions' },
  { id: 'trailer', name: 'trailer', label: 'Dialogue / Clip', focus: 'Spoken idioms, natural phrasing, and situational grammar' },
] as const;

export interface LessonSource {
  readonly title: string;
  readonly level: string;
  readonly template: typeof LESSON_TEMPLATES[number]['id'];
  readonly text: string;
}

interface Props {
  value: LessonSource;
  onChange: (value: LessonSource) => void;
  onSubmit: () => void;
  onCancel: () => void;
  busy: boolean;
  error: string | null;
}

/** The book of a new lesson grows while its text is pasted. */
export function NewLesson({ value, onChange, onSubmit, onCancel, busy, error }: Props) {
  const intl = useIntl();
  const t = useTeacherCopy();
  const change = (part: Partial<LessonSource>) => onChange({ ...value, ...part });
  const submit = (event: FormEvent) => { event.preventDefault(); if (!busy) onSubmit(); };
  const template = LESSON_TEMPLATES.find(({ id }) => id === value.template) ?? LESSON_TEMPLATES[0];
  return <>
    <div className={`${base.panel} ${styles.tall}`}>
      <h1 id="lessons-title" className={styles.smallTitle}>{t.newLesson}</h1>
      <form className={`${base.create} ${styles.form}`} onSubmit={submit} noValidate>
        <fieldset className={styles.bare} disabled={busy}>
          <label htmlFor="gen-text">{t.source}</label>
          <div className={base.field} data-invalid={Boolean(error)}>
            <textarea id="gen-text" autoFocus rows={7} value={value.text} placeholder={t.minimum} aria-invalid={Boolean(error)}
              aria-describedby={error ? 'gen-error' : undefined} onChange={event => change({ text: event.target.value })} />
          </div>
          <div className={base.tabs} role="group" aria-label={t.template}>
            {LESSON_TEMPLATES.map(({ id, name }) => (
              <button key={id} type="button" aria-pressed={value.template === id} onClick={() => change({ template: id })}>{t[name]}</button>
            ))}
          </div>
          <LevelField name="gen-level" value={value.level} onChange={level => change({ level })} />
          <label htmlFor="gen-title">{t.optional}</label>
          <div className={base.field}>
            <input id="gen-title" value={value.title} autoComplete="off" onChange={event => change({ title: event.target.value })} />
          </div>
        </fieldset>
        {error && <p id="gen-error" role="alert" className={base.alert}>{error}</p>}
        <div className={base.actions}>
          <button type="submit" className={base.boxButton} disabled={busy}>{busy ? t.working : t.generate}</button>
          <button type="button" className={base.textButton} disabled={busy} onClick={onCancel}>{t.cancel}</button>
        </div>
      </form>
    </div>
    <div className={`${styles.view} ${styles.lonely}`} aria-hidden="true">
      <div className={styles.pile} data-busy={busy}>
        <Book title={value.title.trim() || t[template.name]} note={value.level} thick={thickness(value.text.trim().length, 0.02)} out={busy} />
      </div>
      <p className={styles.hint}>{intl.formatMessage({ id: 'lesson.grows', defaultMessage: 'The longer the text, the thicker the lesson.' })}</p>
    </div>
  </>;
}

export function LevelField({ name, value, onChange }: { name: string; value: string; onChange: (level: string) => void }) {
  const t = useTeacherCopy();
  return (
    <fieldset className={base.levels}>
      <legend>{t.level}</legend>
      {CEFR_LEVELS.map(level => (
        <label key={level}>
          <input type="radio" name={name} value={level} checked={value === level} onChange={() => onChange(level)} />
          <span>{level}</span>
        </label>
      ))}
    </fieldset>
  );
}
