import { useCallback } from 'react';
import { useIntl, type IntlShape } from 'react-intl';
import type { GroupMemberProgress } from '../../../services/GroupService';

export const nameOf = (intl: IntlShape, { displayName, email, role }: Partial<Pick<GroupMemberProgress, 'displayName' | 'email' | 'role'>>): string =>
  displayName?.trim() || email || (role === 'teacher'
    ? intl.formatMessage({ id: 'groups.roleTeacher', defaultMessage: 'Teacher' })
    : intl.formatMessage({ id: 'groups.roleStudent', defaultMessage: 'Student' }));

/** A day in short, or that there is none yet. */
export function shortDay(intl: IntlShape, iso?: string): string {
  const day = iso ? new Date(iso) : null;
  return day && !Number.isNaN(day.getTime())
    ? intl.formatDate(day, { month: 'short', day: 'numeric' })
    : intl.formatMessage({ id: 'group.noActivity', defaultMessage: 'No activity yet' });
}

/** One line about a member: only the teacher and the member know the numbers. */
export function useProgress(isTeacher: boolean, me: string | null) {
  const intl = useIntl();
  return useCallback((member: GroupMemberProgress): string => {
    if (member.role === 'teacher') return intl.formatMessage({ id: 'groups.roleTeacher', defaultMessage: 'Teacher' });
    if (!isTeacher && member.userId !== me) return intl.formatMessage({ id: 'group.joined', defaultMessage: 'Joined {date}' }, { date: shortDay(intl, member.joinedAt) });
    return intl.formatMessage(
      { id: 'group.memberStats', defaultMessage: '{total, plural, one {# word} other {# words}} · {learning, number} learning · {mastered, number} mastered · {reviews, plural, one {# review} other {# reviews}} (7d) · {date}' },
      { total: member.totalWords, learning: member.learningWords, mastered: member.masteredWords, reviews: member.reviewsLast7Days, date: shortDay(intl, member.lastActiveAt) },
    );
  }, [intl, isTeacher, me]);
}
