import React, { CSSProperties, MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { translateKnown } from '../../locales/knownMessages';
import { GroupService, LearningGroup } from '../../services/GroupService';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { Bench, benchOf, columnsFor, crowdOf, FilterTab } from './classes.logic';
import { ClassBench } from './ClassBench';
import { CreateForm, NewClass } from './CreateForm';
import { JoinField } from './JoinField';
import styles from './GroupsPage.module.css';

/** The people of the pressed class jump, then its page opens. */
const LEAVE_MS = 440;
const EMPTY: NewClass = { name: '', level: 'B1', description: '' };

const getErrorMessage = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

/** Classes as solid benches with their members on them (Spec 206, DESIGN.md §12). */
const GroupsPage: React.FC = () => {
  const intl = useIntl();
  usePixzenTheme();
  useRoomHeader('class');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [groups, setGroups] = useState<LearningGroup[]>([]);
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [filter, setFilter] = useState<FilterTab>('all');

  const [joinCode, setJoinCode] = useState(() => searchParams.get('join') || '');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [draft, setDraft] = useState<NewClass | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);

  const [leaving, setLeaving] = useState<string | null>(null);
  const leave = useRef(0);
  useEffect(() => () => window.clearTimeout(leave.current), []);

  const loadGroups = useCallback(async () => {
    setStatus('loading');
    try {
      setGroups(await GroupService.listGroups());
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  }, []);
  useEffect(() => { loadGroups(); }, [loadGroups]);

  useEffect(() => {
    const code = searchParams.get('join');
    if (code) {
      setJoinCode(code);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const join = async () => {
    const code = joinCode.trim();
    if (!code) {
      setJoinError(intl.formatMessage({ id: 'groups.noCode', defaultMessage: 'Enter an invite code from your teacher.' }));
      return;
    }
    setJoining(true);
    setJoinError(null);
    try {
      const { group } = await GroupService.joinByCode(code);
      navigate(`/groups/${group.id}`);
    } catch (err) {
      setJoinError(translateKnown(intl, getErrorMessage(err, intl.formatMessage({ id: 'groups.badCode', defaultMessage: 'Invalid invite code. Please check with your teacher.' }))));
      setJoining(false);
    }
  };

  const create = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) {
      setCreateError(translateKnown(intl, 'Group name is required'));
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const created = await GroupService.createGroup({ name, description: draft.description.trim(), targetLevel: draft.level });
      navigate(`/groups/${created.id}`);
    } catch (err) {
      setCreateError(translateKnown(intl, getErrorMessage(err, intl.formatMessage({ id: 'groups.createFailed', defaultMessage: 'Could not create group. Please try again.' }))));
      setCreating(false);
    }
  };

  const startCreating = () => {
    setDraft(EMPTY);
    setCreateError(null);
    window.scrollTo(0, 0);
  };
  const wasCreating = useRef(false);
  useEffect(() => {
    if (wasCreating.current && !draft) createButton.current?.focus();
    wasCreating.current = Boolean(draft);
  }, [draft]);

  const open = (id: string) => (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (leaving) return;
    setLeaving(id);
    leave.current = window.setTimeout(() => navigate(`/groups/${id}`), prefersReducedMotion() ? 0 : LEAVE_MS);
  };

  const teaches = groups.some(({ myRole }) => myRole === 'teacher');
  const studies = groups.some(({ myRole }) => myRole === 'student');
  const shown = useMemo(() => {
    const list = filter === 'all' ? groups : groups.filter(({ myRole }) => myRole === filter);
    return list.map(group => ({ group, bench: benchOf(group), crowd: crowdOf(group.memberCount, group.myRole, list.length) }));
  }, [groups, filter]);

  const empty = status === 'ready' && groups.length === 0;
  const roomName = draft
    ? draft.name.trim() || intl.formatMessage({ id: 'groups.createTitle', defaultMessage: 'Create a new group' })
    : joinCode.trim() || intl.formatMessage({ id: 'class.first', defaultMessage: 'Your first class' });
  const preview: Bench = { id: 'new', name: roomName, members: 1, ...(draft && { level: draft.level, role: 'teacher' as const }) };
  const alone = crowdOf(1, 'teacher', 1);
  const columns = draft || empty ? 6 : columnsFor(shown.map(({ crowd }) => crowd));
  const notes = draft || empty ? 0 : shown.filter(({ group }) => group.description).length;
  const count = draft || empty ? 1 : shown.length;

  return (
    <section className={styles.page} aria-labelledby="groups-title">
      <div className={styles.panel}>
        <h1 id="groups-title">
          {draft ? intl.formatMessage({ id: 'groups.createTitle', defaultMessage: 'Create a new group' }) : intl.formatMessage({ id: 'groups.title', defaultMessage: 'Groups' })}
        </h1>
        {draft ? (
          <CreateForm value={draft} onChange={value => { setDraft(value); setCreateError(null); }} onSubmit={create} onCancel={() => setDraft(null)} creating={creating} error={createError} />
        ) : <>
          {teaches && studies && (
            <div className={styles.tabs} role="group" aria-label={intl.formatMessage({ id: 'groups.filter', defaultMessage: 'Filter groups' })}>
              {([
                ['all', intl.formatMessage({ id: 'groups.filterAll', defaultMessage: 'All' })],
                ['teacher', intl.formatMessage({ id: 'groups.filterTeaching', defaultMessage: 'Teaching' })],
                ['student', intl.formatMessage({ id: 'groups.filterEnrolled', defaultMessage: 'Enrolled' })],
              ] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
              ))}
            </div>
          )}
          {status === 'ready' && (
            <p className={styles.legend}>
              {empty
                ? intl.formatMessage({ id: 'class.none', defaultMessage: 'Create a class for your students or enter the code from your teacher.' })
                : intl.formatMessage({ id: 'class.legend', defaultMessage: 'Every figure is a member of the class. The yellow one is you.' })}
            </p>
          )}
          <JoinField
            value={joinCode}
            onChange={value => { setJoinCode(value); setJoinError(null); }}
            onSubmit={join}
            joining={joining}
            error={joinError}
            privacy={status === 'ready' && !teaches}
          />
          <div className={styles.actions}>
            <button ref={createButton} type="button" className={styles.boxButton} onClick={startCreating}>
              <Plus size={24} aria-hidden="true" />
              {intl.formatMessage({ id: 'groups.create', defaultMessage: 'Create group' })}
            </button>
            <Link to="/teacher" className={styles.textButton}>
              {intl.formatMessage({ id: 'class.workspace', defaultMessage: 'Teacher workspace' })}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </>}
      </div>

      <div className={styles.view} data-leaving={Boolean(leaving)} style={{ '--n': count, '--notes': notes, '--columns': columns } as CSSProperties}>
        {draft || empty ? (
          <ul key="new" className={styles.benches} aria-hidden="true"><ClassBench bench={preview} crowd={alone} index={0} /></ul>
        ) : status === 'loading' ? (
          <p className={styles.wait} role="status">{intl.formatMessage({ id: 'groups.loading', defaultMessage: 'Loading groups' })}</p>
        ) : status === 'failed' ? (
          <div className={styles.message} role="alert">
            <h2>{intl.formatMessage({ id: 'groups.loadFailedTitle', defaultMessage: 'Could not load groups' })}</h2>
            <p>{intl.formatMessage({ id: 'groups.loadFailed', defaultMessage: 'Unable to load your groups. Please try again.' })}</p>
            <button type="button" className={styles.boxButton} onClick={loadGroups}>{intl.formatMessage({ id: 'common.tryAgain', defaultMessage: 'Try again' })}</button>
          </div>
        ) : (
          <ul key={filter} className={styles.benches} aria-label={intl.formatMessage({ id: 'groups.title', defaultMessage: 'Groups' })}>
            {shown.map(({ group, bench, crowd }, index) => (
              <ClassBench key={group.id} bench={bench} crowd={crowd} index={index} lessons={group.lessonCount} description={group.description}
                to={`/groups/${group.id}`} chosen={leaving === group.id} onOpen={open(group.id)} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default GroupsPage;
