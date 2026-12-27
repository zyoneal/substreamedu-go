import React, { FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { useStudioCopy } from '../../../locales/lessonStudio';
import { useTeacherCopy } from '../../../locales/teacher';
import base from '../../GroupsPage/GroupsPage.module.css';
import { QuestionEditor } from '../QuestionEditor';
import { Book } from './Book';
import { lessonSize, thickness } from './lessonRoom.logic';
import { LevelField } from './LevelField';
import type { useLessonDraft } from './useLessonDraft';
import styles from './LessonRoom.module.css';

interface Props {
  draft: ReturnType<typeof useLessonDraft>;
  onPreview: () => void;
  onCancel: () => void;
}

/** The lesson is changed beside its own book: the title and the thickness follow at once. */
export function LessonEditor({ draft, onPreview, onCancel }: Props) {
  const t = useTeacherCopy();
  const studio = useStudioCopy();
  const { lesson, fields, result, saving, error, checks, change } = draft;
  if (!lesson || !fields || !result) return null;
  const { vocabulary, questions } = fields;
  const submit = (event: FormEvent) => { event.preventDefault(); void draft.save(); };
  const setWord = (index: number, part: Partial<typeof vocabulary[number]>) =>
    change({ vocabulary: vocabulary.map((item, place) => (place === index ? { ...item, ...part } : item)) });
  const disputed = questions.flatMap((question, index) => (checks.needsReview(question) ? [index + 1] : []));
  return <>
    <div className={base.panel}>
      <h1 id="lessons-title" className={styles.smallTitle}>{t.edit}</h1>
      <div className={`${styles.pile} ${styles.beside}`} aria-hidden="true">
        <Book title={fields.title.trim() || t.title} note={fields.level} thick={thickness(lessonSize(result.content))} marked={lesson.assigned} />
      </div>
      {lesson.assigned && <p className={styles.after}>{t.preserved}</p>}
      {!saving && disputed.length > 0 && <p role="alert" className={base.alert}>{studio.reviewBlocked.replace('{numbers}', disputed.join(', '))}</p>}
      {error && <p role="alert" className={base.alert}>{error}</p>}
      <div className={base.actions}>
        <button type="submit" form="edit-lesson" className={base.boxButton} disabled={saving || Boolean(checks.pending)}>
          {saving && checks.pending ? studio.checking : lesson.assigned ? t.version : lesson.id ? t.save : t.saveNew}
        </button>
        <button type="button" className={base.textButton} disabled={saving} onClick={onPreview}>{t.preview}</button>
        <button type="button" className={base.textButton} disabled={saving} onClick={onCancel}>{t.cancel}</button>
      </div>
    </div>

    <form id="edit-lesson" className={`${base.create} ${styles.editor}`} onSubmit={submit} noValidate>
      <fieldset className={styles.bare} disabled={saving}>
        <label htmlFor="edit-title">{t.title}</label>
        <div className={base.field}>
          <input id="edit-title" value={fields.title} autoComplete="off" onChange={event => change({ title: event.target.value })} />
        </div>
        <LevelField name="edit-level" value={fields.level} onChange={level => change({ level })} />
        <label htmlFor="edit-summary">{t.summary}</label>
        <div className={base.field}>
          <textarea id="edit-summary" rows={3} value={fields.summary} onChange={event => change({ summary: event.target.value })} />
        </div>

        <h2>{t.vocabulary} <small>{vocabulary.length}</small></h2>
        <ul className={styles.words}>
          {vocabulary.map((item, index) => (
            <li key={index} className={styles.brick}>
              <input aria-label={`${t.term} ${index + 1}`} placeholder={t.term} value={item.word} onChange={event => setWord(index, { word: event.target.value })} />
              <input aria-label={`${t.definition} ${index + 1}`} placeholder={t.definition} value={item.definition} onChange={event => setWord(index, { definition: event.target.value })} />
              <button type="button" className={styles.icon} aria-label={`${t.removeWord} ${item.word}`.trim()}
                onClick={() => change({ vocabulary: vocabulary.filter((_, place) => place !== index) })}><X size={20} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
        <button type="button" className={base.textButton}
          onClick={() => change({ vocabulary: [...vocabulary, { word: '', definition: '', context: '', timestamp_sec: 0, cefr: fields.level }] })}>
          <Plus size={20} aria-hidden="true" />{t.word}
        </button>

        <h2>{t.questions} <small>{questions.length}</small></h2>
        {questions.length > 0 && <>
          <label htmlFor="review-source">{t.reviewSource}</label>
          <div className={base.field}>
            <textarea id="review-source" rows={4} value={fields.source} onChange={event => change({ source: event.target.value })} />
          </div>
          {!error && <p className={base.privacy}>{t.reviewHelp}</p>}
        </>}
        <div className={styles.questions}>
          <QuestionEditor questions={questions} onChange={next => change({ questions: next })}
            actions={(question, index) => checks.actions(question, questions,
              replacement => change({ questions: questions.map((item, place) => (place === index ? replacement : item)) }),
              saving || !fields.source.trim())} />
        </div>

        <h2>{studio.speaking}</h2>
        <div className={base.field}>
          <textarea aria-label={t.speaking} placeholder={t.speaking} rows={4} value={fields.speaking.join('\n')}
            onChange={event => change({ speaking: event.target.value.split('\n') })} />
        </div>
        <label htmlFor="edit-homework">{t.homework}</label>
        <div className={base.field}>
          <textarea id="edit-homework" rows={3} value={fields.homework} onChange={event => change({ homework: event.target.value })} />
        </div>
      </fieldset>
    </form>
  </>;
}
