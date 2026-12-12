import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    AlertCircle,
    ArrowUpRight,
    BookOpen,
    Copy,
    Pencil,
    Plus,
    Search,
    Lightbulb,
    Trash2,
} from 'lucide-react';
import {
    LessonPlan,
    LessonResponse,
    LessonService,
} from '../../services/LessonService';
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
    SegmentedControl,
    Skeleton,
    Textarea,
} from '../ui';
import styles from './LessonLibraryPage.module.css';

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

const LESSON_TEMPLATES = [
    { id: 'article', label: 'Article / Text', focus: 'Reading comprehension, key vocabulary, and discussion questions' },
    { id: 'song', label: 'Song lyrics', focus: 'Idioms, colloquial expressions, and gap-fill listening practice' },
    { id: 'speaking', label: 'Speaking club', focus: 'Debate prompts, functional phrases, and real-world opinion expressions' },
    { id: 'trailer', label: 'Dialogue / Clip', focus: 'Spoken idioms, natural phrasing, and situational grammar' },
] as const;

const LessonLibraryPage: React.FC = () => {
    usePixzenTheme();

    const [lessons, setLessons] = useState<LessonResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [levelFilter, setLevelFilter] = useState<string>('ALL');

    // Generate from any text modal
    const [genOpen, setGenOpen] = useState(false);
    const [genTitle, setGenTitle] = useState('');
    const [genLevel, setGenLevel] = useState<string>('B1');
    const [genTemplate, setGenTemplate] = useState<string>('article');
    const [genText, setGenText] = useState('');
    const [generating, setGenerating] = useState(false);
    const [genError, setGenError] = useState<string | null>(null);

    // Edit lesson modal
    const [editingLesson, setEditingLesson] = useState<LessonResponse | null>(null);
    const [editTitle, setEditTitle] = useState('');
    const [editLevel, setEditLevel] = useState('B1');
    const [editSummary, setEditSummary] = useState('');
    const [editHomework, setEditHomework] = useState('');
    const [editVocab, setEditVocab] = useState<LessonPlan['vocabulary']>([]);
    const [editSpeaking, setEditSpeaking] = useState<string[]>([]);
    const [savingEdit, setSavingEdit] = useState(false);
    const [editError, setEditError] = useState<string | null>(null);

    // Delete confirm
    const [lessonToDelete, setLessonToDelete] = useState<LessonResponse | null>(null);
    const [deleting, setDeleting] = useState(false);

    const loadLessons = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const list = await LessonService.getMyLessons();
            setLessons(list);
        } catch {
            setError('Could not load your lesson library.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadLessons();
    }, [loadLessons]);

    const filteredLessons = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return lessons.filter((l) => {
            if (levelFilter !== 'ALL' && (l.target_level || 'B1') !== levelFilter) {
                return false;
            }
            if (!q) return true;
            return (
                l.title.toLowerCase().includes(q) ||
                (l.media_source || '').toLowerCase().includes(q)
            );
        });
    }, [lessons, searchQuery, levelFilter]);

    const handleGenerateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const text = genText.trim();
        if (text.length < 40) {
            setGenError('Paste at least a short paragraph or lyrics (40+ characters).');
            return;
        }
        setGenerating(true);
        setGenError(null);
        try {
            const tpl = LESSON_TEMPLATES.find((t) => t.id === genTemplate);
            const title = genTitle.trim() || `${tpl?.label || 'Custom'} Lesson (${genLevel})`;
            const plan = await LessonService.generateLesson({
                title,
                language: 'English',
                target_level: genLevel,
                media_source: tpl?.label || 'Custom Text',
                transcript: text,
                custom_focus: tpl?.focus,
            });
            await LessonService.saveLesson({
                title: plan.title || title,
                target_level: genLevel,
                media_source: tpl?.label || 'Custom Text',
                youtube_id: '',
                content: plan,
            });
            setGenOpen(false);
            setGenTitle('');
            setGenText('');
            await loadLessons();
        } catch {
            setGenError('Could not generate lesson. Please try again.');
        } finally {
            setGenerating(false);
        }
    };

    const openEditor = (lesson: LessonResponse) => {
        setEditingLesson(lesson);
        setEditTitle(lesson.title);
        setEditLevel(lesson.target_level || 'B1');
        setEditSummary(lesson.content?.summary || '');
        setEditHomework(lesson.content?.homework_idea || '');
        setEditVocab(lesson.content?.vocabulary ? [...lesson.content.vocabulary] : []);
        setEditSpeaking(lesson.content?.speaking_prompts ? [...lesson.content.speaking_prompts] : []);
        setEditError(null);
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingLesson) return;
        const trimmedTitle = editTitle.trim();
        if (!trimmedTitle) {
            setEditError('Lesson title is required.');
            return;
        }
        setSavingEdit(true);
        setEditError(null);
        try {
            const updatedContent: LessonPlan = {
                ...editingLesson.content,
                title: trimmedTitle,
                level: editLevel,
                summary: editSummary.trim(),
                homework_idea: editHomework.trim(),
                vocabulary: editVocab.filter((v) => v.word.trim() !== ''),
                speaking_prompts: editSpeaking.map((s) => s.trim()).filter(Boolean),
            };
            await LessonService.updateLesson(editingLesson.id, {
                title: trimmedTitle,
                target_level: editLevel,
                media_source: editingLesson.media_source,
                youtube_id: editingLesson.youtube_id,
                content: updatedContent,
            });
            setEditingLesson(null);
            await loadLessons();
        } catch {
            setEditError('Could not save changes.');
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDuplicate = async (lesson: LessonResponse) => {
        await LessonService.saveLesson({
            title: `${lesson.title} (Copy)`,
            target_level: lesson.target_level || 'B1',
            media_source: lesson.media_source,
            youtube_id: lesson.youtube_id,
            content: {
                ...lesson.content,
                title: `${lesson.title} (Copy)`,
            },
        });
        await loadLessons();
    };

    const handleDelete = async () => {
        if (!lessonToDelete) return;
        setDeleting(true);
        try {
            await LessonService.deleteLesson(lessonToDelete.id);
            setLessonToDelete(null);
            await loadLessons();
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className={styles.page}>
            <div className={styles.container}>
                <PageHeader
                    title="Lesson Studio"
                    subtitle="Build, edit, and organize interactive ESL lessons from any video, song, book chapter, or article."
                    actions={
                        <div className={styles.headerActions}>
                            <Button variant="secondary" asChild>
                                <Link to="/groups">Groups</Link>
                            </Button>
                            <Button variant="accent" onClick={() => setGenOpen(true)}>
                                <Lightbulb size={16} strokeWidth={1.75} aria-hidden="true" />
                                New lesson from text
                            </Button>
                        </div>
                    }
                />

                <div className={styles.toolbar}>
                    <div className={styles.searchWrap}>
                        <Search size={16} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search lessons..."
                            aria-label="Search lessons"
                            className={styles.searchInput}
                        />
                    </div>
                    <SegmentedControl
                        ariaLabel="Filter by CEFR level"
                        value={levelFilter}
                        onChange={setLevelFilter}
                        options={[
                            { value: 'ALL', label: 'All' },
                            ...CEFR_LEVELS.map((lvl) => ({ value: lvl, label: lvl })),
                        ]}
                    />
                </div>

                {loading ? (
                    <div className={styles.grid} aria-busy="true">
                        <Skeleton variant="card" />
                        <Skeleton variant="card" />
                    </div>
                ) : error ? (
                    <Card>
                        <CardContent className={styles.emptyWrap}>
                            <EmptyState
                                icon={<AlertCircle size={20} strokeWidth={1.75} />}
                                title="Could not load lessons"
                                description={error}
                                action={
                                    <Button variant="primary" onClick={loadLessons}>
                                        Try again
                                    </Button>
                                }
                            />
                        </CardContent>
                    </Card>
                ) : filteredLessons.length === 0 ? (
                    <Card>
                        <CardContent className={styles.emptyWrap}>
                            <EmptyState
                                icon={<BookOpen size={20} strokeWidth={1.75} />}
                                title={lessons.length === 0 ? 'No lessons saved yet' : 'No matching lessons'}
                                description={
                                    lessons.length === 0
                                        ? 'Generate a lesson from any article, lyrics, or book excerpt here — or from a video in Video Player.'
                                        : 'Try clearing your search or level filter.'
                                }
                                action={
                                    lessons.length === 0 ? (
                                        <Button variant="primary" onClick={() => setGenOpen(true)}>
                                            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                                            Create first lesson
                                        </Button>
                                    ) : undefined
                                }
                            />
                        </CardContent>
                    </Card>
                ) : (
                    <div className={styles.grid}>
                        {filteredLessons.map((lesson) => {
                            const shareUrl =
                                typeof window !== 'undefined'
                                    ? `${window.location.origin}/lesson/${lesson.share_token}`
                                    : `/lesson/${lesson.share_token}`;
                            return (
                                <Card key={lesson.id} className={styles.lessonCard}>
                                    <CardHeader>
                                        <div className={styles.badgeRow}>
                                            <Badge variant="cefr">{lesson.target_level || 'B1'}</Badge>
                                            {lesson.media_source && (
                                                <Badge variant="default">{lesson.media_source}</Badge>
                                            )}
                                        </div>
                                        <CardTitle>{lesson.title}</CardTitle>
                                        {lesson.content?.summary && (
                                            <CardDescription className={styles.clamp2}>
                                                {lesson.content.summary}
                                            </CardDescription>
                                        )}
                                    </CardHeader>
                                    <CardContent className={styles.cardBody}>
                                        <div className={styles.metaRow}>
                                            <span>{lesson.content?.vocabulary?.length || 0} words</span>
                                            <span>·</span>
                                            <span>{lesson.content?.comprehension_questions?.length || 0} questions</span>
                                            <span>·</span>
                                            <span>{lesson.content?.grammar_focus?.length || 0} grammar</span>
                                        </div>
                                        <div className={styles.cardActions}>
                                            <Button variant="secondary" size="sm" asChild>
                                                <Link to={`/lesson/${lesson.share_token}`}>
                                                    Open
                                                    <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
                                                </Link>
                                            </Button>
                                            <Button variant="secondary" size="sm" onClick={() => openEditor(lesson)}>
                                                <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                                                Edit
                                            </Button>
                                            <CopyButton text={shareUrl} label="Share" />
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                aria-label={`Duplicate ${lesson.title}`}
                                                onClick={() => handleDuplicate(lesson)}
                                            >
                                                <Copy size={15} strokeWidth={1.75} aria-hidden="true" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                aria-label={`Delete ${lesson.title}`}
                                                onClick={() => setLessonToDelete(lesson)}
                                            >
                                                <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Universal Generator Modal */}
            <Modal
                isOpen={genOpen}
                onClose={() => setGenOpen(false)}
                ariaLabel="Generate lesson from text"
                size="md"
            >
                <Modal.Header title="Generate lesson from any text" onClose={() => setGenOpen(false)} />
                <Modal.Body>
                    <form id="gen-lesson-form" className={styles.modalForm} onSubmit={handleGenerateSubmit}>
                        <div className={styles.fieldRow}>
                            <div className={styles.field}>
                                <label htmlFor="gen-template" className={styles.fieldLabel}>
                                    Template
                                </label>
                                <select
                                    id="gen-template"
                                    className={styles.select}
                                    value={genTemplate}
                                    onChange={(e) => setGenTemplate(e.target.value)}
                                >
                                    {LESSON_TEMPLATES.map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className={styles.field}>
                                <label htmlFor="gen-level" className={styles.fieldLabel}>
                                    CEFR level
                                </label>
                                <select
                                    id="gen-level"
                                    className={styles.select}
                                    value={genLevel}
                                    onChange={(e) => setGenLevel(e.target.value)}
                                >
                                    {CEFR_LEVELS.map((lvl) => (
                                        <option key={lvl} value={lvl}>
                                            {lvl}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className={styles.field}>
                            <label htmlFor="gen-title" className={styles.fieldLabel}>
                                Title (optional)
                            </label>
                            <Input
                                id="gen-title"
                                value={genTitle}
                                onChange={(e) => setGenTitle(e.target.value)}
                                placeholder="e.g. Modern Remote Work Culture"
                            />
                        </div>

                        <div className={styles.field}>
                            <label htmlFor="gen-text" className={styles.fieldLabel}>
                                Source text, song lyrics, or book excerpt
                            </label>
                            <Textarea
                                id="gen-text"
                                value={genText}
                                onChange={(e) => setGenText(e.target.value)}
                                placeholder="Paste an English article, song lyrics, or book chapter..."
                                rows={7}
                            />
                        </div>

                        {genError && (
                            <p role="alert" className={styles.errorText}>
                                {genError}
                            </p>
                        )}
                    </form>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" type="button" onClick={() => setGenOpen(false)}>
                        Cancel
                    </Button>
                    <Button variant="accent" type="submit" form="gen-lesson-form" disabled={generating}>
                        {generating ? 'Generating...' : 'Generate & save'}
                    </Button>
                </Modal.Footer>
            </Modal>

            {/* Edit Lesson Modal */}
            <Modal
                isOpen={Boolean(editingLesson)}
                onClose={() => setEditingLesson(null)}
                ariaLabel="Edit lesson"
                size="lg"
            >
                <Modal.Header title="Edit lesson" onClose={() => setEditingLesson(null)} />
                <Modal.Body>
                    <form id="edit-lesson-form" className={styles.modalForm} onSubmit={handleSaveEdit}>
                        <div className={styles.fieldRow}>
                            <div className={styles.field}>
                                <label htmlFor="edit-title" className={styles.fieldLabel}>
                                    Lesson title
                                </label>
                                <Input
                                    id="edit-title"
                                    value={editTitle}
                                    onChange={(e) => setEditTitle(e.target.value)}
                                />
                            </div>
                            <div className={styles.field}>
                                <label htmlFor="edit-level" className={styles.fieldLabel}>
                                    CEFR level
                                </label>
                                <select
                                    id="edit-level"
                                    className={styles.select}
                                    value={editLevel}
                                    onChange={(e) => setEditLevel(e.target.value)}
                                >
                                    {CEFR_LEVELS.map((lvl) => (
                                        <option key={lvl} value={lvl}>
                                            {lvl}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className={styles.field}>
                            <label htmlFor="edit-summary" className={styles.fieldLabel}>
                                Summary
                            </label>
                            <Textarea
                                id="edit-summary"
                                value={editSummary}
                                onChange={(e) => setEditSummary(e.target.value)}
                                rows={3}
                            />
                        </div>

                        <div className={styles.field}>
                            <div className={styles.subHeader}>
                                <span className={styles.fieldLabel}>Vocabulary ({editVocab.length})</span>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                        setEditVocab([
                                            ...editVocab,
                                            { word: '', definition: '', context: '', timestamp_sec: 0, cefr: editLevel },
                                        ])
                                    }
                                >
                                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                                    Add word
                                </Button>
                            </div>
                            <div className={styles.editList}>
                                {editVocab.map((v, idx) => (
                                    <div key={idx} className={styles.vocabEditRow}>
                                        <Input
                                            value={v.word}
                                            placeholder="Word / phrase"
                                            onChange={(e) => {
                                                const next = [...editVocab];
                                                next[idx] = { ...v, word: e.target.value };
                                                setEditVocab(next);
                                            }}
                                        />
                                        <Input
                                            value={v.definition}
                                            placeholder="Definition"
                                            onChange={(e) => {
                                                const next = [...editVocab];
                                                next[idx] = { ...v, definition: e.target.value };
                                                setEditVocab(next);
                                            }}
                                        />
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label="Remove word"
                                            onClick={() => setEditVocab(editVocab.filter((_, i) => i !== idx))}
                                        >
                                            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className={styles.field}>
                            <label htmlFor="edit-homework" className={styles.fieldLabel}>
                                Homework / self-study mission
                            </label>
                            <Textarea
                                id="edit-homework"
                                value={editHomework}
                                onChange={(e) => setEditHomework(e.target.value)}
                                rows={2}
                            />
                        </div>

                        {editError && (
                            <p role="alert" className={styles.errorText}>
                                {editError}
                            </p>
                        )}
                    </form>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" type="button" onClick={() => setEditingLesson(null)}>
                        Cancel
                    </Button>
                    <Button variant="accent" type="submit" form="edit-lesson-form" disabled={savingEdit}>
                        {savingEdit ? 'Saving...' : 'Save changes'}
                    </Button>
                </Modal.Footer>
            </Modal>

            <ConfirmModal
                isOpen={Boolean(lessonToDelete)}
                onClose={() => setLessonToDelete(null)}
                onConfirm={handleDelete}
                title="Delete lesson?"
                message={`Delete "${lessonToDelete?.title || ''}"? Any assignments linked to this lesson will also be removed.`}
                confirmText="Delete"
                variant="danger"
                isLoading={deleting}
            />
        </div>
    );
};

export default LessonLibraryPage;
