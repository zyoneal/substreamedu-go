import { useTeacherCopy } from '../../locales/teacher';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
    AlertCircle,
    ArrowRight,
    BookOpen,
    KeyRound,
    Plus,
    Users,
} from 'lucide-react';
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
    const teacher = useTeacherCopy();
    usePixzenTheme();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const [groups, setGroups] = useState<LearningGroup[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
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
        setError(null);
        try {
            const list = await GroupService.listGroups();
            setGroups(list);
        } catch {
            setError('Unable to load your groups. Please try again.');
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
            setJoinError('Enter an invite code from your teacher.');
            return;
        }
        setJoinLoading(true);
        setJoinError(null);
        try {
            const result = await GroupService.joinByCode(trimmed);
            setJoinCode('');
            navigate(`/groups/${result.group.id}`);
        } catch (err) {
            setJoinError(getErrorMessage(err, 'Invalid invite code. Please check with your teacher.'));
        } finally {
            setJoinLoading(false);
        }
    };

    const handleCreateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newName.trim();
        if (!trimmed) {
            setCreateError('Group name is required.');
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
            setCreateError(getErrorMessage(err, 'Could not create group. Please try again.'));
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
                    title="Groups"
                    subtitle="Create a class, share a join code with students, assign lessons, and follow vocabulary progress."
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
                                Create group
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
                                Join a group with a code
                            </CardTitle>
                            <CardDescription>
                                Enter the 8-character class code shared by your teacher to connect immediately.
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
                                        placeholder="e.g. AB23-CD45"
                                        aria-label="Class invite code"
                                        className={styles.codeInput}
                                        invalid={Boolean(joinError)}
                                        disabled={joinLoading}
                                    />
                                    <Button type="submit" variant="primary" disabled={joinLoading}>
                                        {joinLoading ? 'Joining...' : 'Join group'}
                                    </Button>
                                </div>
                                {joinError && (
                                    <p role="alert" className={styles.errorText}>
                                        {joinError}
                                    </p>
                                )}
                                {!isTeacherAnywhere && (
                                    <p className={styles.privacyHint}>
                                        By joining a group, your teacher will see your vocabulary count, review activity, and lesson progress. You can leave at any time.
                                    </p>
                                )}
                            </form>
                        </CardContent>
                    </Card>

                    {/* Groups list */}
                    {hasBothRoles && (
                        <div className={styles.filterBar}>
                            <SegmentedControl
                                ariaLabel="Filter groups"
                                value={filter}
                                onChange={(val) => setFilter(val as FilterTab)}
                                options={[
                                    { value: 'all', label: 'All' },
                                    { value: 'teacher', label: 'Teaching' },
                                    { value: 'student', label: 'Enrolled' },
                                ]}
                            />
                        </div>
                    )}

                    {loading ? (
                        <div className={styles.grid} aria-busy="true" aria-label="Loading groups">
                            <Skeleton variant="card" />
                            <Skeleton variant="card" />
                        </div>
                    ) : error ? (
                        <Card>
                            <CardContent className={styles.emptyWrap}>
                                <EmptyState
                                    icon={<AlertCircle size={20} strokeWidth={1.75} />}
                                    title="Could not load groups"
                                    description={error}
                                    action={
                                        <Button variant="primary" onClick={loadGroups}>
                                            Try again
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
                                    title="No groups yet"
                                    description="Create your first class to get a student invite code, or join an existing group using a code above."
                                    action={
                                        <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
                                            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                                            Create group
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
                                                {group.myRole === 'teacher' ? 'Teacher' : 'Student'}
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
                                                {group.memberCount} {group.memberCount === 1 ? 'member' : 'members'}
                                            </span>
                                            <span className={styles.metaStat}>
                                                <BookOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                                                {group.lessonCount} {group.lessonCount === 1 ? 'assignment' : 'assignments'}
                                            </span>
                                        </div>

                                        <div className={styles.cardFooter}>
                                            <Button variant="secondary" size="sm" asChild>
                                                <Link to={`/groups/${group.id}`}>
                                                    Open group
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
                ariaLabel="Create a new group"
                size="sm"
            >
                <Modal.Header title="Create a new group" onClose={() => setIsCreateOpen(false)} />
                <Modal.Body>
                    <form id="create-group-form" className={styles.modalForm} onSubmit={handleCreateSubmit}>
                        <div className={styles.field}>
                            <label htmlFor="group-name" className={styles.fieldLabel}>
                                Group name
                            </label>
                            <Input
                                id="group-name"
                                value={newName}
                                onChange={(e) => {
                                    setNewName(e.target.value);
                                    if (createError) setCreateError(null);
                                }}
                                placeholder="e.g. Intermediate B1 — Tuesday"
                                maxLength={120}
                                invalid={Boolean(createError)}
                                autoFocus
                            />
                        </div>

                        <div className={styles.field}>
                            <label htmlFor="group-level" className={styles.fieldLabel}>
                                Target CEFR level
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
                                Description (optional)
                            </label>
                            <Textarea
                                id="group-desc"
                                value={newDescription}
                                onChange={(e) => setNewDescription(e.target.value)}
                                placeholder="Course notes, schedule, or focus topics..."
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
                        Cancel
                    </Button>
                    <Button
                        variant="accent"
                        type="submit"
                        form="create-group-form"
                        disabled={createLoading}
                    >
                        {createLoading ? 'Creating...' : 'Create group'}
                    </Button>
                </Modal.Footer>
            </Modal>
        </div>
    );
};

export default GroupsPage;
