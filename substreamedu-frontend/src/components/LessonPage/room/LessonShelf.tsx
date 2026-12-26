import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ArrowRight, Copy, Pencil, Trash2 } from 'lucide-react';
import type { LessonResponse } from '../../../services/LessonService';
import { useTeacherCopy } from '../../../locales/teacher';
import { translateMediaSource } from '../../../locales/knownMessages';
import { CopyButton } from '../../ui';
import base from '../../GroupsPage/GroupsPage.module.css';
import { Book } from './Book';
import { lessonSize, thickness } from './lessonRoom.logic';
import styles from './LessonRoom.module.css';

interface Props {
  lessons: readonly LessonResponse[];
  opened: string | null;
  duplicating: boolean;
  onOpen: (id: string | null) => void;
  onEdit: (lesson: LessonResponse) => void;
  onAssign: (lesson: LessonResponse) => void;
  onResults: (lesson: LessonResponse) => void;
  onDuplicate: (lesson: LessonResponse) => void;
  onDelete: (lesson: LessonResponse) => void;
}

/** The lessons of a teacher as a pile of books. The pressed one stands up, and on its cover is everything one can do with it. */
export function LessonShelf({ lessons, opened, duplicating, onOpen, onEdit, onAssign, onResults, onDuplicate, onDelete }: Props) {
  const intl = useIntl();
  const t = useTeacherCopy();
  return (
    <ul className={styles.pile} aria-label={intl.formatMessage({ id: 'lesson.list', defaultMessage: 'Lessons' })}>
      {lessons.map((lesson, index) => {
        const { content } = lesson;
        const open = opened === lesson.id;
        const facts = [
          lesson.target_level || 'B1',
          lesson.assigned && t.assigned,
          lesson.media_source && translateMediaSource(intl, lesson.media_source),
        ].filter(Boolean).join(' · ');
        const counts = ([
          [t.words, content?.vocabulary?.length],
          [t.questions, content?.comprehension_questions?.length],
          [t.grammar, content?.grammar_focus?.length],
        ] as const).filter(([, count]) => count).map(([name, count]) => `${name}: ${count}`).join(' · ');
        return (
          <li key={lesson.id} data-open={open}>
            <Book title={lesson.title} note={lesson.target_level || 'B1'} thick={thickness(lessonSize(content))} index={index}
              marked={lesson.assigned} open={open} press={{ onClick: () => onOpen(lesson.id), 'aria-expanded': open }}>
              <div className={styles.cover}>
                <p className={styles.coverFacts}>{facts}</p>
                <h2>{lesson.title}</h2>
                {content?.summary && <p className={styles.coverText}>{content.summary}</p>}
                {counts && <p className={styles.coverFacts}>{counts}</p>}
                <div className={styles.coverActions}>
                  <button type="button" className={base.boxButton} onClick={() => onAssign(lesson)}>{t.assign}</button>
                  <button type="button" className={base.textButton} onClick={() => onResults(lesson)}>{t.results}</button>
                  <Link to={`/lesson/${lesson.share_token}`} className={base.textButton}>{t.open}<ArrowRight size={18} aria-hidden="true" /></Link>
                </div>
                <div className={styles.coverTools}>
                  <button type="button" className={base.textButton} onClick={() => onEdit(lesson)}><Pencil size={18} aria-hidden="true" />{t.edit}</button>
                  <CopyButton text={`${window.location.origin}/lesson/${lesson.share_token}`} label={t.share} className={styles.share}
                    copiedLabel={intl.formatMessage({ id: 'lesson.copied', defaultMessage: 'Link copied' })} />
                  <button type="button" className={styles.icon} disabled={duplicating} aria-label={`${t.duplicate} ${lesson.title}`} data-tip={t.duplicate}
                    onClick={() => onDuplicate(lesson)}><Copy size={20} aria-hidden="true" /></button>
                  <button type="button" className={styles.icon} disabled={lesson.assigned} aria-label={`${t.delete} ${lesson.title}`} data-tip={t.delete}
                    onClick={() => onDelete(lesson)}><Trash2 size={20} aria-hidden="true" /></button>
                </div>
              </div>
            </Book>
          </li>
        );
      })}
    </ul>
  );
}
