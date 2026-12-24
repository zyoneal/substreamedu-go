import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import {
    AlertCircle,
    BookOpen,
    Layers,
    Maximize2,
    Minimize2,
} from 'lucide-react';
import {
    AssignmentItem,
    GroupBoard,
    GroupBoardScene,
    GroupService,
    WordSet,
} from '../../services/GroupService';
import { translateKnown, translateMediaSource } from '../../locales/knownMessages';
import { Button, EmptyState, Skeleton } from '../ui';
import {
    buildLessonCardElements,
    buildWordSetElements,
    computeNextInsertOrigin,
    serializeBoardScene,
} from './boardElements';
import styles from './GroupBoardPanel.module.css';

const LazyExcalidraw = React.lazy(() =>
    import('@excalidraw/excalidraw').then((mod) => ({ default: mod.Excalidraw }))
);

interface ExcalidrawImperativeHandle {
    getSceneElements: () => readonly Record<string, unknown>[];
    getAppState: () => Record<string, unknown>;
    getFiles: () => Record<string, unknown>;
    updateScene: (scene: {
        elements?: readonly Record<string, unknown>[];
        appState?: Record<string, unknown>;
    }) => void;
    scrollToContent?: (
        target?: readonly Record<string, unknown>[],
        opts?: { fitToContent?: boolean }
    ) => void;
}

interface GroupBoardPanelProps {
    groupId: string;
    groupName: string;
    isTeacher: boolean;
    assignments: AssignmentItem[];
    wordSets: WordSet[];
}

const EXCALIDRAW_LANGUAGES: Record<string, string> = { ru: 'ru-RU', uk: 'uk-UA' };
const AUTOSAVE_DEBOUNCE_MS = 800;
const STUDENT_POLL_INTERVAL_MS = 3000;

const sceneFingerprint = (scene: GroupBoardScene): string =>
    JSON.stringify({
        elements: scene.elements,
        appState: scene.appState || {},
    });

