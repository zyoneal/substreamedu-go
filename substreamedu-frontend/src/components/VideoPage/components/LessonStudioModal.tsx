import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, GraduationCap, Link2, Loader2, Printer, SlidersHorizontal } from 'lucide-react';
import { LessonService, LessonPlan, sanitizeLessonTitle, GenerateLessonRequest } from '../../../services/LessonService';
import { useStudioCopy } from '../../../locales/lessonStudio';
import { useTeacherCopy } from '../../../locales/teacher';
import { Button, Input, Modal, SegmentedControl, Textarea } from '../../ui';
import { QuestionEditor, validQuestion } from '../../LessonPage/QuestionEditor';
import { buildPack, defaultSize, scenesFor, sizes, Size } from './LessonPack.logic';
import { listeningTasks } from '../../LessonPage/listening.logic';
import { lessonLines, reviewContext, selectRange, timeLabel } from './LessonStudio.logic';
import { useQuestionChecks } from './LessonStudioChecks';
import styles from './LessonStudioModal.module.css';

interface LessonStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoTitle: string;
  mediaSource?: string;
  youtubeId?: string;
  duration?: number;
  subtitles?: GenerateLessonRequest['subtitles'];
  learningLanguage?: string;
  onSeekToTime?: (timeSec: number) => void;
}

const sections = ['vocabulary', 'comprehension_questions', 'grammar_focus'] as const;
const tabs = ['overview', ...sections, 'listening', 'speaking'] as const;

export const LessonStudioModal = (props: LessonStudioModalProps) =>
  <Studio key={JSON.stringify([props.mediaSource, props.youtubeId, props.videoTitle])} {...props} />;

