import React, { CSSProperties, KeyboardEvent, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import type { GroupMemberProgress } from '../../../services/GroupService';
import { Figure } from '../ClassBench';
import { nameSize } from '../classes.logic';
import bench from '../GroupsPage.module.css';
import { BoardPicture } from './BoardPicture';
import { classPhoto } from './classroom.logic';
import { nameOf, useProgress } from './useProgress';
import styles from './Classroom.module.css';

interface Props {
  members: readonly GroupMemberProgress[];
  me: string | null;
  isTeacher: boolean;
  inviteCode: string;
  /** What is drawn on the whiteboard now. */
  drawing: readonly Record<string, unknown>[];
  /** The board comes to the visitor while the people go down. */
  opening: boolean;
  onOpenBoard: () => void;
}

/** The class in front of its whiteboard, as in a class photo. A pressed member steps forward and the bench tells who it is (Spec 207). */
export function ClassScene({ members, me, isTeacher, inviteCode, drawing, opening, onOpenBoard }: Props) {
  const intl = useIntl();
  const progress = useProgress(isTeacher, me);
  const [chosen, setChosen] = useState<string | null>(isTeacher ? null : me);
  const [active, setActive] = useState(0);
  const crowd = useRef<HTMLDivElement>(null);
  const { people, more } = classPhoto(members, me, isTeacher);
  const columns = Math.max(6, ...people.map(({ column }) => Math.ceil(column) + 1 + (more ? 2 : 0)));

  const person = members.find(({ userId }) => userId === chosen);
  const students = members.filter(({ role }) => role !== 'teacher');
  const words = students.reduce((sum, { totalWords }) => sum + totalWords, 0);
  const plaque = person
    ? { name: nameOf(intl, person), facts: progress(person) }
    : isTeacher && !students.length
      ? { name: inviteCode, facts: intl.formatMessage({ id: 'group.inviteTitle', defaultMessage: 'Student invite code' }) }
      : isTeacher && words > 0
        ? {
          name: intl.formatMessage({ id: 'common.wordCount', defaultMessage: '{count, plural, one {# word} other {# words}}' }, { count: words }),
          facts: intl.formatMessage({ id: 'class.together', defaultMessage: 'The class has saved them together' }),
        }
        : { name: intl.formatMessage({ id: 'groups.members', defaultMessage: '{count, plural, one {# member} other {# members}}' }, { count: members.length }), facts: '' };
  const { lines, size } = nameSize(plaque.name);

  const walk = (event: KeyboardEvent) => {
    const last = people.length - 1;
    const next = { ArrowRight: active + 1, ArrowDown: active + 1, ArrowLeft: active - 1, ArrowUp: active - 1, Home: 0, End: last }[event.key];
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    crowd.current?.querySelectorAll<HTMLElement>('[data-person]')[Math.min(last, Math.max(0, next))]?.focus();
  };

  return (
    <div className={styles.scene} data-opening={opening}>
      <div className={`${bench.benches} ${styles.stage}`} style={{ '--columns': columns, '--b': 0 } as CSSProperties}>
        <div className={bench.space}>
          <div className={bench.bench} ref={crowd}>
            <span className={bench.shadow} />
            <span className={bench.end} />
            <span className={bench.seat} />
            <div className={styles.board}>
              <span className={styles.boardFace}>
                <span className={styles.boardName}>
                  {intl.formatMessage({ id: 'group.board', defaultMessage: 'Whiteboard' })}
                  <ArrowRight aria-hidden="true" />
                </span>
                <BoardPicture elements={drawing} className={styles.drawing} />
              </span>
              <button type="button" className={styles.press} onClick={onOpenBoard} disabled={opening}
                aria-label={intl.formatMessage({ id: 'group.board', defaultMessage: 'Whiteboard' })} />
            </div>
            <div className={`${bench.front} ${styles.plaque}`} data-private data-about={person ? 'person' : 'class'} aria-live="polite">
              <span className={bench.name} data-lines={lines} style={{ '--size': size.toFixed(4) } as CSSProperties}>{plaque.name}</span>
              <span className={`${bench.facts} ${styles.facts}`}>{plaque.facts}</span>
            </div>
            {people.map(({ member, ...figure }, place) => (
              <Figure key={member.userId} person={figure} place={place} asleep={isTeacher && member.isAtRisk} chosen={member.userId === chosen}>
                <button type="button" data-person data-private className={`${styles.press} ${styles.who}`} tabIndex={place === Math.min(active, people.length - 1) ? 0 : -1}
                  aria-label={nameOf(intl, member)} aria-pressed={member.userId === chosen}
                  onFocus={() => setActive(place)} onKeyDown={walk}
                  onClick={() => setChosen(member.userId === chosen ? null : member.userId)} />
              </Figure>
            ))}
            {more > 0 && <span className={bench.more} aria-hidden="true">+{more}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