export const GroupBoardPanel: React.FC<GroupBoardPanelProps> = ({
    groupId,
    groupName,
    isTeacher,
    assignments,
    wordSets,
}) => {
    const intl = useIntl();
    const [board, setBoard] = useState<GroupBoard | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);

    const [saveError, setSaveError] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);

    const [selectedWordSetId, setSelectedWordSetId] = useState('');
    const [selectedAssignmentId, setSelectedAssignmentId] = useState('');

    const apiRef = useRef<ExcalidrawImperativeHandle | null>(null);
    const versionRef = useRef<number>(0);
    const lastSavedFingerprintRef = useRef<string>('');
    const pendingSceneRef = useRef<GroupBoardScene | null>(null);
    const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isSavingRef = useRef<boolean>(false);

    const canEdit = board ? board.canEdit : isTeacher;

    // Default picker selections when group data loads
    useEffect(() => {
        if (wordSets.length > 0 && !wordSets.some((ws) => ws.id === selectedWordSetId)) {
            setSelectedWordSetId(wordSets[0].id);
        }
    }, [wordSets, selectedWordSetId]);

    useEffect(() => {
        if (assignments.length > 0 && !assignments.some((a) => a.id === selectedAssignmentId)) {
            setSelectedAssignmentId(assignments[0].id);
        }
    }, [assignments, selectedAssignmentId]);

    const loadBoard = useCallback(async () => {
        setLoading(true);
        setLoadError(false);
        try {
            const data = await GroupService.getGroupBoard(groupId);
            const normalized = serializeBoardScene(
                data.scene?.elements || [],
                data.scene?.appState,
                data.scene?.files
            );
            lastSavedFingerprintRef.current = sceneFingerprint(normalized);
            versionRef.current = data.version;
            setBoard({ ...data, scene: normalized });
        } catch {
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    }, [groupId]);

    useEffect(() => {
        loadBoard();
    }, [loadBoard]);

    // Exit fullscreen on Escape
    useEffect(() => {
        if (!fullscreen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setFullscreen(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [fullscreen]);

    // Cleanup autosave timer on unmount
    useEffect(() => {
        return () => {
            if (autosaveTimerRef.current) {
                clearTimeout(autosaveTimerRef.current);
            }
        };
    }, []);

    const persistScene = useCallback(
        async (sceneToSave?: GroupBoardScene) => {
            if (!canEdit || isSavingRef.current) return;
            const targetScene = sceneToSave || pendingSceneRef.current;
            if (!targetScene) return;

            const fp = sceneFingerprint(targetScene);
            if (fp === lastSavedFingerprintRef.current) {
                return;
            }

            isSavingRef.current = true;
            setSaveError(false);
            try {
                const updated = await GroupService.saveGroupBoard(groupId, targetScene);
                lastSavedFingerprintRef.current = fp;
                versionRef.current = updated.version;
                setBoard((prev) =>
                    prev
                        ? {
                              ...prev,
                              version: updated.version,
                              updatedAt: updated.updatedAt,
                              updatedBy: updated.updatedBy,
                          }
                        : updated
                );
            } catch {
                setSaveError(true);
            } finally {
                isSavingRef.current = false;
            }
        },
        [canEdit, groupId]
    );

    const handleCanvasChange = useCallback(
        (
            elements: readonly Record<string, unknown>[],
            appState: Record<string, unknown>,
            files: Record<string, unknown>
        ) => {
            if (!canEdit) return;
            const serialized = serializeBoardScene(elements, appState, files);
            const fp = sceneFingerprint(serialized);
            if (fp === lastSavedFingerprintRef.current) {
                return;
            }
            pendingSceneRef.current = serialized;
            setSaveError(false);

            if (autosaveTimerRef.current) {
                clearTimeout(autosaveTimerRef.current);
            }
            autosaveTimerRef.current = setTimeout(() => {
                persistScene(serialized);
            }, AUTOSAVE_DEBOUNCE_MS);
        },
        [canEdit, persistScene]
    );

    const syncLatestBoard = useCallback(async () => {
        try {
            const latest = await GroupService.getGroupBoard(groupId);
            if (latest.version > versionRef.current) {
                const normalized = serializeBoardScene(
                    latest.scene?.elements || [],
                    latest.scene?.appState,
                    latest.scene?.files
                );
                versionRef.current = latest.version;
                lastSavedFingerprintRef.current = sceneFingerprint(normalized);
                setBoard({ ...latest, scene: normalized });
                if (apiRef.current) {
                    apiRef.current.updateScene({
                        elements: normalized.elements,
                        appState: normalized.appState,
                    });
                }
            }
        } catch {
            // Silent background sync failures should not disrupt the view
        }
    }, [groupId]);

    // Seamless background auto-refresh for students (every 3s + on focus/visibility)
    useEffect(() => {
        if (canEdit || loading || loadError) return;
        const interval = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
                syncLatestBoard();
            }
        }, STUDENT_POLL_INTERVAL_MS);
        const onVisible = () => {
            if (document.visibilityState === 'visible') {
                syncLatestBoard();
            }
        };
        window.addEventListener('focus', syncLatestBoard);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            clearInterval(interval);
            window.removeEventListener('focus', syncLatestBoard);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [canEdit, loading, loadError, syncLatestBoard]);

    const appendElementsToBoard = useCallback(
        (newElements: readonly Record<string, unknown>[]) => {
            const api = apiRef.current;
            if (!api || !canEdit || newElements.length === 0) return;

            const existing = api.getSceneElements();
            const merged = [...existing, ...newElements];
            api.updateScene({ elements: merged });
            if (typeof api.scrollToContent === 'function') {
                api.scrollToContent(newElements, { fitToContent: true });
            }

            const serialized = serializeBoardScene(merged, api.getAppState(), api.getFiles());
            pendingSceneRef.current = serialized;
            if (autosaveTimerRef.current) {
                clearTimeout(autosaveTimerRef.current);
            }
            persistScene(serialized);
        },
        [canEdit, persistScene]
    );

    const handleInsertWordSet = useCallback(() => {
        const api = apiRef.current;
        const ws = wordSets.find((item) => item.id === selectedWordSetId);
        if (!api || !ws || ws.items.length === 0) return;
        const origin = computeNextInsertOrigin(api.getSceneElements());
        const elements = buildWordSetElements(ws, origin.x, origin.y, intl.formatMessage({ id: 'board.wordSetHeader', defaultMessage: 'Word Set: {title} ({count, plural, one {# word} other {# words}})' }, { title: translateKnown(intl, ws.title), count: ws.items.length }));
        appendElementsToBoard(elements);
    }, [wordSets, selectedWordSetId, appendElementsToBoard, intl]);

    const handleInsertLesson = useCallback(() => {
        const api = apiRef.current;
        const assignment = assignments.find((item) => item.id === selectedAssignmentId);
        if (!api || !assignment) return;
        const origin = computeNextInsertOrigin(api.getSceneElements());
        const elements = buildLessonCardElements(assignment, origin.x, origin.y, {
            badge: intl.formatMessage({ id: 'board.lessonBadge', defaultMessage: 'LESSON' }),
            untitled: intl.formatMessage({ id: 'board.untitledLesson', defaultMessage: 'Untitled Lesson' }),
            due: (date) => intl.formatMessage({ id: 'group.due', defaultMessage: 'Due {date}' }, { date: intl.formatDate(date, { month: 'short', day: 'numeric' }) }),
            source: (source) => intl.formatMessage({ id: 'board.source', defaultMessage: 'Source: {source}' }, { source: translateMediaSource(intl, source) }),
        });
        appendElementsToBoard(elements);
    }, [assignments, selectedAssignmentId, appendElementsToBoard, intl]);

    const initialData = useMemo(() => {
        if (!board) return undefined;
        return {
            elements: board.scene.elements as never[],
            appState: {
                ...(board.scene.appState || {}),
                collaborators: new Map(),
            },
            files: (board.scene.files || {}) as never,
        };
    }, [board?.groupId]); // eslint-disable-line react-hooks/exhaustive-deps

    if (loading) {
        return (
            <div className={styles.wrapper} aria-busy="true" aria-label={intl.formatMessage({ id: 'board.loading', defaultMessage: 'Loading group whiteboard' })}>
                <div className={styles.canvasHost}>
                    <div className={styles.loadingHost}>
                        <Skeleton variant="card" />
                    </div>
                </div>
            </div>
        );
    }

    if (loadError || !board) {
        return (
            <div className={styles.wrapper}>
                <div className={styles.errorBox}>
                    <EmptyState
                        icon={<AlertCircle size={20} strokeWidth={1.75} />}
                        title={intl.formatMessage({ id: 'board.unavailable', defaultMessage: 'Whiteboard unavailable' })}
                        description={intl.formatMessage({ id: 'board.loadFailed', defaultMessage: 'Could not load the whiteboard for this group.' })}
                        action={
                            <Button variant="secondary" size="sm" onClick={loadBoard}>
                                {intl.formatMessage({ id: 'common.tryAgain', defaultMessage: 'Try again' })}
                            </Button>
                        }
                    />
                </div>
            </div>
        );
    }

    return (
        <div
            className={`${styles.wrapper} ${fullscreen ? styles.wrapperFullscreen : ''}`}
            role="region"
            aria-label={intl.formatMessage({ id: 'board.label', defaultMessage: '{name} whiteboard' }, { name: groupName })}
        >
            <div className={styles.toolbar}>
                <div className={styles.toolbarGroup}>
                    {saveError && (
                        <span className={`${styles.statusText} ${styles.statusError}`} role="alert">
                            {intl.formatMessage({ id: 'board.saveFailed', defaultMessage: 'Failed to save whiteboard' })}
                        </span>
                    )}
                </div>

                <div className={styles.toolbarGroup}>
                    {canEdit && wordSets.length > 0 && (
                        <div className={styles.insertGroup}>
                            <select
                                className={styles.select}
                                value={selectedWordSetId}
                                onChange={(e) => setSelectedWordSetId(e.target.value)}
                                aria-label={intl.formatMessage({ id: 'board.pickWords', defaultMessage: 'Select word set to insert onto board' })}
                            >
                                {wordSets.map((ws) => (
                                    <option key={ws.id} value={ws.id}>
                                        {translateKnown(intl, ws.title)} ({ws.items.length})
                                    </option>
                                ))}
                            </select>
                            <Button variant="secondary" size="sm" onClick={handleInsertWordSet}>
                                <Layers size={14} strokeWidth={1.75} aria-hidden="true" />
                                {intl.formatMessage({ id: 'board.insertWords', defaultMessage: 'Insert words' })}
                            </Button>
                        </div>
                    )}

                    {canEdit && assignments.length > 0 && (
                        <div className={styles.insertGroup}>
                            <select
                                className={styles.select}
                                value={selectedAssignmentId}
                                onChange={(e) => setSelectedAssignmentId(e.target.value)}
                                aria-label={intl.formatMessage({ id: 'board.pickLesson', defaultMessage: 'Select lesson to insert onto board' })}
                            >
                                {assignments.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.title}
                                    </option>
                                ))}
                            </select>
                            <Button variant="secondary" size="sm" onClick={handleInsertLesson}>
                                <BookOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                                {intl.formatMessage({ id: 'board.insertLesson', defaultMessage: 'Insert lesson' })}
                            </Button>
                        </div>
                    )}

                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setFullscreen((prev) => !prev)}
                        aria-label={fullscreen ? intl.formatMessage({ id: 'board.exitFullscreenLabel', defaultMessage: 'Exit fullscreen whiteboard' }) : intl.formatMessage({ id: 'board.fullscreenLabel', defaultMessage: 'Open fullscreen whiteboard' })}
                    >
                        {fullscreen ? (
                            <Minimize2 size={15} strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                            <Maximize2 size={15} strokeWidth={1.75} aria-hidden="true" />
                        )}
                        {fullscreen ? intl.formatMessage({ id: 'board.exitFullscreen', defaultMessage: 'Exit fullscreen' }) : intl.formatMessage({ id: 'board.fullscreen', defaultMessage: 'Fullscreen' })}
                    </Button>
                </div>
            </div>

            <div className={styles.canvasHost}>
                <Suspense
                    fallback={
                        <div className={styles.loadingHost}>
                            <span>{intl.formatMessage({ id: 'board.canvasLoading', defaultMessage: 'Loading whiteboard canvas...' })}</span>
                        </div>
                    }
                >
                    <LazyExcalidraw
                        langCode={EXCALIDRAW_LANGUAGES[intl.locale.split('-')[0]] || 'en'}
                        excalidrawAPI={(api: unknown) => {
                            apiRef.current = api as ExcalidrawImperativeHandle;
                        }}
                        initialData={initialData as never}
                        onChange={handleCanvasChange as never}
                        viewModeEnabled={!canEdit}
                        UIOptions={{
                            canvasActions: {
                                loadScene: canEdit,
                                saveToActiveFile: false,
                                toggleTheme: true,
                                export: { saveFileToDisk: true },
                            },
                        }}
                    />
                </Suspense>
            </div>
        </div>
    );
};
