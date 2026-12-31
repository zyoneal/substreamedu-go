import React, { CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Play } from 'lucide-react';
import { translateKnown } from '../../locales/knownMessages';
import { AuthService } from '../../services/AuthService';
import { DictionaryService } from '../../services/DictionaryService';
import { AssignmentItem, GroupDetail, GroupMemberProgress, GroupService, WordSet } from '../../services/GroupService';
import { extractRawYouTubeId, YouTubeService } from '../../services/YouTubeService';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { ConfirmModal, CopyButton } from '../ui';
import { ClassScene } from './classroom/ClassScene';
import { nextHomework, toCsv, wordKey } from './classroom/classroom.logic';
import { Homework } from './classroom/Homework';
import { MemberTable } from './classroom/MemberTable';
import { OwnWord, WordWall } from './classroom/WordWall';
import { nameOf, shortDay } from './classroom/useProgress';
import { GroupBoardPanel } from './GroupBoardPanel';
import base from './GroupsPage.module.css';
import styles from './classroom/Classroom.module.css';

/** The people go down and the board comes closer, then it can be drawn on. */
const BOARD_MS = 460;

type Drawing = readonly Record<string, unknown>[];
/** What the visitor is asked about before it happens. */
type Question =
  | { readonly about: 'group' | 'leave' }
  | { readonly about: 'task'; readonly task: AssignmentItem }
  | { readonly about: 'words'; readonly set: WordSet }
  | { readonly about: 'member'; readonly member: GroupMemberProgress };

const statusOf = (reason: unknown) => (reason as { response?: { status?: number } })?.response?.status;

async function readOwnWords(): Promise<Record<string, OwnWord>> {
  const items: { id?: number; highlightedText?: string; resourceName?: string }[] = await DictionaryService.fetchDictionaryItemsByUser();
  return Object.fromEntries(items
    .filter(({ id, highlightedText }) => highlightedText?.trim() && typeof id === 'number')
    .map(({ id, highlightedText, resourceName }) => [wordKey(highlightedText as string), { id: id as number, resourceName: resourceName || 'default' }]));
}

