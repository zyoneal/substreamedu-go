import { useStudioCopy } from '../../locales/lessonStudio';
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
    AlertCircle,
    ArrowLeft,
    ArrowUpRight,
    BookOpen,
    Calendar,
    Check,
    Download,
    KeyRound,
    Layers,
    LogOut,
    PenTool,
    Play,
    Plus,
    RefreshCw,
    Trash2,
    UserMinus,
    Users,
} from 'lucide-react';
import {
    AssignmentAttemptSummary,
    AssignmentItem,
    GroupDetail,
    GroupMemberProgress,
    GroupService,
    WordSet,
    WordSetItem,
    WordSetItemInput,
} from '../../services/GroupService';
import { DictionaryService } from '../../services/DictionaryService';
import { LessonResponse, LessonService } from '../../services/LessonService';
import { YouTubeService, extractRawYouTubeId } from '../../services/YouTubeService';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    ConfirmModal,
    CopyButton,
    EmptyState,
    Input,
    Modal,
    PageHeader,
    Row,
    RowList,
    SegmentedControl,
    Skeleton,
    Textarea,
} from '../ui';
import { GroupBoardPanel } from './GroupBoardPanel';
import { getProfileInitial } from '../ProfilePage/avatarUtils';
import styles from './GroupDetailPage.module.css';

const formatShortDate = (iso?: string): string => {
    if (!iso) return 'No activity yet';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'No activity yet';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const isOverdue = (dueAt?: string, status?: string): boolean => {
    if (!dueAt || status === 'completed') return false;
    const due = new Date(dueAt);
    return !Number.isNaN(due.getTime()) && due.getTime() < Date.now();
};

const escapeCsvCell = (val: string | number | boolean): string => {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
};

const parseManualWordLines = (raw: string): WordSetItemInput[] => {
    return raw
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
            const sepMatch = line.match(/\s+[-—–]\s+|\s*\|\s*|\t/);
            if (sepMatch && sepMatch.index !== undefined) {
                const text = line.slice(0, sepMatch.index).trim();
                const translation = line.slice(sepMatch.index + sepMatch[0].length).trim();
                return { text, translation };
            }
            return { text: line, translation: '' };
        })
        .filter((it) => it.text.length > 0);
};

const renderAttemptBadge = (attempt?: AssignmentAttemptSummary, dueAt?: string) => {
    const status = attempt?.status || 'not_started';
    if (status === 'completed') {
        const scoreLabel =
            typeof attempt?.score === 'number' && typeof attempt?.maxScore === 'number' && attempt.maxScore > 0
                ? `Completed · ${attempt.score}/${attempt.maxScore}`
                : 'Completed';
        return <Badge variant="success">{scoreLabel}</Badge>;
    }
    if (isOverdue(dueAt, status)) {
        return <Badge variant="danger">Overdue</Badge>;
    }
    if (status === 'opened') {
        return <Badge variant="warning">In progress</Badge>;
    }
    return <Badge variant="default">Not started</Badge>;
};

