import { useTeacherCopy } from '../../locales/teacher';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
    AlertCircle,
    ArrowRight,
    BookOpen,
    KeyRound,
    Plus,
    Users,
} from 'lucide-react';
import { translateKnown } from '../../locales/knownMessages';
import { GroupService, LearningGroup } from '../../services/GroupService';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    EmptyState,
    Input,
    Modal,
    PageHeader,
    SegmentedControl,
    Skeleton,
    Textarea,
} from '../ui';
import styles from './GroupsPage.module.css';

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

type FilterTab = 'all' | 'teacher' | 'student';

interface ApiErrorShape {
    response?: { data?: { message?: string } };
}

const getErrorMessage = (err: unknown, fallback: string): string => {
    const apiErr = err as ApiErrorShape;
    return apiErr?.response?.data?.message || fallback;
};

const GroupsPage: React.FC = () => {
    const intl = useIntl();
    const teacher = useTeacherCopy();
    usePixzenTheme();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const [groups, setGroups] = useState<LearningGroup[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [filter, setFilter] = useState<FilterTab>('all');

    // Join by code state
    const [joinCode, setJoinCode] = useState(() => searchParams.get('join') || '');
    const [joinLoading, setJoinLoading] = useState(false);
    const [joinError, setJoinError] = useState<string | null>(null);

    // Create group modal state
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [newName, setNewName] = useState('');
    const [newLevel, setNewLevel] = useState<string>('B1');
    const [newDescription, setNewDescription] = useState('');
    const [createLoading, setCreateLoading] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);

    const loadGroups = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            const list = await GroupService.listGroups();
            setGroups(list);
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadGroups();
    }, [loadGroups]);

    useEffect(() => {
        const paramCode = searchParams.get('join');
        if (paramCode) {
            setJoinCode(paramCode);
            setSearchParams({}, { replace: true });
        }
    }, [searchParams, setSearchParams]);

    const handleJoinSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = joinCode.trim();
        if (!trimmed) {
            setJoinError(intl.formatMessage({ id: 'groups.noCode', defaultMessage: 'Enter an invite code from your teacher.' }));
            return;
        }
        setJoinLoading(true);
        setJoinError(null);
        try {
            const result = await GroupService.joinByCode(trimmed);
            setJoinCode('');
            navigate(`/groups/${result.group.id}`);
        } catch (err) {
            setJoinError(translateKnown(intl, getErrorMessage(err, intl.formatMessage({ id: 'groups.badCode', defaultMessage: 'Invalid invite code. Please check with your teacher.' }))));
        } finally {
            setJoinLoading(false);
        }
    };

    const handleCreateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newName.trim();
        if (!trimmed) {
            setCreateError(translateKnown(intl, 'Group name is required'));
            return;
        }
        setCreateLoading(true);
        setCreateError(null);
        try {
            const created = await GroupService.createGroup({
                name: trimmed,
                description: newDescription.trim(),
                targetLevel: newLevel,
            });
            setIsCreateOpen(false);
            setNewName('');
            setNewDescription('');
            setNewLevel('B1');
            navigate(`/groups/${created.id}`);
        } catch (err) {
            setCreateError(translateKnown(intl, getErrorMessage(err, intl.formatMessage({ id: 'groups.createFailed', defaultMessage: 'Could not create group. Please try again.' }))));
        } finally {
            setCreateLoading(false);
        }
    };

    const filteredGroups = useMemo(() => {
        if (filter === 'all') return groups;
        return groups.filter((g) => g.myRole === filter);
    }, [groups, filter]);

    const isTeacherAnywhere = useMemo(
        () => groups.some((g) => g.myRole === 'teacher'),
        [groups]
    );

    const hasBothRoles = useMemo(() => {
        const hasTeacher = groups.some((g) => g.myRole === 'teacher');
        const hasStudent = groups.some((g) => g.myRole === 'student');
        return hasTeacher && hasStudent;
    }, [groups]);

    return (
        <div className={styles.page}>
            <div className={styles.container}>
                <PageHeader
                    title={intl.formatMessage({ id: 'groups.title', defaultMessage: 'Groups' })}
                    subtitle={intl.formatMessage({ id: 'groups.subtitle', defaultMessage: 'Create a class, share a join code with students, assign lessons, and follow vocabulary progress.' })}
                    actions={
                        <div className={styles.headerActions}>
                            <Button variant="secondary" asChild>
                                <Link to="/teacher">
                                    <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" />
                                    {teacher.workspace}
                                </Link>
                            </Button>
                            <Button variant="accent" onClick={() => setIsCreateOpen(true)}>
                                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                                {intl.formatMessage({ id: 'groups.create', defaultMessage: 'Create group' })}
                            </Button>
                        </div>
                    }
                />

                <div className={styles.stack}>
                    {/* Join by code */}
                    <Card>
                        <CardHeader>
                            <CardTitle className={styles.titleWithIcon}>
                                <KeyRound size={16} strokeWidth={1.75} aria-hidden="true" />
                                {intl.formatMessage({ id: 'groups.joinTitle', defaultMessage: 'Join a group with a code' })}
                            </CardTitle>
                            <CardDescription>
                                {intl.formatMessage({ id: 'groups.joinHint', defaultMessage: 'Enter the 8-character class code shared by your teacher to connect immediately.' })}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form className={styles.joinForm} onSubmit={handleJoinSubmit} noValidate>
                                <div className={styles.joinInputRow}>
                                    <Input
                                        value={joinCode}
                                        onChange={(e) => {
                                            setJoinCode(e.target.value);
                                            if (joinError) setJoinError(null);
                                        }}
                                        placeholder={intl.formatMessage({ id: 'groups.codePlaceholder', defaultMessage: 'e.g. AB23-CD45' })}
                                        aria-label={intl.formatMessage({ id: 'groups.codeLabel', defaultMessage: 'Class invite code' })}
                                        className={styles.codeInput}
                                        invalid={Boolean(joinError)}
                                        disabled={joinLoading}
                                    />
                                    <Button type="submit" variant="primary" disabled={joinLoading}>
                                        {joinLoading ? intl.formatMessage({ id: 'groups.joining', defaultMessage: 'Joining...' }) : intl.formatMessage({ id: 'groups.join', defaultMessage: 'Join group' })}
                                    </Button>
                                </div>
                                {joinError && (
                                    <p role="alert" className={styles.errorText}>
                                        {joinError}
                                    </p>
                                )}
                                {!isTeacherAnywhere && (
                                    <p className={styles.privacyHint}>
                                        {intl.formatMessage({ id: 'groups.privacy', defaultMessage: 'By joining a group, your teacher will see your vocabulary count, review activity, and lesson progress. You can leave at any time.' })}
                                    </p>
                                )}
                            </form>
                        </CardContent>
                    </Card>

                    {/* Groups list */}
                    {hasBothRoles && (
                        <div className={styles.filterBar}>
                            <SegmentedControl
                                ariaLabel={intl.formatMessage({ id: 'groups.filter', defaultMessage: 'Filter groups' })}
                                value={filter}
                                onChange={(val) => setFilter(val as FilterTab)}
                                options={[
                                    { value: 'all', label: intl.formatMessage({ id: 'groups.filterAll', defaultMessage: 'All' }) },
                                    { value: 'teacher', label: intl.formatMessage({ id: 'groups.filterTeaching', defaultMessage: 'Teaching' }) },
                                    { value: 'student', label: intl.formatMessage({ id: 'groups.filterEnrolled', defaultMessage: 'Enrolled' }) },
                                ]}
                            />
                        </div>
                    )}

                    {loading ? (
                        <div className={styles.grid} aria-busy="true" aria-label={intl.formatMessage({ id: 'groups.loading', defaultMessage: 'Loading groups' })}>
                            <Skeleton variant="card" />
                            <Skeleton variant="card" />
                        </div>
                    ) : error ? (
                        <Card>
                            <CardContent className={styles.emptyWrap}>
                                <EmptyState
                                    icon={<AlertCircle size={20} strokeWidth={1.75} />}
                                    title={intl.formatMessage({ id: 'groups.loadFailedTitle', defaultMessage: 'Could not load groups' })}
                                    description={intl.formatMessage({ id: 'groups.loadFailed', defaultMessage: 'Unable to load your groups. Please try again.' })}
                                    action={
                                        <Button variant="primary" onClick={loadGroups}>
                                            {intl.formatMessage({ id: 'common.tryAgain', defaultMessage: 'Try again' })}
                                        </Button>
                                    }
                                />
                            </CardContent>
                        </Card>
                    ) : filteredGroups.length === 0 ? (
                        <Card>
                            <CardContent className={styles.emptyWrap}>
                                <EmptyState
                                    icon={<Users size={20} strokeWidth={1.75} />}
                                    title={intl.formatMessage({ id: 'groups.empty', defaultMessage: 'No groups yet' })}
                                    description={intl.formatMessage({ id: 'groups.emptyHint', defaultMessage: 'Create your first class to get a student invite code, or join an existing group using a code above.' })}
                                    action={
                                        <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
                                            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                                            {intl.formatMessage({ id: 'groups.create', defaultMessage: 'Create group' })}
                                        </Button>
                                    }
                                />
                            </CardContent>
                        </Card>
                    ) : (
                        <div className={styles.grid}>
                            {filteredGroups.map((group) => (
                                <Card key={group.id} className={styles.groupCard}>
                                    <CardHeader className={styles.groupCardHeader}>
                                        <div className={styles.badgeRow}>
                                            <Badge variant="cefr">{group.targetLevel || 'B1'}</Badge>
                                            <Badge variant={group.myRole === 'teacher' ? 'accent' : 'default'}>
                                                {group.myRole === 'teacher' ? intl.formatMessage({ id: 'groups.roleTeacher', defaultMessage: 'Teacher' }) : intl.formatMessage({ id: 'groups.roleStudent', defaultMessage: 'Student' })}
                                            </Badge>
                                        </div>
                                        <CardTitle className={styles.groupName}>
                                            <Link to={`/groups/${group.id}`} className={styles.groupTitleLink}>
                                                {group.name}
                                            </Link>
                                        </CardTitle>
                                        {group.description && (
                                            <CardDescription className={styles.groupDesc}>
                                                {group.description}
                                            </CardDescription>
                                        )}
                                    </CardHeader>

                                    <CardContent className={styles.groupCardBody}>
                                        <div className={styles.metaStats}>
                                            <span className={styles.metaStat}>
                                                <Users size={14} strokeWidth={1.75} aria-hidden="true" />
                                                {intl.formatMessage({ id: 'groups.members', defaultMessage: '{count, plural, one {# member} other {# members}}' }, { count: group.memberCount })}
                                            </span>
                                            <span className={styles.metaStat}>
                                                <BookOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                                                {intl.formatMessage({ id: 'groups.assignmentCount', defaultMessage: '{count, plural, one {# assignment} other {# assignments}}' }, { count: group.lessonCount })}
                                            </span>
                                        </div>

                                        <div className={styles.cardFooter}>
                                            <Button variant="secondary" size="sm" asChild>
                                                <Link to={`/groups/${group.id}`}>
                                                    {intl.formatMessage({ id: 'groups.open', defaultMessage: 'Open group' })}
                                                    <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
                                                </Link>
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <Modal
                isOpen={isCreateOpen}
                onClose={() => setIsCreateOpen(false)}
                ariaLabel={intl.formatMessage({ id: 'groups.createTitle', defaultMessage: 'Create a new group' })}
                size="sm"
            >
                <Modal.Header title={intl.formatMessage({ id: 'groups.createTitle', defaultMessage: 'Create a new group' })} onClose={() => setIsCreateOpen(false)} />
                <Modal.Body>
                    <form id="create-group-form" className={styles.modalForm} onSubmit={handleCreateSubmit}>
                        <div className={styles.field}>
                            <label htmlFor="group-name" className={styles.fieldLabel}>
                                {intl.formatMessage({ id: 'groups.name', defaultMessage: 'Group name' })}
                            </label>
                            <Input
                                id="group-name"
                                value={newName}
                                onChange={(e) => {
                                    setNewName(e.target.value);
                                    if (createError) setCreateError(null);
                                }}
                                placeholder={intl.formatMessage({ id: 'groups.namePlaceholder', defaultMessage: 'e.g. Intermediate B1 — Tuesday' })}
                                maxLength={120}
                                invalid={Boolean(createError)}
                                autoFocus
                            />
                        </div>

                        <div className={styles.field}>
                            <label htmlFor="group-level" className={styles.fieldLabel}>
                                {intl.formatMessage({ id: 'groups.level', defaultMessage: 'Target CEFR level' })}
                            </label>
                            <select
                                id="group-level"
                                className={styles.select}
                                value={newLevel}
                                onChange={(e) => setNewLevel(e.target.value)}
                            >
                                {CEFR_LEVELS.map((lvl) => (
                                    <option key={lvl} value={lvl}>
                                        {lvl}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className={styles.field}>
                            <label htmlFor="group-desc" className={styles.fieldLabel}>
                                {intl.formatMessage({ id: 'groups.description', defaultMessage: 'Description (optional)' })}
                            </label>
                            <Textarea
                                id="group-desc"
                                value={newDescription}
                                onChange={(e) => setNewDescription(e.target.value)}
                                placeholder={intl.formatMessage({ id: 'groups.descriptionPlaceholder', defaultMessage: 'Course notes, schedule, or focus topics...' })}
                                maxLength={500}
                            />
                        </div>

                        {createError && (
                            <p role="alert" className={styles.errorText}>
                                {createError}
                            </p>
                        )}
                    </form>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" type="button" onClick={() => setIsCreateOpen(false)}>
                        {intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}
                    </Button>
                    <Button
                        variant="accent"
                        type="submit"
                        form="create-group-form"
                        disabled={createLoading}
                    >
                        {createLoading ? intl.formatMessage({ id: 'groups.creating', defaultMessage: 'Creating...' }) : intl.formatMessage({ id: 'groups.create', defaultMessage: 'Create group' })}
                    </Button>
                </Modal.Footer>
            </Modal>
        </div>
    );
};

export default GroupsPage;