/** One class: its people in front of the whiteboard, below them the homework, the words and the numbers (Spec 207, DESIGN.md §12). */
const GroupDetailPage: React.FC = () => {
  const intl = useIntl();
  usePixzenTheme();
  useRoomHeader('class');
  const { groupId = '' } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const onBoard = searchParams.get('view') === 'board';
  const me = AuthService.getUserId();

  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [wordSets, setWordSets] = useState<WordSet[]>([]);
  const [own, setOwn] = useState<Record<string, OwnWord>>({});
  const [drawing, setDrawing] = useState<Drawing>([]);
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('loading');

  const [question, setQuestion] = useState<Question | null>(null);
  const [answering, setAnswering] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [renewing, setRenewing] = useState(false);
  const [codeFailed, setCodeFailed] = useState(false);
  const [opening, setOpening] = useState(false);
  const board = useRef(0);
  useEffect(() => () => window.clearTimeout(board.current), []);

  /** An answer about a class that has been left changes nothing. */
  const latest = useRef(0);
  const load = useCallback(async () => {
    const turn = ++latest.current;
    const current = () => latest.current === turn;
    try {
      const [group, tasks, sets, words] = await Promise.all([
        GroupService.getGroupDetail(groupId),
        GroupService.listGroupAssignments(groupId).catch(() => []),
        GroupService.listGroupWordSets(groupId).catch(() => []),
        readOwnWords().catch(() => ({})),
      ]);
      if (!current()) return;
      setDetail(group);
      setAssignments(tasks);
      setWordSets(sets);
      setOwn(words);
      setStatus('ready');
      // A set made from a video may be named by the id of the video.
      sets.filter(({ title }) => extractRawYouTubeId(title)).forEach(async set => {
        const title = await YouTubeService.resolveTitleIfYouTubeId(set.title).catch(() => set.title);
        if (current()) setWordSets(all => all.map(item => (item.id === set.id ? { ...item, title } : item)));
      });
    } catch {
      // A failed refresh leaves the class on the screen.
      if (current()) setStatus(value => (value === 'ready' ? value : 'failed'));
    }
  }, [groupId]);

  useEffect(() => {
    setStatus('loading');
    setDetail(null);
    setDrawing([]);
    setQuestion(null);
    load();
    let current = true;
    GroupService.getGroupBoard(groupId).then(({ scene }) => { if (current) setDrawing(scene?.elements ?? []); }, () => {});
    return () => { current = false; latest.current++; };
  }, [groupId, load]);

  const openBoard = () => {
    if (opening) return;
    setOpening(true);
    board.current = window.setTimeout(() => {
      setOpening(false);
      setSearchParams({ view: 'board' });
      window.scrollTo(0, 0);
    }, prefersReducedMotion() ? 0 : BOARD_MS);
  };

  const renewCode = async () => {
    setRenewing(true);
    setCodeFailed(false);
    try {
      const inviteCode = await GroupService.regenerateInviteCode(groupId);
      setDetail(value => value && { ...value, group: { ...value.group, inviteCode } });
    } catch {
      setCodeFailed(true);
    } finally {
      setRenewing(false);
    }
  };

  const ask = (next: Question) => { setRefusal(null); setQuestion(next); };
  const task = question?.about === 'task' ? assignments.find(({ id }) => id === question.task.id) : undefined;
  /** Work that students have begun is never deleted. */
  const begun = (question?.about === 'task' ? (task ? [task] : []) : question?.about === 'group' ? assignments : [])
    .some(({ completedCount = 0, openedCount = 0, attempts }) => completedCount > 0 || openedCount > 0 || attempts?.some(attempt => attempt.status !== 'not_started'));
  const blocked = begun || Boolean(refusal) || (question?.about === 'task' && !task);
  const protectedText = intl.formatMessage({ id: 'class.protected', defaultMessage: 'A student has already started or submitted work. Deletion is blocked to protect their progress.' });

  const answer = async () => {
    if (!question || answering || blocked) return;
    setAnswering(true);
    try {
      if (question.about === 'group' || question.about === 'leave') {
        await (question.about === 'group' ? GroupService.deleteGroup(groupId) : GroupService.leaveGroup(groupId));
        navigate('/groups');
        return;
      }
      if (question.about === 'task') await GroupService.deleteAssignment(groupId, question.task.id);
      if (question.about === 'words') await GroupService.deleteWordSet(groupId, question.set.id);
      if (question.about === 'member') await GroupService.removeMember(groupId, question.member.userId);
      await load();
      setQuestion(null);
    } catch (reason) {
      const conflict = statusOf(reason) === 409 && (question.about === 'task' || question.about === 'group');
      const deleting = question.about !== 'leave' && question.about !== 'member';
      setRefusal(conflict ? protectedText
        : !deleting ? intl.formatMessage({ id: 'class.wordFailed', defaultMessage: 'It did not work. Please try again.' })
        : intl.formatMessage({ id: 'class.notConfirmed', defaultMessage: 'Could not verify deletion. Refresh the page before trying again.' }));
      if (conflict) await load();
    } finally {
      setAnswering(false);
    }
  };

  if (status !== 'ready' || !detail) {
    return (
      <div className={`${base.page} ${styles.page}`}>
        <div className={styles.wait}>
          <Link to="/groups" className={base.textButton}><ArrowLeft size={18} aria-hidden="true" />{intl.formatMessage({ id: 'group.all', defaultMessage: 'All groups' })}</Link>
          {status === 'loading'
            ? <p className={base.wait} role="status">{intl.formatMessage({ id: 'group.loading', defaultMessage: 'Loading group' })}</p>
            : (
              <div className={base.message} role="alert">
                <h1>{intl.formatMessage({ id: 'group.unavailable', defaultMessage: 'Group unavailable' })}</h1>
                <p>{intl.formatMessage({ id: 'group.loadFailed', defaultMessage: 'Could not load this group. You may not have access to it.' })}</p>
                <button type="button" className={base.boxButton} onClick={() => { setStatus('loading'); load(); }}>{intl.formatMessage({ id: 'common.tryAgain', defaultMessage: 'Try again' })}</button>
              </div>
            )}
        </div>
      </div>
    );
  }

  const { group, members } = detail;
  const isTeacher = detail.myRole === 'teacher';
  const role = isTeacher
    ? intl.formatMessage({ id: 'groups.roleTeacher', defaultMessage: 'Teacher' })
    : intl.formatMessage({ id: 'groups.roleStudent', defaultMessage: 'Student' });

  if (onBoard) {
    return (
      <div className={styles.boardRoom}>
        <div className={styles.boardHead}>
          <Link to={`/groups/${groupId}`} aria-label={intl.formatMessage({ id: 'class.toClass', defaultMessage: 'Back to the class' })}><ArrowLeft size={24} aria-hidden="true" /></Link>
          <h1>{group.name}</h1>
        </div>
        <GroupBoardPanel groupId={groupId} groupName={group.name} isTeacher={isTeacher} assignments={assignments} wordSets={wordSets} onClose={setDrawing} />
      </div>
    );
  }

  const students = members.filter(member => member.role !== 'teacher');
  const code = group.inviteCode || '';
  const link = `${window.location.origin}/groups?join=${encodeURIComponent(code)}`;
  const next = isTeacher ? undefined : nextHomework(assignments);

  const exportCsv = () => {
    const yes = intl.formatMessage({ id: 'common.yes', defaultMessage: 'yes' });
    const no = intl.formatMessage({ id: 'common.no', defaultMessage: 'no' });
    const csv = toCsv([
      [
        intl.formatMessage({ id: 'group.csvEmail', defaultMessage: 'Email' }),
        intl.formatMessage({ id: 'group.csvTotal', defaultMessage: 'Total Words' }),
        intl.formatMessage({ id: 'group.csvLearning', defaultMessage: 'Learning Words' }),
        intl.formatMessage({ id: 'group.csvMastered', defaultMessage: 'Mastered Words' }),
        intl.formatMessage({ id: 'group.csvReviews', defaultMessage: 'Reviews (7d)' }),
        intl.formatMessage({ id: 'group.csvOverdue', defaultMessage: 'Overdue Assignments' }),
        intl.formatMessage({ id: 'group.csvAtRisk', defaultMessage: 'At Risk' }),
        intl.formatMessage({ id: 'group.csvLastActive', defaultMessage: 'Last Active' }),
      ],
      ...students.map(member => [
        member.email, member.totalWords, member.learningWords, member.masteredWords, member.reviewsLast7Days,
        member.overdueCount ?? 0, member.isAtRisk ? yes : no, member.lastActiveAt || '',
      ]),
    ]);
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
    const file = document.createElement('a');
    file.href = url;
    file.download = `${group.name.replace(/[^\p{L}\p{N}_-]+/gu, '_')}_progress.csv`;
    file.click();
    URL.revokeObjectURL(url);
  };

  const deleteTask = intl.formatMessage({ id: 'class.deleteTask', defaultMessage: 'Delete assignment' });
  const deleteClass = intl.formatMessage({ id: 'class.deleteClass', defaultMessage: 'Delete group' });
  const remove = intl.formatMessage({ id: 'group.remove', defaultMessage: 'Remove' });
  const leave = intl.formatMessage({ id: 'group.leave', defaultMessage: 'Leave group' });
  const setTitle = question?.about === 'words' ? translateKnown(intl, question.set.title) : '';
  const memberName = question?.about === 'member' ? nameOf(intl, question.member) : '';
  const words = {
    task: { title: blocked ? deleteTask : `${deleteTask}?`, confirm: deleteTask, text: intl.formatMessage({ id: 'class.taskWarning', defaultMessage: 'Students will lose access to this assignment.' }) },
    group: { title: blocked ? deleteClass : `${deleteClass}?`, confirm: deleteClass, text: intl.formatMessage({ id: 'class.classWarning', defaultMessage: 'Students will lose access to the group and its assignments. Saved vocabulary will remain.' }) },
    leave: { title: intl.formatMessage({ id: 'group.leaveTitle', defaultMessage: 'Leave group?' }), confirm: leave, text: intl.formatMessage({ id: 'group.leaveText', defaultMessage: 'You will no longer see assignments in this group. You can rejoin later with an invite code.' }) },
    words: { title: intl.formatMessage({ id: 'group.deleteNamed', defaultMessage: 'Delete {title}' }, { title: setTitle }), confirm: remove, text: intl.formatMessage({ id: 'class.setWarning', defaultMessage: 'The set will disappear from the class. Words that students have already saved will remain.' }) },
    member: { title: intl.formatMessage({ id: 'group.removeTitle', defaultMessage: 'Remove student?' }), confirm: remove, text: intl.formatMessage({ id: 'group.removeText', defaultMessage: 'Remove {name} from the group?' }, { name: memberName }) },
  }[question?.about ?? 'task'];

  return (
    <div className={`${base.page} ${styles.page}`}>
      <section className={styles.first} aria-labelledby="class-name">
        <div className={styles.head}>
          <Link to="/groups" className={base.textButton}><ArrowLeft size={18} aria-hidden="true" />{intl.formatMessage({ id: 'group.all', defaultMessage: 'All groups' })}</Link>
          <h1 id="class-name" style={{ '--letters': Math.max(8, ...group.name.split(/\s+/).map(word => word.length)) } as CSSProperties} data-long={group.name.length > 26}>{group.name}</h1>
          <p className={styles.about}>
            {[group.targetLevel || 'B1', role, intl.formatMessage({ id: 'groups.members', defaultMessage: '{count, plural, one {# member} other {# members}}' }, { count: members.length })].join(' · ')}
          </p>
          {group.description && <p>{group.description}</p>}
        </div>

        <ClassScene key={groupId} members={members} me={me} isTeacher={isTeacher} inviteCode={code} drawing={drawing} opening={opening} onOpenBoard={openBoard} />

        <div className={styles.now}>
          {isTeacher ? <>
            <div>
              <Link to={`/videos?groupId=${encodeURIComponent(groupId)}&groupName=${encodeURIComponent(group.name)}`} className={base.boxButton}>
                <Play size={22} aria-hidden="true" />
                {intl.formatMessage({ id: 'group.videoOpen', defaultMessage: 'Open video lesson' })}
              </Link>
              <p className={styles.small}>{intl.formatMessage({ id: 'class.videoHint', defaultMessage: 'Words saved during the lesson go to this class.' })}</p>
            </div>
            {code && (
              <div>
                <h2 className={styles.label}>{intl.formatMessage({ id: 'group.inviteTitle', defaultMessage: 'Student invite code' })}</h2>
                <div className={`${base.field} ${styles.code}`} data-private>
                  <code>{code}</code>
                  <CopyButton text={code} className={styles.copy} ariaLabel={intl.formatMessage({ id: 'group.copyCode', defaultMessage: 'Copy code' })} copiedLabel={intl.formatMessage({ id: 'common.copied', defaultMessage: 'Copied' })} />
                </div>
                <div className={styles.line}>
                  <CopyButton text={link} className={styles.copyLink} label={intl.formatMessage({ id: 'group.copyLink', defaultMessage: 'Copy invite link' })} copiedLabel={intl.formatMessage({ id: 'common.copied', defaultMessage: 'Copied' })} />
                  <button type="button" className={base.textButton} onClick={renewCode} disabled={renewing}>
                    {renewing ? intl.formatMessage({ id: 'group.updating', defaultMessage: 'Updating...' }) : intl.formatMessage({ id: 'group.regenerate', defaultMessage: 'Regenerate' })}
                  </button>
                </div>
                {codeFailed && <p role="alert" className={base.alert}>{intl.formatMessage({ id: 'class.wordFailed', defaultMessage: 'It did not work. Please try again.' })}</p>}
              </div>
            )}
            {students.length > 0 && <p className={styles.small}>{intl.formatMessage({ id: 'class.photoTeacher', defaultMessage: 'The more words a student has, the taller the figure. Closed eyes mean that help is needed.' })}</p>}
          </> : next ? (
            <div>
              <Link to={`/lesson/${next.shareToken}?assignmentId=${next.id}`} className={base.boxButton}>
                {intl.formatMessage({ id: 'class.openTask', defaultMessage: 'Open homework' })}
                <ArrowRight size={24} aria-hidden="true" />
              </Link>
              <p className={styles.small}>
                {[next.title, ...(next.dueAt ? [intl.formatMessage({ id: 'group.due', defaultMessage: 'Due {date}' }, { date: shortDay(intl, next.dueAt) })] : [])].join(' · ')}
              </p>
            </div>
          ) : assignments.length > 0 && <p className={styles.about}>{intl.formatMessage({ id: 'class.allDone', defaultMessage: 'All homework is finished.' })}</p>}
        </div>
      </section>

      <Homework assignments={assignments} isTeacher={isTeacher} onDelete={item => ask({ about: 'task', task: item })}
        onAssign={async payload => { await GroupService.createAssignment(groupId, payload); await load(); }} />

      <WordWall
        sets={wordSets}
        isTeacher={isTeacher}
        own={own}
        onDelete={set => ask({ about: 'words', set })}
        onPublish={async payload => { await GroupService.createWordSet(groupId, payload); await load(); }}
        onAdd={async (_, { text, translation, definition, context }) => {
          await DictionaryService.importDictionaryWords(`Class: ${group.name}`, [
            { word: text, translation: translation || undefined, definition: definition || undefined, context: context || undefined },
          ]);
          setOwn(await readOwnWords());
        }}
        onRemove={async ({ id, resourceName }) => {
          await DictionaryService.deleteDictionaryItem(resourceName, id);
          setOwn(all => Object.fromEntries(Object.entries(all).filter(([, word]) => word.id !== id)));
        }}
        onAdopt={async set => {
          const { adoptedCount } = await GroupService.adoptWordSet(set.id);
          setOwn(await readOwnWords().catch(() => own));
          return adoptedCount > 0
            ? intl.formatMessage({ id: 'group.adopted', defaultMessage: '{count, plural, one {Added # word to your FSRS deck} other {Added # words to your FSRS deck}}' }, { count: adoptedCount })
            : intl.formatMessage({ id: 'group.adoptedNone', defaultMessage: 'All words are already in your deck' });
        }}
      />

      <MemberTable students={students} me={me} isTeacher={isTeacher} onExport={exportCsv} onRemove={member => ask({ about: 'member', member })} />

      <div className={styles.end}>
        <button type="button" className={base.textButton} onClick={() => ask({ about: isTeacher ? 'group' : 'leave' })}>{isTeacher ? deleteClass : leave}</button>
      </div>

      <ConfirmModal
        isOpen={Boolean(question)}
        onClose={() => { if (!answering) setQuestion(null); }}
        onConfirm={answer}
        title={words.title}
        message={<>
          {(question?.about === 'task' || question?.about === 'group') && <strong>{group.name}{question.about === 'task' && <> · {question.task.title}</>}</strong>}
          {task && <div>{intl.formatMessage({ id: 'class.submitted', defaultMessage: 'Submitted' })}: {task.completedCount ?? 0}</div>}
          {blocked ? <div role="alert">{refusal || protectedText}</div> : <div data-private>{words.text}</div>}
        </>}
        confirmText={words.confirm}
        cancelText={blocked ? intl.formatMessage({ id: 'common.close', defaultMessage: 'Close' }) : intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}
        hideConfirm={blocked}
        variant="danger"
        isLoading={answering}
      />
    </div>
  );
};

export default GroupDetailPage;