const GroupDetailPage: React.FC = () => {
    const copy = useStudioCopy();
    usePixzenTheme();
    const { groupId } = useParams<{ groupId: string }>();
    const navigate = useNavigate();

    const [detail, setDetail] = useState<GroupDetail | null>(null);
    const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
    const [wordSets, setWordSets] = useState<WordSet[]>([]);
    const [activeTab, setActiveTab] = useState<'overview' | 'board'>('overview');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Actions state
    const [regenerating, setRegenerating] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<AssignmentItem | 'group' | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
    const [memberToRemove, setMemberToRemove] = useState<GroupMemberProgress | null>(null);
    const [busyAction, setBusyAction] = useState(false);

    // Create assignment modal
    const [assignModalOpen, setAssignModalOpen] = useState(false);
    const [myLessons, setMyLessons] = useState<LessonResponse[]>([]);
    const [lessonsLoading, setLessonsLoading] = useState(false);
    const [selectedLessonId, setSelectedLessonId] = useState('');
    const [assignmentTitle, setAssignmentTitle] = useState('');
    const [assignmentInstructions, setAssignmentInstructions] = useState('');
    const [assignmentDueDate, setAssignmentDueDate] = useState('');
    const [creatingAssignment, setCreatingAssignment] = useState(false);

    // Word sets modal & adopt state
    const [wordSetModalOpen, setWordSetModalOpen] = useState(false);
    const [wordSetMode, setWordSetMode] = useState<'lesson' | 'manual'>('manual');
    const [wordSetTitle, setWordSetTitle] = useState('');
    const [wordSetLessonId, setWordSetLessonId] = useState('');
    const [wordSetManualText, setWordSetManualText] = useState('');
    const [creatingWordSet, setCreatingWordSet] = useState(false);
    const [wordSetError, setWordSetError] = useState<string | null>(null);
    const [adoptingSetId, setAdoptingSetId] = useState<string | null>(null);
    const [adoptedFeedback, setAdoptedFeedback] = useState<Record<string, string>>({});
    const [savingWordId, setSavingWordId] = useState<string | null>(null);
    const [personalWords, setPersonalWords] = useState<Record<string, { id: number; resourceName: string }>>({});

    const buildPersonalWordsMap = (items: Array<{ id?: number; highlightedText?: string; resourceName?: string }>) => {
        const map: Record<string, { id: number; resourceName: string }> = {};
        for (const it of items) {
            const key = (it.highlightedText || '').trim().toLowerCase();
            if (key && typeof it.id === 'number') {
                map[key] = { id: it.id, resourceName: it.resourceName || 'default' };
            }
        }
        return map;
    };

    const refreshPersonalWords = useCallback(async () => {
        try {
            const items = await DictionaryService.fetchDictionaryItemsByUser();
            setPersonalWords(buildPersonalWordsMap(items));
        } catch {
            // Non-blocking
        }
    }, []);

    const loadDetail = useCallback(async () => {
        if (!groupId) return;
        setLoading(true);
        setError(null);
        try {
            const [groupData, assignmentList, setList, myDictItems] = await Promise.all([
                GroupService.getGroupDetail(groupId),
                GroupService.listGroupAssignments(groupId).catch(() => []),
                GroupService.listGroupWordSets(groupId).catch(() => []),
                DictionaryService.fetchDictionaryItemsByUser().catch(() => []),
            ]);
            setDetail(groupData);
            setAssignments(assignmentList);
            setWordSets(setList);
            setPersonalWords(buildPersonalWordsMap(myDictItems));

            const unresolvedSets = setList.filter((ws) => Boolean(extractRawYouTubeId(ws.title)));
            if (unresolvedSets.length > 0) {
                Promise.all(
                    unresolvedSets.map(async (ws) => ({
                        id: ws.id,
                        title: await YouTubeService.resolveTitleIfYouTubeId(ws.title),
                    }))
                )
                    .then((resolved) => {
                        const titleById = new Map(resolved.map((r) => [r.id, r.title]));
                        setWordSets((prev) =>
                            prev.map((ws) => {
                                const nextTitle = titleById.get(ws.id);
                                return nextTitle && nextTitle !== ws.title ? { ...ws, title: nextTitle } : ws;
                            })
                        );
                    })
                    .catch(() => {});
            }
        } catch {
            setError('Could not load this group. You may not have access to it.');
        } finally {
            setLoading(false);
        }
    }, [groupId]);

    useEffect(() => {
        setDeleteTarget(null);
        setDeleteError(null);
        loadDetail();
    }, [loadDetail]);

    const ensureMyLessonsLoaded = async () => {
        if (myLessons.length > 0) return;
        setLessonsLoading(true);
        try {
            const list = await LessonService.getMyLessons();
            setMyLessons(list);
            if (list.length > 0) {
                setSelectedLessonId((prev) => prev || list[0].id);
                setWordSetLessonId((prev) => prev || list[0].id);
            }
        } catch {
            setMyLessons([]);
        } finally {
            setLessonsLoading(false);
        }
    };

    const openAssignModal = async () => {
        setAssignModalOpen(true);
        await ensureMyLessonsLoaded();
    };

    const openWordSetModal = async () => {
        setWordSetError(null);
        setWordSetModalOpen(true);
        await ensureMyLessonsLoaded();
    };

    const handleRegenerateCode = async () => {
        if (!groupId) return;
        setRegenerating(true);
        try {
            const nextCode = await GroupService.regenerateInviteCode(groupId);
            setDetail((prev) =>
                prev ? { ...prev, group: { ...prev.group, inviteCode: nextCode } } : prev
            );
        } finally {
            setRegenerating(false);
        }
    };

    const deletingGroup = deleteTarget === 'group';
    const selectedTask = deleteTarget && deleteTarget !== 'group' ? deleteTarget : null;
    const task = selectedTask && assignments.find(item => item.id === selectedTask.id);
    const protectedWork = (task ? [task] : assignments).some(item =>
        (item.completedCount ?? 0) > 0 || (item.openedCount ?? 0) > 0
        || item.attempts?.some(attempt => attempt.status !== 'not_started')
    );
    const deleteLabel = deletingGroup ? copy.deleteClass : copy.deleteTask;
    const blocked = protectedWork || !!deleteError || (!!selectedTask && !task);

    const handleDelete = async () => {
        if (!groupId || !deleteTarget || busyAction || blocked || detail?.group.id !== groupId) return;
        setBusyAction(true);
        try {
            if (task) {
                await GroupService.deleteAssignment(groupId, task.id);
                await loadDetail();
            } else if (deletingGroup) {
                await GroupService.deleteGroup(groupId);
                navigate('/groups');
            }
            setDeleteTarget(null);
        } catch (err) {
            const conflict = (err as { response?: { status?: number } })?.response?.status === 409;
            setDeleteError(conflict ? copy.attemptsProtected : copy.deleteFailed);
            if (conflict) await loadDetail();
        } finally {
            setBusyAction(false);
        }
    };

    const handleLeaveGroup = async () => {
        if (!groupId) return;
        setBusyAction(true);
        try {
            await GroupService.leaveGroup(groupId);
            navigate('/groups');
        } finally {
            setBusyAction(false);
            setConfirmLeaveOpen(false);
        }
    };

    const handleRemoveMember = async () => {
        if (!groupId || !memberToRemove) return;
        setBusyAction(true);
        try {
            await GroupService.removeMember(groupId, memberToRemove.userId);
            setMemberToRemove(null);
            await loadDetail();
        } finally {
            setBusyAction(false);
        }
    };

    const handleCreateAssignment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!groupId || !selectedLessonId) return;
        setCreatingAssignment(true);
        try {
            let dueAtISO: string | undefined;
            if (assignmentDueDate) {
                const parsed = new Date(`${assignmentDueDate}T23:59:59`);
                if (!Number.isNaN(parsed.getTime())) {
                    dueAtISO = parsed.toISOString();
                }
            }
            await GroupService.createAssignment(groupId, {
                lessonId: selectedLessonId,
                title: assignmentTitle.trim() || undefined,
                instructions: assignmentInstructions.trim() || undefined,
                dueAt: dueAtISO,
            });
            setAssignModalOpen(false);
            setAssignmentTitle('');
            setAssignmentInstructions('');
            setAssignmentDueDate('');
            await loadDetail();
        } finally {
            setCreatingAssignment(false);
        }
    };

    const handleCreateWordSet = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!groupId) return;
        setWordSetError(null);
        setCreatingWordSet(true);
        try {
            if (wordSetMode === 'lesson') {
                if (!wordSetLessonId) {
                    setWordSetError('Select a saved lesson.');
                    return;
                }
                await GroupService.createWordSet(groupId, {
                    title: wordSetTitle.trim() || undefined,
                    sourceLessonId: wordSetLessonId,
                });
            } else {
                const parsed = parseManualWordLines(wordSetManualText);
                if (parsed.length === 0) {
                    setWordSetError('Enter at least one word (e.g. resilient - стійкий).');
                    return;
                }
                await GroupService.createWordSet(groupId, {
                    title: wordSetTitle.trim() || 'Class vocabulary',
                    items: parsed,
                });
            }
            setWordSetModalOpen(false);
            setWordSetTitle('');
            setWordSetManualText('');
            await loadDetail();
        } catch (err: unknown) {
            const apiErr = err as { response?: { data?: { message?: string } } };
            setWordSetError(apiErr?.response?.data?.message || 'Could not create word set.');
        } finally {
            setCreatingWordSet(false);
        }
    };

    const handleDeleteWordSet = async (wordSetId: string) => {
        if (!groupId) return;
        await GroupService.deleteWordSet(groupId, wordSetId);
        await loadDetail();
    };

    const handleAdoptWordSet = async (wordSetId: string) => {
        setAdoptingSetId(wordSetId);
        try {
            const res = await GroupService.adoptWordSet(wordSetId);
            const msg =
                res.adoptedCount > 0
                    ? `Added ${res.adoptedCount} ${res.adoptedCount === 1 ? 'word' : 'words'} to your FSRS deck`
                    : 'All words are already in your deck';
            setAdoptedFeedback((prev) => ({ ...prev, [wordSetId]: msg }));
            await refreshPersonalWords();
        } finally {
            setAdoptingSetId(null);
        }
    };

    const handleToggleSingleWord = async (wsTitle: string, item: WordSetItem) => {
        if (savingWordId === item.id) return;
        const key = item.text.trim().toLowerCase();
        const existing = personalWords[key];
        setSavingWordId(item.id);
        try {
            if (existing) {
                await DictionaryService.deleteDictionaryItem(
                    encodeURIComponent(existing.resourceName || 'default'),
                    existing.id
                );
                setPersonalWords((prev) => {
                    const next = { ...prev };
                    delete next[key];
                    return next;
                });
            } else {
                const resourceName = detail?.group.name ? `Class: ${detail.group.name}` : wsTitle;
                await DictionaryService.importDictionaryWords(resourceName, [
                    {
                        word: item.text,
                        translation: item.translation || undefined,
                        definition: item.definition || undefined,
                        context: item.context || undefined,
                    },
                ]);
                await refreshPersonalWords();
            }
        } catch {
            // Keep button retryable on network failure
        } finally {
            setSavingWordId(null);
        }
    };

    const handleExportCsv = () => {
        if (!detail) return;
        const header = [
            'Email',
            'Role',
            'Total Words',
            'Learning Words',
            'Mastered Words',
            'Reviews (7d)',
            'Overdue Assignments',
            'At Risk',
            'Last Active',
        ];
        const rows = detail.members
            .filter((m) => m.role !== 'teacher')
            .map((m) => [
            m.email,
            m.role,
            m.totalWords,
            m.learningWords,
            m.masteredWords,
            m.reviewsLast7Days,
            m.overdueCount ?? 0,
            m.isAtRisk ? 'yes' : 'no',
            m.lastActiveAt || '',
        ]);
        const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${detail.group.name.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase()}_progress.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const isTeacher = detail?.myRole === 'teacher';
    const studentMembers = (detail?.members || []).filter((m) => m.role !== 'teacher');
    const inviteCode = detail?.group.inviteCode || '';
    const inviteLink =
        typeof window !== 'undefined' && inviteCode
            ? `${window.location.origin}/groups?join=${encodeURIComponent(inviteCode)}`
            : '';

    return (
        <div className={styles.page}>
            <div className={`${styles.container} ${activeTab === 'board' ? styles.containerWide : ''}`}>
                <Link to="/groups" className={styles.backLink}>
                    <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                    All groups
                </Link>

                {loading ? (
                    <div className={styles.stack} aria-busy="true" aria-label="Loading group">
                        <Skeleton variant="card" />
                        <Skeleton variant="card" />
                    </div>
                ) : error || !detail ? (
                    <Card>
                        <CardContent className={styles.emptyWrap}>
                            <EmptyState
                                icon={<AlertCircle size={20} strokeWidth={1.75} />}
                                title="Group unavailable"
                                description={error || 'This group could not be found.'}
                                action={
                                    <Button variant="primary" asChild>
                                        <Link to="/groups">Back to groups</Link>
                                    </Button>
                                }
                            />
                        </CardContent>
                    </Card>
                ) : (
                    <>
                        <PageHeader
                            title={
                                <span className={styles.titleRow}>
                                    <span>{detail.group.name}</span>
                                    <Badge variant="cefr">{detail.group.targetLevel || 'B1'}</Badge>
                                    <Badge variant={isTeacher ? 'accent' : 'default'}>
                                        {isTeacher ? 'Teacher' : 'Student'}
                                    </Badge>
                                </span>
                            }
                            subtitle={
                                detail.group.description ||
                                `${detail.members.length} ${detail.members.length === 1 ? 'member' : 'members'} · ${assignments.length} ${assignments.length === 1 ? 'assignment' : 'assignments'}`
                            }
                            actions={
                                <div className={styles.rowActions}>
                                    <Button
                                        variant={activeTab === 'board' ? 'primary' : 'secondary'}
                                        onClick={() => setActiveTab(activeTab === 'board' ? 'overview' : 'board')}
                                    >
                                        <PenTool size={16} strokeWidth={1.75} aria-hidden="true" />
                                        {activeTab === 'board' ? 'Back to overview' : 'Whiteboard'}
                                    </Button>
                                    {isTeacher ? (
                                        <Button variant="secondary" onClick={() => setDeleteTarget('group')}>
                                            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                                            {copy.deleteClass}
                                        </Button>
                                    ) : (
                                        <Button variant="secondary" onClick={() => setConfirmLeaveOpen(true)}>
                                            <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                                            Leave group
                                        </Button>
                                    )}
                                </div>
                            }
                        />

                        <div className={styles.tabBar}>
                            <SegmentedControl
                                ariaLabel="Group workspace section"
                                value={activeTab}
                                onChange={(val) => setActiveTab(val as 'overview' | 'board')}
                                options={[
                                    { value: 'overview', label: 'Lessons, Words & Students' },
                                    { value: 'board', label: 'Whiteboard' },
                                ]}
                            />
                        </div>

                        {activeTab === 'board' && groupId ? (
                            <GroupBoardPanel
                                groupId={groupId}
                                groupName={detail.group.name}
                                isTeacher={isTeacher}
                                assignments={assignments}
                                wordSets={wordSets}
                            />
                        ) : (
                        <div className={styles.stack}>
                            {/* Teacher Invite Code */}
                            {isTeacher && inviteCode && (
                                <Card>
                                    <CardHeader>
                                        <CardTitle className={styles.titleWithIcon}>
                                            <KeyRound size={16} strokeWidth={1.75} aria-hidden="true" />
                                            Student invite code
                                        </CardTitle>
                                        <CardDescription>
                                            Share this code or invite link with your students so they can connect to this class.
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <div className={styles.invitePanel}>
                                            <code className={styles.bigCode}>{inviteCode}</code>
                                            <div className={styles.inviteActions}>
                                                <CopyButton text={inviteCode} label="Copy code" />
                                                {inviteLink && (
                                                    <CopyButton text={inviteLink} label="Copy invite link" />
                                                )}
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={handleRegenerateCode}
                                                    disabled={regenerating}
                                                >
                                                    <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
                                                    {regenerating ? 'Updating...' : 'Regenerate'}
                                                </Button>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}

                            {/* Video Lesson (Teacher launches video player bound to this group) */}
                            {isTeacher && groupId && (
                                <Card>
                                    <CardHeader className={styles.sectionHeader}>
                                        <div>
                                            <CardTitle className={styles.titleWithIcon}>
                                                <Play size={16} strokeWidth={1.75} aria-hidden="true" />
                                                Video lesson
                                            </CardTitle>
                                            <CardDescription>
                                                Open any YouTube video or local file with subtitles. Words and phrases you highlight and save during the lesson are added straight to this group instead of your personal dictionary.
                                            </CardDescription>
                                        </div>
                                        <Button variant="primary" size="sm" asChild>
                                            <Link
                                                to={`/videos?groupId=${encodeURIComponent(groupId)}&groupName=${encodeURIComponent(detail.group.name)}`}
                                            >
                                                <Play size={14} strokeWidth={1.75} aria-hidden="true" />
                                                Open video lesson
                                            </Link>
                                        </Button>
                                    </CardHeader>
                                </Card>
                            )}

                            {/* Existing Assignments (shown only when present) */}
                            {assignments.length > 0 && (
                            <Card>
                                <CardHeader className={styles.sectionHeader}>
                                    <div>
                                        <CardTitle className={styles.titleWithIcon}>
                                            <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" />
                                            Assignments
                                        </CardTitle>
                                        <CardDescription>
                                            {isTeacher
                                                ? 'Assign lessons with optional deadlines and track student completion and scores.'
                                                : 'Complete your assigned lessons and submit your answers.'}
                                        </CardDescription>
                                    </div>
                                    {isTeacher && (
                                        <Button variant="secondary" size="sm" onClick={openAssignModal}>
                                            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                                            Assign homework
                                        </Button>
                                    )}
                                </CardHeader>
                                <CardContent>
                                    <div className={styles.assignmentList}>
                                        {assignments.map((assignment) => {
                                            const lessonUrl = isTeacher
                                                ? `/lesson/${assignment.shareToken}`
                                                : `/lesson/${assignment.shareToken}?assignmentId=${assignment.id}`;
                                            return (
                                                <div key={assignment.id} className={styles.assignmentBlock}>
                                                    <div className={styles.assignmentTop}>
                                                        <div className={styles.assignmentInfo}>
                                                            <div className={styles.assignmentTitleRow}>
                                                                <Badge variant="cefr">{assignment.targetLevel}</Badge>
                                                                <span className={styles.assignmentTitle}>
                                                                    {assignment.title}
                                                                </span>
                                                                {!isTeacher &&
                                                                    renderAttemptBadge(
                                                                        assignment.myAttempt,
                                                                        assignment.dueAt
                                                                    )}
                                                            </div>
                                                            {assignment.instructions && (
                                                                <p className={styles.assignmentInstructions}>
                                                                    {assignment.instructions}
                                                                </p>
                                                            )}
                                                            <div className={styles.assignmentMeta}>
                                                                {assignment.dueAt && (
                                                                    <span className={styles.metaChip}>
                                                                        <Calendar size={13} strokeWidth={1.75} aria-hidden="true" />
                                                                        Due {formatShortDate(assignment.dueAt)}
                                                                    </span>
                                                                )}
                                                                {isTeacher && (
                                                                    <span className={styles.metaChip}>
                                                                        {assignment.completedCount ?? 0} / {assignment.totalStudents ?? 0} completed
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className={styles.rowActions}>
                                                            <Button
                                                                variant={isTeacher || assignment.myAttempt?.status === 'completed' ? 'secondary' : 'primary'}
                                                                size="sm"
                                                                asChild
                                                            >
                                                                <Link to={lessonUrl}>
                                                                    {isTeacher ? 'Preview' : assignment.myAttempt?.status === 'completed' ? copy.viewResult : copy.openTask}
                                                                    <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
                                                                </Link>
                                                            </Button>
                                                            {isTeacher && (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    aria-label={`${copy.deleteLabel} ${assignment.title}`}
                                                                    onClick={() => setDeleteTarget(assignment)}
                                                                    disabled={busyAction}
                                                                >
                                                                    <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {isTeacher && assignment.attempts && assignment.attempts.length > 0 && (
                                                        <div className={styles.attemptMatrix}>
                                                            {assignment.attempts.map((att) => (
                                                                <div key={att.userId} className={styles.attemptRow}>
                                                                    <span className={styles.attemptEmail}>
                                                                        {att.email || 'Student'}
                                                                    </span>
                                                                    {renderAttemptBadge(att, assignment.dueAt)}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </CardContent>
                            </Card>
                            )}

                            {/* Shared Word Sets */}
                            <Card>
                                <CardHeader className={styles.sectionHeader}>
                                    <div>
                                        <CardTitle className={styles.titleWithIcon}>
                                            <Layers size={16} strokeWidth={1.75} aria-hidden="true" />
                                            Shared word sets
                                        </CardTitle>
                                        <CardDescription>
                                            {isTeacher
                                                ? 'Publish vocabulary packs for students to add to their FSRS deck in one click and spot hard words.'
                                                : 'Add class vocabulary sets directly to your spaced-repetition deck.'}
                                        </CardDescription>
                                    </div>
                                    {isTeacher && (
                                        <Button variant="secondary" size="sm" onClick={openWordSetModal}>
                                            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                                            Add word set
                                        </Button>
                                    )}
                                </CardHeader>
                                <CardContent>
                                    {wordSets.length === 0 ? (
                                        <EmptyState
                                            icon={<Layers size={20} strokeWidth={1.75} />}
                                            title="No word sets yet"
                                            description={
                                                isTeacher
                                                    ? 'Extract vocabulary from any saved lesson or paste a list of words for your class.'
                                                    : 'Your teacher has not published any vocabulary sets yet.'
                                            }
                                            action={
                                                isTeacher ? (
                                                    <Button variant="secondary" size="sm" onClick={openWordSetModal}>
                                                        Add word set
                                                    </Button>
                                                ) : undefined
                                            }
                                        />
                                    ) : (
                                        <div className={styles.assignmentList}>
                                            {wordSets.map((ws) => (
                                                <div key={ws.id} className={styles.assignmentBlock}>
                                                    <div className={styles.assignmentTop}>
                                                        <div className={styles.assignmentInfo}>
                                                            <div className={styles.assignmentTitleRow}>
                                                                <span className={styles.assignmentTitle}>{ws.title}</span>
                                                                <Badge variant="default">
                                                                    {ws.items.length} {ws.items.length === 1 ? 'word' : 'words'}
                                                                </Badge>
                                                            </div>
                                                            {adoptedFeedback[ws.id] && (
                                                                <span className={styles.successNote}>
                                                                    {adoptedFeedback[ws.id]}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className={styles.rowActions}>
                                                            {!isTeacher && (
                                                                <Button
                                                                    variant="primary"
                                                                    size="sm"
                                                                    onClick={() => handleAdoptWordSet(ws.id)}
                                                                    disabled={adoptingSetId === ws.id}
                                                                >
                                                                    {adoptingSetId === ws.id ? 'Adding...' : 'Add to my FSRS deck'}
                                                                </Button>
                                                            )}
                                                            {isTeacher && (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    aria-label={`Delete ${ws.title}`}
                                                                    onClick={() => handleDeleteWordSet(ws.id)}
                                                                >
                                                                    <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className={styles.wordChips}>
                                                        {ws.items.map((item) => {
                                                            const inMyDict = Boolean(personalWords[item.text.trim().toLowerCase()]);
                                                            const isSavingItem = savingWordId === item.id;
                                                            return (
                                                            <div key={item.id} className={styles.wordRow}>
                                                                <div className={styles.wordMain}>
                                                                    <span className={styles.wordText}>{item.text}</span>
                                                                    {item.cefr && <Badge variant="cefr">{item.cefr}</Badge>}
                                                                    {(item.translation || item.definition) && (
                                                                        <span className={styles.wordTrans}>
                                                                            — {item.translation || item.definition}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className={styles.wordStats}>
                                                                    {isTeacher && (item.strugglingCount ?? 0) > 0 && (
                                                                        <Badge variant="danger">
                                                                            Hard ({item.strugglingCount})
                                                                        </Badge>
                                                                    )}
                                                                    {isTeacher && (
                                                                        <span className={styles.metaChip}>
                                                                            {item.adoptedCount ?? 0} saved · {item.masteredCount ?? 0} mastered
                                                                        </span>
                                                                    )}
                                                                    <Button
                                                                        variant={inMyDict ? 'ghost' : 'secondary'}
                                                                        size="icon"
                                                                        aria-label={
                                                                            inMyDict
                                                                                ? `Remove ${item.text} from your dictionary`
                                                                                : `Add ${item.text} to your FSRS deck`
                                                                        }
                                                                        title={
                                                                            inMyDict
                                                                                ? 'In your dictionary — click to remove'
                                                                                : 'Add to my FSRS deck'
                                                                        }
                                                                        onClick={() => handleToggleSingleWord(ws.title, item)}
                                                                        disabled={isSavingItem}
                                                                    >
                                                                        {inMyDict ? (
                                                                            <Check size={14} strokeWidth={2} aria-hidden="true" />
                                                                        ) : (
                                                                            <Plus size={14} strokeWidth={2} aria-hidden="true" />
                                                                        )}
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>

                            {/* Members & Progress */}
                            <Card>
                                <CardHeader className={styles.sectionHeader}>
                                    <div>
                                        <CardTitle className={styles.titleWithIcon}>
                                            <Users size={16} strokeWidth={1.75} aria-hidden="true" />
                                            {isTeacher ? 'Students and progress' : 'Class members'}
                                        </CardTitle>
                                        <CardDescription>
                                            {isTeacher
                                                ? 'Live vocabulary and review progress from each student’s dictionary.'
                                                : 'Teacher and classmates connected to this group.'}
                                        </CardDescription>
                                    </div>
                                    {isTeacher && studentMembers.length > 0 && (
                                        <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                                            <Download size={16} strokeWidth={1.75} aria-hidden="true" />
                                            Export CSV
                                        </Button>
                                    )}
                                </CardHeader>
                                <CardContent>
                                    {studentMembers.length === 0 ? (
                                        <EmptyState
                                            icon={<Users size={20} strokeWidth={1.75} />}
                                            title="No students yet"
                                            description={
                                                isTeacher
                                                    ? 'Share the invite code above so students can join this group.'
                                                    : 'No other students have joined this group yet.'
                                            }
                                        />
                                    ) : (
                                    <RowList>
                                        {studentMembers.map((member) => {
                                            const showStats = isTeacher || member.totalWords > 0 || member.reviewsLast7Days > 0;
                                            const primaryLabel = member.displayName?.trim() || member.email || 'Student';
                                            return (
                                                <Row
                                                    key={member.userId}
                                                    leading={
                                                        <div className={styles.memberAvatar} aria-hidden="true">
                                                            {member.avatarUrl ? (
                                                                <img
                                                                    src={member.avatarUrl}
                                                                    alt=""
                                                                    className={styles.memberAvatarImage}
                                                                />
                                                            ) : (
                                                                <span>{getProfileInitial(member.displayName, member.email)}</span>
                                                            )}
                                                        </div>
                                                    }
                                                    title={
                                                        <span className={styles.memberTitle}>
                                                            <span>{primaryLabel}</span>
                                                            {isTeacher && member.isAtRisk && (
                                                                <Badge variant="danger">At risk</Badge>
                                                            )}
                                                        </span>
                                                    }
                                                    subtitle={
                                                        showStats
                                                            ? `${member.totalWords.toLocaleString()} words · ${member.learningWords.toLocaleString()} learning · ${member.masteredWords.toLocaleString()} mastered · ${member.reviewsLast7Days} reviews (7d) · ${formatShortDate(member.lastActiveAt)}`
                                                            : `Joined ${formatShortDate(member.joinedAt)}`
                                                    }
                                                    trailing={
                                                        isTeacher ? (
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label={`Remove ${primaryLabel}`}
                                                                onClick={() => setMemberToRemove(member)}
                                                            >
                                                                <UserMinus size={16} strokeWidth={1.75} aria-hidden="true" />
                                                            </Button>
                                                        ) : undefined
                                                    }
                                                />
                                            );
                                        })}
                                    </RowList>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                        )}
                    </>
                )}
            </div>

            {/* Create Assignment Modal */}
            <Modal
                isOpen={assignModalOpen}
                onClose={() => setAssignModalOpen(false)}
                ariaLabel="Assign homework"
                size="md"
            >
                <Modal.Header title="Assign homework" onClose={() => setAssignModalOpen(false)} />
                <Modal.Body>
                    {lessonsLoading ? (
                        <div className={styles.stack}>
                            <Skeleton variant="line" />
                            <Skeleton variant="line" />
                        </div>
                    ) : myLessons.length === 0 ? (
                        <EmptyState
                            icon={<BookOpen size={20} strokeWidth={1.75} />}
                            title="No saved lessons yet"
                            description="Generate and save a lesson in Video Player Lesson Studio first, then assign it here."
                            action={
                                <Button variant="primary" asChild>
                                    <Link to="/videos">Open Video Player</Link>
                                </Button>
                            }
                        />
                    ) : (
                        <form id="create-assignment-form" className={styles.modalForm} onSubmit={handleCreateAssignment}>
                            <div className={styles.field}>
                                <label htmlFor="assign-lesson" className={styles.fieldLabel}>
                                    Lesson
                                </label>
                                <select
                                    id="assign-lesson"
                                    className={styles.select}
                                    value={selectedLessonId}
                                    onChange={(e) => setSelectedLessonId(e.target.value)}
                                    required
                                >
                                    {myLessons.map((lesson) => (
                                        <option key={lesson.id} value={lesson.id}>
                                            [{lesson.target_level || 'B1'}] {lesson.title}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="assign-title" className={styles.fieldLabel}>
                                    Custom title (optional)
                                </label>
                                <Input
                                    id="assign-title"
                                    value={assignmentTitle}
                                    onChange={(e) => setAssignmentTitle(e.target.value)}
                                    placeholder="Leave blank to use lesson title"
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="assign-due" className={styles.fieldLabel}>
                                    Due date (optional)
                                </label>
                                <Input
                                    id="assign-due"
                                    type="date"
                                    value={assignmentDueDate}
                                    onChange={(e) => setAssignmentDueDate(e.target.value)}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="assign-instructions" className={styles.fieldLabel}>
                                    Instructions for students (optional)
                                </label>
                                <Textarea
                                    id="assign-instructions"
                                    value={assignmentInstructions}
                                    onChange={(e) => setAssignmentInstructions(e.target.value)}
                                    placeholder="Watch the clip, complete comprehension & grammar exercises, and save 5 new phrases."
                                />
                            </div>
                        </form>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" type="button" onClick={() => setAssignModalOpen(false)}>
                        Cancel
                    </Button>
                    {myLessons.length > 0 && (
                        <Button
                            variant="accent"
                            type="submit"
                            form="create-assignment-form"
                            disabled={creatingAssignment || !selectedLessonId}
                        >
                            {creatingAssignment ? 'Assigning...' : 'Assign homework'}
                        </Button>
                    )}
                </Modal.Footer>
            </Modal>

            {/* Create Word Set Modal */}
            <Modal
                isOpen={wordSetModalOpen}
                onClose={() => setWordSetModalOpen(false)}
                ariaLabel="Add word set"
                size="md"
            >
                <Modal.Header title="Add word set" onClose={() => setWordSetModalOpen(false)} />
                <Modal.Body>
                    <form id="create-wordset-form" className={styles.modalForm} onSubmit={handleCreateWordSet}>
                        <SegmentedControl
                            ariaLabel="Word set source"
                            value={wordSetMode}
                            onChange={(v) => setWordSetMode(v as 'lesson' | 'manual')}
                            options={[
                                { value: 'manual', label: 'Manual list' },
                                { value: 'lesson', label: 'From saved lesson' },
                            ]}
                        />

                        <div className={styles.field}>
                            <label htmlFor="ws-title" className={styles.fieldLabel}>
                                Set title
                            </label>
                            <Input
                                id="ws-title"
                                value={wordSetTitle}
                                onChange={(e) => setWordSetTitle(e.target.value)}
                                placeholder={wordSetMode === 'lesson' ? 'Optional (defaults to lesson title)' : 'e.g. Unit 3 — Phrasal Verbs'}
                            />
                        </div>

                        {wordSetMode === 'lesson' ? (
                            <div className={styles.field}>
                                <label htmlFor="ws-lesson" className={styles.fieldLabel}>
                                    Source lesson
                                </label>
                                {myLessons.length === 0 ? (
                                    <p className={styles.assignmentInstructions}>
                                        No saved lessons found. Save a lesson in Video Player first or use Manual list.
                                    </p>
                                ) : (
                                    <select
                                        id="ws-lesson"
                                        className={styles.select}
                                        value={wordSetLessonId}
                                        onChange={(e) => setWordSetLessonId(e.target.value)}
                                    >
                                        {myLessons.map((lesson) => (
                                            <option key={lesson.id} value={lesson.id}>
                                                [{lesson.target_level || 'B1'}] {lesson.title}
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </div>
                        ) : (
                            <div className={styles.field}>
                                <label htmlFor="ws-lines" className={styles.fieldLabel}>
                                    Words (one per line: word - translation)
                                </label>
                                <Textarea
                                    id="ws-lines"
                                    value={wordSetManualText}
                                    onChange={(e) => setWordSetManualText(e.target.value)}
                                    placeholder={'resilient - стійкий\ntake off - злітати\nbreak the ice - розтопити лід'}
                                    rows={6}
                                />
                            </div>
                        )}

                        {wordSetError && (
                            <p role="alert" className={styles.errorText}>
                                {wordSetError}
                            </p>
                        )}
                    </form>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" type="button" onClick={() => setWordSetModalOpen(false)}>
                        Cancel
                    </Button>
                    <Button variant="accent" type="submit" form="create-wordset-form" disabled={creatingWordSet}>
                        {creatingWordSet ? 'Publishing...' : 'Publish word set'}
                    </Button>
                </Modal.Footer>
            </Modal>

            <ConfirmModal
                isOpen={!!deleteTarget}
                onClose={() => {
                    if (!busyAction) {
                        setDeleteTarget(null);
                        setDeleteError(null);
                    }
                }}
                onConfirm={handleDelete}
                title={blocked ? deleteLabel : deleteLabel + '?'}
                message={<>
                    <strong>{detail?.group.name}{selectedTask && <> · {selectedTask.title}</>}</strong>
                    {task && !loading && <div>{copy.submittedCount}: {task.completedCount ?? 0}</div>}
                    {blocked
                        ? <div role="alert">{deleteError || copy.attemptsProtected}</div>
                        : <div>{task ? copy.taskWarning : copy.classWarning}</div>}
                </>}
                confirmText={deleteLabel}
                cancelText={blocked ? copy.closeDelete : copy.cancelDelete}
                hideConfirm={blocked}
                variant="danger"
                isLoading={busyAction}
            />

            <ConfirmModal
                isOpen={confirmLeaveOpen}
                onClose={() => setConfirmLeaveOpen(false)}
                onConfirm={handleLeaveGroup}
                title="Leave group?"
                message="You will no longer see assignments in this group. You can rejoin later with an invite code."
                confirmText="Leave group"
                variant="danger"
                isLoading={busyAction}
            />

            <ConfirmModal
                isOpen={Boolean(memberToRemove)}
                onClose={() => setMemberToRemove(null)}
                onConfirm={handleRemoveMember}
                title="Remove student?"
                message={`Remove ${memberToRemove?.email || 'this student'} from the group?`}
                confirmText="Remove"
                variant="danger"
                isLoading={busyAction}
            />
        </div>
    );
};

export default GroupDetailPage;
