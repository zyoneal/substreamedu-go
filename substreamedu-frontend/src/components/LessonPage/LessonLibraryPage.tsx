import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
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
import { TeacherAssignments, TeacherPanel } from './TeacherAssignments';
import { useStudioCopy } from '../../locales/lessonStudio';
import { useQuestionChecks } from '../VideoPage/components/LessonStudioChecks';
import { lessonEvidence, reviewLines } from './lessonReview.logic';
import { QuestionEditor, validQuestion } from './QuestionEditor';
import { StudentLessonView } from './StudentLessonPage';
import { useTeacherCopy } from '../../locales/teacher';
import { translateMediaSource } from '../../locales/knownMessages';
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
    const intl = useIntl();
    const t = useTeacherCopy();
    const [panel, setPanel] = useState<TeacherPanel | null>(null);
    const [preview, setPreview] = useState<LessonResponse | null>(null);
    const [questions, setQuestions] = useState<LessonPlan['comprehension_questions']>([]);
    const [duplicating, setDuplicating] = useState(false);
    const [notice, setNotice] = useState('');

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
    const checks = useQuestionChecks(!!editingLesson);
    const studio = useStudioCopy();
    const [sourceText, setSourceText] = useState('');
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
            setError(t.failure);
        } finally {
            setLoading(false);
        }
    }, [t.failure]);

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
            setGenError(t.minimum);
            return;
        }
        setGenerating(true);
        setGenError(null);
        try {
            const tpl = LESSON_TEMPLATES.find((t) => t.id === genTemplate);
            const source = tpl ? t[tpl.id === 'speaking' ? 'speakingClub' : tpl.id] : t.article;
            const title = genTitle.trim() || `${source} (${genLevel})`;
            const plan = await LessonService.generateLesson({
                title,
                language: 'English',
                target_level: genLevel,
                media_source: tpl?.label || 'Custom Text',
                transcript: text,
                custom_focus: tpl?.focus,
            });
            openEditor({
                id: '', share_token: '', created_at: '', updated_at: '',
                title: plan.title || title,
                target_level: genLevel,
                media_source: source,
                youtube_id: '',
                content: plan,
            }, text);
            setGenOpen(false);
            setGenTitle('');
            setGenText('');
        } catch {
            setGenError(t.failure);
        } finally {
            setGenerating(false);
        }
    };

    const changeSource = (text: string, level: string) => {
        setSourceText(text);
        setEditError(null);
        checks.reset({ subtitles: reviewLines(text), level });
    };

    const changeQuestions = (next: typeof questions) => {
        setEditError(null);
        checks.reset(undefined, next);
        setQuestions(next);
    };

    const openEditor = (lesson: LessonResponse, text = lessonEvidence(lesson.content)) => {
        changeSource(text, lesson.target_level || 'B1');
        setEditingLesson(lesson);
        setQuestions((lesson.content.comprehension_questions || []).map(q => ({ ...q, options: q.options || [] })));
        setEditTitle(lesson.title);
        setEditLevel(lesson.target_level || 'B1');
        setEditSummary(lesson.content?.summary || '');
        setEditHomework(lesson.content?.homework_idea || '');
        setEditVocab(lesson.content?.vocabulary ? [...lesson.content.vocabulary] : []);
        setEditSpeaking(lesson.content?.speaking_prompts ? [...lesson.content.speaking_prompts] : []);
        setEditError(null);
    };

    const draft = editingLesson && {
        ...editingLesson, title: editTitle.trim(), target_level: editLevel,
        content: {
            ...editingLesson.content, title: editTitle.trim(), level: editLevel,
            summary: editSummary.trim(), homework_idea: editHomework.trim(),
            vocabulary: editVocab.filter(v => v.word.trim()),
            speaking_prompts: editSpeaking.map(value => value.trim()).filter(Boolean),
            comprehension_questions: questions,
        },
    };

    const validate = () => {
        if (!draft?.title) setEditError(t.title);
        else if (!questions.every(validQuestion)) setEditError(t.invalid);
        else {
            setEditError(null);
            return true;
        }
        return false;
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (savingEdit || checks.pending || !draft || !validate()) return;
        if (questions.length && !sourceText.trim()) {
            setEditError(t.reviewHelp);
            return;
        }
        setSavingEdit(true);
        try {
            const { id, title, target_level, media_source, youtube_id, content } = draft;
            if (!await checks.reviewAll(questions)) return;
            const payload = { title, target_level, media_source, youtube_id, content,
                review_source: questions.length ? checks.source.current?.subtitles : undefined };
            const saved = id ? await LessonService.updateLesson(id, payload) : await LessonService.saveLesson(payload);
            setNotice(id && saved.id !== id ? t.preserved : '');
            setSearchQuery('');
            setLevelFilter('ALL');
            setEditingLesson(null);
            await loadLessons();
        } catch (err) {
            if (!checks.applyRejection(err, questions)) setEditError(t.failure);
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDuplicate = async (lesson: LessonResponse) => {
        if (duplicating) return;
        if (lesson.content.comprehension_questions?.length) {
            openEditor({ ...lesson, id: '', assigned: false, share_token: '', title: lesson.title + ' (' + t.copy + ')' });
            return;
        }
        setDuplicating(true);
        try {
            await LessonService.saveLesson({
                title: `${lesson.title} (${t.copy})`,
                target_level: lesson.target_level || 'B1',
                media_source: lesson.media_source,
                youtube_id: lesson.youtube_id,
                content: {
                    ...lesson.content,
                    title: `${lesson.title} (${t.copy})`,
                },
            });
            await loadLessons();
        } catch {
            setNotice(t.failure);
        } finally {
            setDuplicating(false);
        }
    };

    const handleDelete = async () => {
        if (!lessonToDelete) return;
        setDeleting(true);
        try {
            await LessonService.deleteLesson(lessonToDelete.id);
            setLessonToDelete(null);
            await loadLessons();
        } catch {
            setLessonToDelete(null);
            setNotice(t.failure);
        } finally {
            setDeleting(false);
        }
    };

    if (preview) return <div className={styles.page}>
        <Button variant="secondary" onClick={() => setPreview(null)}>{t.back}</Button>
        <StudentLessonView preview={preview} />
    </div>;

    return (
        <div className={styles.page}>
            <div className={styles.container}>
                {notice && <p role="status">{notice}</p>}
                <PageHeader
                    title={t.workspace}
                    subtitle={t.description}
                    actions={
                        <div className={styles.headerActions}>
                            <Button variant="secondary" asChild>
                                <Link to="/groups">{t.groups}</Link>
                            </Button>
                            <Button variant="accent" onClick={() => setGenOpen(true)}>
                                <Lightbulb size={16} strokeWidth={1.75} aria-hidden="true" />
                                {t.newLesson}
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
                            placeholder={t.search}
                            aria-label={t.search}
                            className={styles.searchInput}
                        />
                    </div>
                    <SegmentedControl
                        ariaLabel={t.level}
                        value={levelFilter}
                        onChange={setLevelFilter}
                        options={[
                            { value: 'ALL', label: t.all },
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
                                title={t.loadError}
                                description={error}
                                action={
                                    <Button variant="primary" onClick={loadLessons}>
                                        {t.retry}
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
                                title={lessons.length === 0 ? t.noLessons : t.noMatches}
                                description={
                                    lessons.length === 0
                                        ? t.intro
                                        : t.clear
                                }
                                action={
                                    lessons.length === 0 ? (
                                        <Button variant="primary" onClick={() => setGenOpen(true)}>
                                            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                                            {t.newLesson}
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
                                            {lesson.assigned && <Badge variant="default">{t.assigned}</Badge>}
                                            <Badge variant="cefr">{lesson.target_level || 'B1'}</Badge>
                                            {lesson.media_source && (
                                                <Badge variant="default">{translateMediaSource(intl, lesson.media_source)}</Badge>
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
                                            <span>{t.words} {lesson.content?.vocabulary?.length || 0}</span>
                                            <span>·</span>
                                            <span>{t.questions} {lesson.content?.comprehension_questions?.length || 0}</span>
                                            <span>·</span>
                                            <span>{t.grammar} {lesson.content?.grammar_focus?.length || 0}</span>
                                        </div>
                                        <div className={styles.cardActions}>
                                            <Button variant="secondary" size="sm" asChild>
                                                <Link to={`/lesson/${lesson.share_token}`}>
                                                    {t.open}
                                                    <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
                                                </Link>
                                            </Button>
                                            <Button variant="secondary" size="sm" onClick={() => openEditor(lesson)}>
                                                <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                                                {t.edit}
                                            </Button>
                                            <Button size="sm" onClick={() => setPanel({ lesson, mode: 'assign' })}>{t.assign}</Button>
                                            <Button size="sm" variant="secondary" onClick={() => setPanel({ lesson, mode: 'results' })}>{t.results}</Button>
                                            <CopyButton text={shareUrl} label={t.share} />
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                disabled={duplicating}
                                                aria-label={`${t.duplicate} ${lesson.title}`}
                                                onClick={() => handleDuplicate(lesson)}
                                            >
                                                <Copy size={15} strokeWidth={1.75} aria-hidden="true" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                disabled={lesson.assigned}
                                                aria-label={`${t.delete} ${lesson.title}`}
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

            {panel && <TeacherAssignments {...panel} onClose={() => setPanel(null)}
                onAssigned={() => setLessons(list => list.map(item =>
                    item.id === panel.lesson.id ? { ...item, assigned: true } : item))} />}

            {/* Universal Generator Modal */}
            <Modal
                isOpen={genOpen}
                onClose={() => !generating && setGenOpen(false)}
                ariaLabel={t.newLesson}
                size="md"
            >
                <Modal.Header title={t.newLesson} onClose={() => !generating && setGenOpen(false)} />
                <Modal.Body>
                    <form id="gen-lesson-form" className={styles.modalForm} onSubmit={handleGenerateSubmit}>
                        <div className={styles.fieldRow}>
                            <div className={styles.field}>
                                <label htmlFor="gen-template" className={styles.fieldLabel}>
                                    {t.template}
                                </label>
                                <select
                                    id="gen-template"
                                    className={styles.select}
                                    value={genTemplate}
                                    onChange={(e) => setGenTemplate(e.target.value)}
                                >
                                    {LESSON_TEMPLATES.map((template) => (
                                        <option key={template.id} value={template.id}>
                                            {t[template.id === 'speaking' ? 'speakingClub' : template.id]}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className={styles.field}>
                                <label htmlFor="gen-level" className={styles.fieldLabel}>
                                    {t.level}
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
                                {t.optional}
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
                                {t.source}
                            </label>
                            <Textarea
                                id="gen-text"
                                value={genText}
                                onChange={(e) => setGenText(e.target.value)}
                                placeholder={t.minimum}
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
                    <Button variant="secondary" type="button" onClick={() => !generating && setGenOpen(false)}>
                        {t.cancel}
                    </Button>
                    <Button variant="accent" type="submit" form="gen-lesson-form" disabled={generating}>
                        {generating ? t.working : t.generate}
                    </Button>
                </Modal.Footer>
            </Modal>

            {/* Edit Lesson Modal */}
            <Modal
                isOpen={Boolean(editingLesson)}
                onClose={() => !savingEdit && setEditingLesson(null)}
                ariaLabel={t.edit}
                size="lg"
            >
                <Modal.Header title={t.edit} onClose={() => !savingEdit && setEditingLesson(null)} />
                <Modal.Body>
                    <form id="edit-lesson-form" onSubmit={handleSaveEdit}>
                      <fieldset className={styles.modalForm} disabled={savingEdit}>
                        <div className={styles.fieldRow}>
                            <div className={styles.field}>
                                <label htmlFor="edit-title" className={styles.fieldLabel}>
                                    {t.title}
                                </label>
                                <Input
                                    id="edit-title"
                                    value={editTitle}
                                    onChange={(e) => setEditTitle(e.target.value)}
                                />
                            </div>
                            <div className={styles.field}>
                                <label htmlFor="edit-level" className={styles.fieldLabel}>
                                    {t.level}
                                </label>
                                <select
                                    id="edit-level"
                                    className={styles.select}
                                    value={editLevel}
                                    onChange={(e) => { setEditLevel(e.target.value); changeSource(sourceText, e.target.value); }}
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
                                {t.summary}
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
                                <span className={styles.fieldLabel}>{t.vocabulary} ({editVocab.length})</span>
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
                                    {t.word}
                                </Button>
                            </div>
                            <div className={styles.editList}>
                                {editVocab.map((v, idx) => (
                                    <div key={idx} className={styles.vocabEditRow}>
                                        <Input
                                            value={v.word}
                                            placeholder={t.term}
                                            onChange={(e) => {
                                                const next = [...editVocab];
                                                next[idx] = { ...v, word: e.target.value };
                                                setEditVocab(next);
                                            }}
                                        />
                                        <Input
                                            value={v.definition}
                                            placeholder={t.definition}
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
                                            aria-label={t.removeWord}
                                            onClick={() => setEditVocab(editVocab.filter((_, i) => i !== idx))}
                                        >
                                            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {questions.length > 0 && <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor="review-source">{t.reviewSource}</label>
                            <Textarea id="review-source" rows={4} value={sourceText}
                                onChange={e => changeSource(e.target.value, editLevel)} />
                            {!editError && <small>{t.reviewHelp}</small>}
                        </div>}
                        <QuestionEditor questions={questions} onChange={changeQuestions}
                            actions={(q, i) => checks.actions(q, questions, replacement =>
                                changeQuestions(questions.map((v, n) => n === i ? replacement : v)),
                                savingEdit || !sourceText.trim())} />
                        <Textarea aria-label={t.speaking} placeholder={t.speaking} value={editSpeaking.join('\n')}
                            onChange={e => setEditSpeaking(e.target.value.split('\n'))} />
                        {editingLesson?.assigned && <p>{t.preserved}</p>}
                        <div className={styles.field}>
                            <label htmlFor="edit-homework" className={styles.fieldLabel}>
                                {t.homework}
                            </label>
                            <Textarea
                                id="edit-homework"
                                value={editHomework}
                                onChange={(e) => setEditHomework(e.target.value)}
                                rows={2}
                            />
                        </div>

                        {!savingEdit && questions.some(checks.needsReview) &&
                            <p role="alert" className={styles.errorText}>{studio.reviewBlocked.replace('{numbers}',
                                questions.flatMap((q, i) => checks.needsReview(q) ? [i + 1] : []).join(', '))}</p>}
                        {editError && (
                            <p role="alert" className={styles.errorText}>
                                {editError}
                            </p>
                        )}
                      </fieldset>
                    </form>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" type="button" onClick={() => !savingEdit && setEditingLesson(null)}>
                        {t.cancel}
                    </Button>
                    <Button type="button" variant="secondary" disabled={savingEdit}
                        onClick={() => { if (validate()) setPreview(draft); }}>{t.preview}</Button>
                    <Button variant="accent" type="submit" form="edit-lesson-form" disabled={savingEdit || !!checks.pending}>
                        {savingEdit && checks.pending ? studio.checking : editingLesson?.assigned ? t.version : editingLesson?.id ? t.save : t.saveNew}
                    </Button>
                </Modal.Footer>
            </Modal>

            <ConfirmModal
                isOpen={Boolean(lessonToDelete)}
                onClose={() => setLessonToDelete(null)}
                onConfirm={handleDelete}
                title={t.delete + "?"}
                message={`${t.delete} "${lessonToDelete?.title || ''}"?`}
                confirmText={t.delete}
                variant="danger"
                isLoading={deleting}
            />
        </div>
    );
};

export default LessonLibraryPage;