function Studio({ isOpen, onClose, videoTitle, mediaSource = 'youtube', youtubeId = '',
  duration = 0, subtitles = [], learningLanguage = 'en', onSeekToTime }: LessonStudioModalProps) {
  const t = useStudioCopy();
  const checks = useQuestionChecks(isOpen);
  const labels = useTeacherCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  const [level, setLevel] = useState('B1');
  const [focus, setFocus] = useState('');
  const [mode, setMode] = useState<'full' | 'custom'>('full');
  const [from, setFrom] = useState('0:00');
  const [to, setTo] = useState<string>();
  const lines = useMemo(() => isOpen ? lessonLines(subtitles) : [], [isOpen, subtitles]);
  const limit = useMemo(() => Math.ceil(Number.isFinite(duration) && duration > 0
    ? duration : lines.reduce((end, cue) => Math.max(end, cue.end), 0)), [lines, duration]);
  const until = to ?? timeLabel(limit);
  const selection = useMemo(() => mode === 'custom'
    ? selectRange(lines, limit, from, until) : { clip: lines }, [mode, lines, limit, from, until]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [chosenSize, setChosenSize] = useState<Size>();
  const [progress, setProgress] = useState('');
  const [report, setReport] = useState({total:0, missed:0, fallback:0});
  const job = useRef<AbortController>();
  const [tab, setTab] = useState<typeof tabs[number]>('overview');
  const [plan, setPlan] = useState<LessonPlan | null>(null);
  const [settings, setSettings] = useState(true);
  const [busy, setBusy] = useState<'generate' | 'save' | 'share' | 'print' | null>(null);
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const node = dialog.current;
    if (!isOpen || !node) return;
    if (node.showModal) node.showModal();
    else node.open = true;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      job.current?.abort();
      node.close?.();
      document.body.style.overflow = overflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;
  const title = sanitizeLessonTitle(videoTitle);
  const clip = selection.clip?.length ? selection.clip : undefined;
  const size = chosenSize ?? defaultSize(clip || []);
  const sceneCount = clip ? scenesFor(clip, size).length : 0;
  const listening = plan ? listeningTasks(plan) : [];
  const rangeError = 'error' in selection && selection.error;
  const edit = (patch: Partial<LessonPlan>) => {
    if (!plan || busy) return;
    if (patch.comprehension_questions) checks.reset(undefined, patch.comprehension_questions);
    setPlan({ ...plan, ...patch });
    setToken('');
    setMessage('');
    setError('');
  };

  const generate = async () => {
    if (!clip || busy) return;
    setBusy('generate');
    setError('');
    setMessage('');
    const controller = new AbortController();
    job.current = controller;
    try {
      const result = await buildPack({
        title, language: learningLanguage, target_level: level, media_source: mediaSource,
        youtube_id: youtubeId, subtitles: clip, custom_focus: focus.trim() || undefined,
      }, size, controller.signal, (done,total) => setProgress(total > 1 ? done + ' / ' + total : ''));
      if (controller.signal.aborted) return;
      const {plan:draft,source,missed,total,fallback} = result;
      if (!sections.some(key => draft[key]?.length)) {
        setError(t.noContent);
        return;
      }
      setReport({missed,total,fallback});
      setExpanded(null);
      checks.reset({ subtitles: reviewContext(source, draft.comprehension_questions ?? []), level, focus: focus.trim() });
      setPlan({ ...draft, level, title: draft.title || title });
      setTab('overview');
      setToken('');
      setSettings(false);
    } catch {
      if (!controller.signal.aborted) setError(t.failed);
    } finally {
      job.current = undefined;
      setProgress('');
      setBusy(null);
    }
  };

  const publish = async (action: 'share' | 'save' | 'print') => {
    if (!plan || busy || checks.pending) return;
    if (!sections.some(key => plan[key].length) || !plan.title.trim() || !plan.comprehension_questions.every(validQuestion) ||
        plan.vocabulary.some(v => !v.word.trim() || !v.definition.trim())) {
      setError(t.invalid);
      return;
    }
    setError('');
    setMessage('');
    setBusy(action);
    try {
      const verified = await checks.reviewAll(plan.comprehension_questions);
      if (verified === null) return;
      if (!verified) {
        setTab('comprehension_questions');
        return;
      }
      if (action === 'print') {
        window.print();
        return;
      }
      const link = token || (await LessonService.saveLesson({
        title: plan.title.trim(), target_level: plan.level, media_source: mediaSource,
        youtube_id: youtubeId, content: plan,
        review_source: plan.comprehension_questions.length ? checks.source.current?.subtitles : undefined,
      })).share_token;
      setToken(link);
      if (action === 'share') {
        const url = window.location.origin + '/lesson/' + link;
        try {
          await navigator.clipboard.writeText(url);
          setMessage(t.copied);
        } catch {
          setMessage(url);
        }
      }
    } catch (err) {
      if (checks.applyRejection(err, plan.comprehension_questions)) setTab('comprehension_questions');
      else setError(labels.failure);
    } finally {
      setBusy(null);
    }
  };

  const blocked = plan?.comprehension_questions.flatMap((q, i) => checks.needsReview(q) ? [i + 1] : []) ?? [];
  const reviewing = !!busy && checks.pending?.action === 'review';
  const locked = !!busy || !!checks.pending;
  const incomplete = sections.filter(key => !plan?.[key].length);
  const status = plan?.draft_status?.provider_used === 'transcript_fallback'
    ? t.fallback : t.review;
  const switchMode = () => {
    setSettings(!settings);
    setError('');
    setMessage('');
  };

  return (
    <dialog ref={dialog} className={styles.studio} data-editor={!settings} aria-label={t.title}
      aria-modal="true" onKeyDown={event => event.stopPropagation()}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      {plan && !settings && <article className={styles.worksheet}>
        <h1>{plan.title} · {plan.level}</h1>
        <p>{plan.summary}</p>
        {!!listening.length && <><h2>{t.listening}</h2><p>{t.listenHelp}</p>
          {listening.map(task => <p key={task.time}>{timeLabel(task.time)} · {task.prompt}</p>)}</>}
        {!!plan.vocabulary.length && <h2>{t.vocabulary}</h2>}
        {plan.vocabulary.map((v, i) => <p key={i}><b>{v.word}</b> — {v.definition}</p>)}
        {!!plan.comprehension_questions.length && <h2>{t.comprehension_questions}</h2>}
        {plan.comprehension_questions.map((q, i) => <section key={i}>
          <b>{i + 1}. {q.question}</b>
          <ol type="A">{q.options.map((option, n) => <li key={n}>{option}</li>)}</ol>
        </section>)}
        {!!plan.grammar_focus.length && <h2>{t.grammar_focus}</h2>}
        {plan.grammar_focus.map((g, i) => <p key={i}>{g.exercise_gap_fill}</p>)}
        {!!plan.speaking_prompts.length && <h2>{t.speaking}</h2>}
        {plan.speaking_prompts.map((prompt, i) => <p key={i}>{prompt}</p>)}
        {plan.homework_idea && <><h2>{labels.homework}</h2><p className={styles.homework}>{plan.homework_idea}</p></>}
      </article>}
      <Modal.Header title={t.title} subtitle={title} icon={<GraduationCap size={20} />} onClose={onClose} />
      <Modal.Body key={settings ? 'setup' : tab}>
        {settings ? (
          <div className={styles.stack}>
            {lines.length > 0 && <section className={styles.source}>
              <SegmentedControl<'full' | 'custom'> ariaLabel={t.clip} roleMode="group"
                className={styles.modes} value={mode} disabled={!!busy}
                onChange={value => { setMode(value); setError(''); }}
                options={[{ value: 'full', label: t.fullVideo }, { value: 'custom', label: t.customRange }]} />
              {mode === 'custom' && <div className={styles.range}>
                <label>{t.from}<Input value={from} disabled={!!busy} placeholder="0:00"
                  onChange={e => { setFrom(e.target.value); setError(''); }} /></label>
                <label>{t.to}<Input value={until} disabled={!!busy} placeholder={timeLabel(limit)}
                  onChange={e => { setTo(e.target.value); setError(''); }} /></label>
              </div>}
              <div className={styles.row}>
                <Clock size={16} aria-hidden="true" />
                <strong>{t.videoDuration} · {timeLabel(limit)}</strong>
                {clip && <span>{t.lines} · {clip.length}</span>}
              </div>
              {rangeError && <div role="alert" className={styles.rangeError}>{t[rangeError]}</div>}
              {mode === 'full' && lines.length > 90 && <small>{t.wholeHint}</small>}
              {mode === 'custom' && clip && <p>{clip.slice(0, 3).map(cue => cue.text).join(' ')}</p>}
            </section>}
            <div>
              <div className={styles.label}>{t.level} · CEFR</div>
              <div className={styles.levels} role="group" aria-label={t.level}>
                {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(value => (
                  <Button key={value} variant={level === value ? 'primary' : 'secondary'}
                    aria-pressed={level === value} onClick={() => setLevel(value)} disabled={!!busy}>{value}</Button>
                ))}
              </div>
            </div>
            <div>
              <div className={styles.row}><strong>{t.size}</strong>
                {sceneCount > 0 && <span>{t.scenes} · {sceneCount}</span>}
              </div>
              <div className={styles.sizes} role="group" aria-label={t.size}>
                {(Object.keys(sizes) as Size[]).map(value => <Button key={value}
                  disabled={!!busy} aria-pressed={size === value}
                  variant={size === value ? 'primary' : 'secondary'}
                  onClick={() => setChosenSize(value)}>{t[value]}</Button>)}
              </div>
              {sceneCount > 0 && sceneCount < sizes[size].scenes && <small>{t.limited}</small>}
            </div>
            <label><span className={styles.label}>{t.focus}</span>
              <Input value={focus} maxLength={240} placeholder={t.hint} disabled={!!busy}
                onChange={e => setFocus(e.target.value)} />
            </label>
            {!lines.length ? <div className={styles.note} role="status">
              {t.empty}
            </div> : plan && <p className={styles.note}>{t.newDraft}</p>}
          </div>
        ) : plan && (
          <div className={styles.stack}>
            <nav className={styles.tabs} aria-label={t.title}>
              {tabs.map(key => <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
                {t[key]}{key !== 'overview' && <small>{key === 'speaking' ? plan.speaking_prompts.length : key === 'listening' ? listening.length : plan[key].length}</small>}
              </button>)}
            </nav>
            {tab === 'overview' && <>
              <div role="status" className={styles.note}>
                <strong>{plan.level} · </strong>{status}
                {report.total > 1 && <div>{t.scenes} · {report.total-report.missed} / {report.total}</div>}
                {report.missed > 0 && <div>{t.missed} · {report.missed}</div>}
                {report.fallback > 0 && report.total > 1 && <div>{t.reserve} · {report.fallback}</div>}
                {!!incomplete.length && <div>{t.partial} {incomplete.map(key => t[key]).join(', ')}. {t.missing}</div>}
              </div>
              <label>{labels.title}<Input value={plan.title} onChange={e => edit({ title: e.target.value })} /></label>
              <label>{labels.summary}<Textarea value={plan.summary} onChange={e => edit({ summary: e.target.value })} /></label>
              <label>{labels.homework}<Textarea value={plan.homework_idea} onChange={e => edit({ homework_idea: e.target.value })} /></label>
            </>}
            {tab === 'vocabulary' && <>
              {plan.vocabulary.map((v, i) => {
                const update = (patch: Partial<typeof v>) =>
                  edit({ vocabulary: plan.vocabulary.map((item, n) => i === n ? { ...item, ...patch } : item) });
                return <section className={styles.word} key={i}>
                  <div>
                    <button type="button" className={styles.wordToggle} aria-expanded={expanded === i}
                      onClick={() => setExpanded(expanded === i ? null : i)}><small>{v.cefr}</small><strong>{v.word || labels.term}</strong>
                      <span>{v.definition}</span></button>
                    {expanded === i && <div className={styles.fields}>
                      <Input aria-label={labels.term} placeholder={labels.term} value={v.word}
                        onChange={e => update({ word: e.target.value, cue_ref: undefined, source_type: 'teaching_example', timestamp_sec: 0 })} />
                      <Input aria-label={labels.definition} placeholder={labels.definition} value={v.definition}
                        onChange={e => update({ definition: e.target.value })} />
                      <Textarea aria-label={t.context} placeholder={t.context} value={v.context}
                        onChange={e => update({ context: e.target.value, cue_ref: undefined, source_type: 'teaching_example', timestamp_sec: 0 })} />
                      <Button size="sm" variant="ghost" onClick={() => {
                        setExpanded(null);
                        edit({ vocabulary: plan.vocabulary.filter((_, n) => n !== i) });
                      }}>{labels.removeWord}</Button>
                    </div>}
                  </div>
                  {v.cue_ref && <Button variant="secondary" size="sm" disabled={!onSeekToTime}
                      onClick={() => onSeekToTime?.(v.timestamp_sec)}>{t.quote} ({timeLabel(v.timestamp_sec)})</Button>}
                </section>;
              })}
              <Button variant="secondary" onClick={() => { setExpanded(plan.vocabulary.length); edit({ vocabulary: [...plan.vocabulary, {
                word: '', definition: '', context: '', timestamp_sec: 0, cefr: plan.level, source_type: 'teaching_example',
              }] }); }}>{labels.word}</Button>
            </>}
            {tab === 'comprehension_questions' && <QuestionEditor questions={plan.comprehension_questions}
              actions={(q, i) => checks.actions(q, plan.comprehension_questions, replacement => {
                edit({ comprehension_questions: plan.comprehension_questions.map((item, n) => i === n ? replacement : item) });
              }, !!busy)}
              evidence={q => q.cue_ref && <div className={styles.note}>
                <strong>{t.quote} · {timeLabel(q.cue_ref.start_sec)}</strong>
                <p>{q.cue_ref.quote}</p>
              </div>}
              onChange={questions => edit({ comprehension_questions: questions })} />}
            {tab === 'listening' && <>
              <p className={styles.note}>{listening.length ? t.listenHelp : t.missing}</p>
              {listening.map(task => <section className={styles.item} key={task.time}>
                <div className={styles.row}>
                  <Button size="sm" variant="secondary" disabled={!onSeekToTime} onClick={() => onSeekToTime?.(task.time)}>
                    {timeLabel(task.time)}
                  </Button>
                  <strong>{task.prompt}</strong>
                </div>
                <span>{labels.answer} · {task.answer}</span>
              </section>)}
            </>}
            {tab === 'grammar_focus' && <>
              {!plan.grammar_focus.length && <p>{t.missing}</p>}
              {plan.grammar_focus.map((g, i) => <section className={styles.item} key={i}>
                <strong>{g.pattern}</strong><p>{g.rule}</p>
                <p>{g.cue_ref ? t.videoQuote + ' (' + timeLabel(g.cue_ref.start_sec) + ')' : t.example}: “{g.example_from_video}”</p>
                <p>{g.exercise_gap_fill}</p><strong>{labels.answer} · {g.exercise_answer}</strong>
              </section>)}
            </>}
            {tab === 'speaking' && <label>{labels.speaking}
              <Textarea rows={6} value={plan.speaking_prompts.join('\n')}
                onChange={e => edit({ speaking_prompts: e.target.value.split('\n') })} /></label>}
          </div>
        )}
      </Modal.Body>
      {reviewing && plan && checks.pending && <div role="status" className={styles.notice}>
        {t.checking} {plan.comprehension_questions.indexOf(checks.pending.question) + 1} / {plan.comprehension_questions.length}
      </div>}
      {!settings && !busy && !error && blocked.length > 0 && <div role="alert" className={styles.notice}>
        {t.reviewBlocked.replace('{numbers}', blocked.join(', '))}
      </div>}
      {error && <div className={styles.notice} role="alert">{error}</div>}
      {message && <div className={styles.notice} role="status">{message}</div>}
      <Modal.Footer className={styles.actions}>
        {settings ? <>
          {busy === 'generate' && <Button variant="secondary" onClick={() => job.current?.abort()}>{t.stop}</Button>}
          {!busy && plan && <Button variant="secondary" onClick={switchMode}>{t.return}</Button>}
          <Button onClick={generate} disabled={!clip || !!busy}>
            {busy ? <><Loader2 className="animate-spin" size={16} /><span role="status">{t.generating} {progress}</span></> : plan ? t.retry : t.action}
          </Button>
        </> : <>
          <Button variant="ghost" disabled={!!busy} onClick={switchMode}><SlidersHorizontal size={16} />{t.settings}</Button>
          <Button variant="ghost" aria-label={t.print} data-tip={t.print} disabled={locked} onClick={() => publish('print')}><Printer size={16} /></Button>
          <Button variant="secondary" disabled={locked} onClick={() => publish('share')}>
            {busy === 'share' ? <Loader2 className="animate-spin" size={16} /> : <Link2 size={16} />}{t.share}
          </Button>
          <Button disabled={locked || !!token} onClick={() => publish('save')}>
            {busy === 'save' && <Loader2 className="animate-spin" size={16} />}{token ? t.saved : labels.saveNew}
          </Button>
        </>}
      </Modal.Footer>
    </dialog>
  );
}
