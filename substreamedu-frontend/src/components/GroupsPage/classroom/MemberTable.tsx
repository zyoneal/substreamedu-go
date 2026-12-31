import React from 'react';
import { useIntl } from 'react-intl';
import { Download, UserMinus } from 'lucide-react';
import type { GroupMemberProgress } from '../../../services/GroupService';
import { getProfileInitial } from '../../ProfilePage/avatarUtils';
import base from '../GroupsPage.module.css';
import { nameOf, shortDay, useProgress } from './useProgress';
import styles from './Classroom.module.css';

interface Props {
  students: readonly GroupMemberProgress[];
  me: string | null;
  isTeacher: boolean;
  onRemove: (member: GroupMemberProgress) => void;
  onExport: () => void;
}

/** Everybody in the class; the teacher compares the numbers. */
export function MemberTable({ students, me, isTeacher, onRemove, onExport }: Props) {
  const intl = useIntl();
  const progress = useProgress(isTeacher, me);
  const columns = [
    intl.formatMessage({ id: 'group.csvTotal', defaultMessage: 'Total Words' }),
    intl.formatMessage({ id: 'group.csvLearning', defaultMessage: 'Learning Words' }),
    intl.formatMessage({ id: 'group.csvMastered', defaultMessage: 'Mastered Words' }),
    intl.formatMessage({ id: 'group.csvReviews', defaultMessage: 'Reviews (7d)' }),
    intl.formatMessage({ id: 'group.csvLastActive', defaultMessage: 'Last Active' }),
  ];
  const face = (member: GroupMemberProgress) => (
    <span className={styles.face} data-you={member.userId === me} aria-hidden="true">
      {member.avatarUrl ? <img src={member.avatarUrl} alt="" /> : getProfileInitial(member.displayName, member.email)}
    </span>
  );
  return (
    <section className={styles.section} aria-labelledby="class-members">
      <div className={styles.aside}>
        <h2 id="class-members">{isTeacher
          ? intl.formatMessage({ id: 'class.students', defaultMessage: 'Students' })
          : intl.formatMessage({ id: 'group.membersTitle', defaultMessage: 'Class members' })}</h2>
        {isTeacher && students.length > 0 && (
          <button type="button" className={base.textButton} onClick={onExport}>
            <Download size={20} aria-hidden="true" />
            {intl.formatMessage({ id: 'group.exportCsv', defaultMessage: 'Export CSV' })}
          </button>
        )}
      </div>
      {!students.length ? (
        <p className={styles.none}>{isTeacher
          ? intl.formatMessage({ id: 'group.noStudentsTeacher', defaultMessage: 'Share the invite code above so students can join this group.' })
          : intl.formatMessage({ id: 'group.noStudentsStudent', defaultMessage: 'No other students have joined this group yet.' })}</p>
      ) : isTeacher ? (
        <table className={styles.members} data-private>
          <thead>
            <tr>
              <th scope="col">{intl.formatMessage({ id: 'groups.roleStudent', defaultMessage: 'Student' })}</th>
              {columns.map(column => <th key={column} scope="col">{column}</th>)}
              <td />
            </tr>
          </thead>
          <tbody>
            {students.map(member => {
              const values = [member.totalWords, member.learningWords, member.masteredWords, member.reviewsLast7Days].map(value => intl.formatNumber(value));
              return (
                <tr key={member.userId}>
                  <th scope="row">
                    <span className={styles.member}>
                      {face(member)}
                      <span>
                        {nameOf(intl, member)}
                        {member.isAtRisk && <small>{intl.formatMessage({ id: 'group.atRisk', defaultMessage: 'At risk' })}</small>}
                      </span>
                    </span>
                  </th>
                  {[...values, shortDay(intl, member.lastActiveAt)].map((value, index) => <td key={columns[index]} data-label={columns[index]}>{value}</td>)}
                  <td>
                    <button type="button" className={styles.icon} onClick={() => onRemove(member)}
                      aria-label={intl.formatMessage({ id: 'group.removeNamed', defaultMessage: 'Remove {name}' }, { name: nameOf(intl, member) })}>
                      <UserMinus size={20} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <ul className={styles.people} data-private>
          {students.map(member => (
            <li key={member.userId} className={styles.member}>
              {face(member)}
              <span>{nameOf(intl, member)}<small>{progress(member)}</small></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
