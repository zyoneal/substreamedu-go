import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus, Search } from 'lucide-react';
import { LessonResponse, LessonService } from '../../services/LessonService';
import { useTeacherCopy } from '../../locales/teacher';
import { CEFR_LEVELS } from '../GroupsPage/classes.logic';
import base from '../GroupsPage/GroupsPage.module.css';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { ConfirmModal } from '../ui';
import { Book } from './room/Book';
import { LessonEditor } from './room/LessonEditor';
import { findLessons, thickness } from './room/lessonRoom.logic';
import { LessonShelf } from './room/LessonShelf';
import { LessonSource, LESSON_TEMPLATES, NewLesson } from './room/NewLesson';
import { useLessonDraft } from './room/useLessonDraft';
import { useRoomView } from './room/useRoomView';
import { StudentLessonView } from './StudentLessonPage';
import { TeacherAssignments, TeacherPanel } from './TeacherAssignments';
import { useUnsavedWarning } from './useTeacherDrafts';
import styles from './room/LessonRoom.module.css';

const BLANK: LessonSource = { title: '', level: 'B1', template: 'article', text: '' };

/** The teacher workspace: lessons are books, a lesson is given to a class in the room of the classes (Spec 209, DESIGN.md §12). */
const LessonLibraryPage: React.FC = () => {
  usePixzenTheme();
  const intl = useIntl();
  const t = useTeacherCopy();
  const { view, go, close, leave, asking, stay, work } = useRoomView();

  const [lessons, setLessons] = useState<LessonResponse[]>([]);
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('ALL');
  /** Until a book is pressed, the first one stands. */
  const [chosen, setChosen] = useState<string | null>();
  const [notice, setNotice] = useState('');
  const [duplicating, setDuplicating] = useState(false);

  const [panel, setPanel] = useState<TeacherPanel | null>(null);
  const [source, setSource] = useState(BLANK);
  const [generating, setGenerating] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);

  const [toDelete, setToDelete] = useState<LessonResponse | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setStatus('loading');
    try {
      setLessons(await LessonService.getMyLessons());
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const draft = useLessonDraft(async preserved => {
    setNotice(preserved ? t.preserved : '');
    setQuery('');
    setLevel('ALL');
    setChosen(undefined);
    leave();
    draft.close();
    await load();
  });

  const inClass = Boolean(panel) && (view === 'assign' || view === 'results');
  useRoomHeader(inClass ? 'class' : 'lesson');

  const [panelWork, setPanelWork] = useState({ dirty: false, busy: false });
  const editing = view === 'edit' || view === 'preview';
  // While the student preview is open, "Back" returns to the draft and loses nothing.
  work.current = view === 'new' ? { dirty: Boolean(source.text.trim()), busy: generating }
    : view === 'edit' ? { dirty: draft.changed, busy: draft.saving }
      : inClass ? panelWork : { dirty: false, busy: false };
  useUnsavedWarning(editing ? draft.changed : view === 'new' ? Boolean(source.text.trim()) : inClass && panelWork.dirty);

  const generate = async () => {
    const text = source.text.trim();
    if (text.length < 40) {
      setSourceError(t.minimum);
      return;
    }
    setGenerating(true);
    setSourceError(null);
    try {
      const template = LESSON_TEMPLATES.find(({ id }) => id === source.template) ?? LESSON_TEMPLATES[0];
      const title = source.title.trim() || `${t[template.name]} (${source.level})`;
      const plan = await LessonService.generateLesson({
        title, language: 'English', target_level: source.level, media_source: template.label, transcript: text, custom_focus: template.focus,
      });
      draft.open({
        id: '', share_token: '', created_at: '', updated_at: '', title: plan.title || title,
        target_level: source.level, media_source: t[template.name], youtube_id: '', content: plan,
      }, text);
      setSource(BLANK);
      go('edit', true);
    } catch {
      setSourceError(t.notGenerated);
    } finally {
      setGenerating(false);
    }
  };

  const edit = (lesson: LessonResponse) => { setNotice(''); draft.open(lesson); go('edit'); };
  const show = (next: TeacherPanel) => { setNotice(''); setPanelWork({ dirty: false, busy: false }); setPanel(next); go(next.mode); };

  const duplicate = async (lesson: LessonResponse) => {
    if (duplicating) return;
    const title = `${lesson.title} (${t.copy})`;
    if (lesson.content.comprehension_questions?.length) {
      edit({ ...lesson, id: '', assigned: false, share_token: '', title });
      return;
    }
    setDuplicating(true);
    setNotice('');
    try {
      const copy = await LessonService.saveLesson({
        title, target_level: lesson.target_level || 'B1', media_source: lesson.media_source, youtube_id: lesson.youtube_id, content: { ...lesson.content, title },
      });
      setChosen(copy?.id);
      await load(true);
    } catch {
      setNotice(t.failure);
    } finally {
      setDuplicating(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setNotice('');
    try {
      await LessonService.deleteLesson(toDelete.id);
      setChosen(undefined);
      await load(true);
    } catch {
      setNotice(t.failure);
    } finally {
      setToDelete(null);
      setDeleting(false);
    }
  };

  const shown = useMemo(() => findLessons(lessons, query, level), [lessons, query, level]);
  const opened = shown.some(({ id }) => id === chosen) ? chosen ?? null : chosen === null ? null : shown[0]?.id ?? null;
  const empty = status === 'ready' && !lessons.length;
  const startNew = () => { setNotice(''); setSourceError(null); go('new'); };

  const question = <ConfirmModal
    isOpen={asking}
    onClose={stay}
    onConfirm={() => { draft.close(); setSource(BLANK); leave(); }}
    title={t.unsaved}
    message={view === 'assign' ? t.unsentTask : view === 'results' ? t.unsentFeedback
      : intl.formatMessage({ id: 'lesson.unsaved', defaultMessage: 'The changes to this lesson have not been saved.' })}
    cancelText={t.keepEditing}
    confirmText={t.discard}
    variant="danger"
  />;

  if (view === 'preview' && draft.result) return <StudentLessonView preview={draft.result} onBack={close} />;

  if (inClass && panel) return <>
    <TeacherAssignments key={panel.lesson.id + panel.mode} {...panel} onClose={close} onWork={setPanelWork}
      onAssigned={() => setLessons(list => list.map(item => (item.id === panel.lesson.id ? { ...item, assigned: true } : item)))} />
    {question}
  </>;

  return (
    <section className={`${base.page} ${styles.page}`} aria-labelledby="lessons-title">
      {view === 'new' ? (
        <NewLesson value={source} onChange={value => { setSource(value); setSourceError(null); }} onSubmit={generate} onCancel={close} busy={generating} error={sourceError} />
      ) : view === 'edit' && draft.lesson ? (
        <LessonEditor draft={draft} onCancel={close} onPreview={() => { if (draft.validate()) go('preview'); }} />
      ) : <>
        <div className={base.panel}>
          <h1 id="lessons-title">{t.workspace}</h1>
          <p className={base.legend}>{empty || status !== 'ready' ? t.description
            : intl.formatMessage({ id: 'lesson.legend', defaultMessage: 'Every book is a lesson: the more there is in it, the thicker it is. The orange ones are already assigned.' })}</p>
          {lessons.length > 1 && <>
            <div className={base.field}>
              <input type="search" value={query} placeholder={t.search} aria-label={t.search} autoComplete="off" onChange={event => setQuery(event.target.value)} />
              <span className={styles.glass}><Search size={22} aria-hidden="true" /></span>
            </div>
            <div className={`${base.tabs} ${styles.levels}`} role="group" aria-label={t.level}>
              {['ALL', ...CEFR_LEVELS.filter(name => lessons.some(lesson => (lesson.target_level || 'B1') === name))].map(name => (
                <button key={name} type="button" aria-pressed={level === name} onClick={() => setLevel(name)}>{name === 'ALL' ? t.all : name}</button>
              ))}
            </div>
          </>}
          {notice && <p role="status" className={base.alert}>{notice}</p>}
          <div className={base.actions}>
            <button type="button" className={base.boxButton} onClick={startNew}><Plus size={24} aria-hidden="true" />{t.newLesson}</button>
            <Link to="/groups" className={base.textButton}>{t.groups}<ArrowRight size={18} aria-hidden="true" /></Link>
          </div>
        </div>

        <div className={styles.view} data-few={shown.length < 5}>
          {status === 'loading' ? (
            <p className={base.wait} role="status">{intl.formatMessage({ id: 'lesson.loading', defaultMessage: 'Loading lessons' })}</p>
          ) : status === 'failed' ? (
            <div className={base.message} role="alert">
              <h2>{t.loadError}</h2>
              <button type="button" className={base.boxButton} onClick={() => load()}>{t.retry}</button>
            </div>
          ) : empty ? (
            <div className={base.message}>
              <div className={styles.pile} aria-hidden="true">
                <Book title={intl.formatMessage({ id: 'lesson.first', defaultMessage: 'Your first lesson' })} note="B1" thick={thickness(30)} />
              </div>
              <h2>{t.noLessons}</h2>
              <p>{t.intro}</p>
            </div>
          ) : !shown.length ? (
            <div className={base.message} role="status"><h2>{t.noMatches}</h2><p>{t.clear}</p></div>
          ) : (
            <LessonShelf
              lessons={shown}
              opened={opened}
              duplicating={duplicating}
              onOpen={setChosen}
              onEdit={edit}
              onAssign={lesson => show({ lesson, mode: 'assign' })}
              onResults={lesson => show({ lesson, mode: 'results' })}
              onDuplicate={duplicate}
              onDelete={setToDelete}
            />
          )}
        </div>
      </>}

      {question}
      <ConfirmModal
        isOpen={Boolean(toDelete)}
        onClose={() => { if (!deleting) setToDelete(null); }}
        onConfirm={remove}
        title={`${t.delete}?`}
        message={`${t.delete} "${toDelete?.title || ''}"?`}
        confirmText={t.delete}
        variant="danger"
        isLoading={deleting}
      />
    </section>
  );
};

export default LessonLibraryPage;
