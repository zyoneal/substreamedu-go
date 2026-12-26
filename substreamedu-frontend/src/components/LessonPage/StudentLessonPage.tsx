import { formatTimestampSec } from '../../utils/videoTimestampUtils';
import { useStudioCopy, useGapHint } from '../../locales/lessonStudio';
import { grammarClue, grammarHint, usableGrammar } from './grammar.logic';
import { constants } from '../../constants/constants';
import { useTeacherCopy } from '../../locales/teacher';
import { draftKey, readDraft, emptyDraft, HomeworkDraft } from './homeworkDraft.logic';
import { listeningTasks } from './listening.logic';
import { HomeworkPractice, practiceItems } from './HomeworkPractice';
import { MistakePractice } from './MistakePractice';
import React, { useEffect, useState, useRef, useContext, useMemo } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useIntl } from 'react-intl';
import { ArrowLeft, ArrowRight, Check, Lightbulb, Printer, Volume2, X } from 'lucide-react';
import {
  LessonService,
  LessonResponse,
  LessonGrammarPoint,
} from '../../services/LessonService';
import { GroupService, StudentAttempt, SubmitAssignmentResult } from '../../services/GroupService';
import { LessonVocabulary } from './LessonVocabulary';
import { AuthContext } from '../../store/AuthContext';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { prefersReducedMotion } from '../PhraseStage/usePhraseStage';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import base from '../GroupsPage/GroupsPage.module.css';
import { ConfirmModal } from '../ui';
import { LessonStack, Layer } from './room/LessonStack';
import { LessonNotice } from './room/LessonNotice';
import { share } from './room/lessonRoom.logic';
import room from './room/LessonRoom.module.css';
import { usePrintWithoutHeader } from './usePrintWithoutHeader';
import styles from './StudentLessonPage.module.css';

type Clip = ReturnType<typeof listeningTasks>[number];

function ListeningGap({ task, index, play, playing, answer, change }: {
  answer: string; change: (value: string) => void;
  task: Clip; index: number; play?: () => void; playing: boolean;
}) {
  const t = useStudioCopy();
  const hint = useGapHint(task.count);
  const [checked, setChecked] = useState(false);
  const [shown, setShown] = useState(false);
  const normalized = (value: string) => value.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g,' ').replace(/[.,!?…]+$/, '');
  const correct = checked && normalized(answer) === normalized(task.answer);
  const time = formatTimestampSec(task.time);
  const [before, after] = task.prompt.split('___');
  const id = React.useId();
  return <div className={styles.plank} data-state={correct ? 'right' : undefined}>
    <div className={styles.clipRow}>
      <strong>{t.clipNumber} {index + 1}</strong>
      {play ? <button type="button" className={base.textButton} onClick={play}>
        <Volume2 size={20} aria-hidden="true" /> {playing ? t.stop : t.playClip} · {time}
      </button> : <span>{t.atTime} <strong>{time}</strong></span>}
    </div>
    <p className={styles.clipPrompt} id={id}>{before}<strong className={styles.blank} data-full={correct || shown}>
      {correct || shown ? task.answer : '___'}</strong>{after}</p>
    <div className={styles.clipActions}>
      <input className={styles.answer} aria-label={t.gapLabel+' '+(index+1)} aria-describedby={id} placeholder={hint}
        value={answer} autoComplete="off" spellCheck={false} autoCapitalize="none"
        onChange={e=>{ change(e.target.value); setChecked(false); setShown(false); }}
        onKeyDown={e=>{ if(e.key==='Enter' && answer.trim()) setChecked(true); }} />
      <button type="button" className={styles.check} disabled={!answer.trim() || correct} onClick={()=>setChecked(true)}>{t.gapCheck}</button>
    </div>
    {checked && <div className={styles.clipRow}>
      <span role="status">{correct ? t.gapCorrect : shown ? t.gapRevealed : t.again}</span>
      {!correct && !shown && <button type="button" className={base.textButton} onClick={()=>setShown(true)}>{t.revealGap}</button>}
    </div>}
  </div>;
}

function ListeningPractice({ tasks, seek, visible, answers, change }: {
  answers: HomeworkDraft['listening']; change: (index: number, value: string) => void;
  tasks: Clip[]; seek?: (time: number) => void; visible: boolean;
}) {
  const t = useStudioCopy();
  const picker = useRef<HTMLInputElement>(null);
  const media = useRef<HTMLVideoElement>(null);
  const [file, setFile] = useState<File>();
  const [playing, setPlaying] = useState<Clip>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const player = media.current;
    if (!file || !player) return;
    const url = URL.createObjectURL(file);
    player.src = url;
    return () => {
      player.pause();
      player.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [file]);
  useEffect(() => {
    if (!visible && file) media.current?.pause();
  }, [visible, file]);

  function listen(task: Clip) {
    const player = media.current;
    const start = Math.max(0,task.time-1);
    if (seek) return seek(start);
    if (!player) return;
    if (playing === task) return player.pause();
    if (player.duration <= task.time) {
      player.pause();
      setFailed(true);
      return;
    }
    setFailed(false);
    player.currentTime = start;
    setPlaying(task);
    player.play().catch(error => {
      if (error.name !== 'AbortError') { setFailed(true); setPlaying(undefined); }
    });
  }

  return <Part title={t.listening} hint={t.listenTask} hidden={!visible}>
    {!seek && <>
      <input type="file" accept="video/*" ref={picker} hidden onChange={event=>{
        const selected = event.target.files?.[0];
        if (selected) { if (file) media.current?.pause(); setFile(selected); setFailed(false); setPlaying(undefined); }
        event.target.value = '';
      }}/>
      <video hidden playsInline preload="metadata" ref={media}
        onPause={()=>setPlaying(undefined)} onEnded={()=>setPlaying(undefined)}
        onError={()=>{setFailed(true); setPlaying(undefined);}}
        onTimeUpdate={e=>{
          if (playing && !e.currentTarget.seeking && e.currentTarget.currentTime >= Math.max(playing.end,playing.time+1)+0.35) e.currentTarget.pause();
        }}/>
      <div className={styles.clipSource}>
        <button type="button" className={base.boxButton} onClick={()=>picker.current?.click()}>{file ? t.changeFilm : t.chooseFilm}</button>
        <span>{file ? file.name : t.listenLocal}</span>
      </div>
      {failed && <p role="alert" className={base.alert}>{t.clipError}</p>}
    </>}
    {tasks.map((task,i) => <ListeningGap key={task.time+task.prompt} task={task} index={i}
      answer={answers[i] || ''} change={value=>change(i,value)}
      playing={playing === task} play={seek || file ? ()=>listen(task) : undefined}/>)}
  </Part>;
}

function GrammarGap({ item, index, answer, checked, change, check, locked }: {
  item: LessonGrammarPoint; locked: boolean; index: number; answer: string; checked: boolean;
  change: (value: string) => void; check?: () => void;
}) {
  const t = useStudioCopy();
  const [hint, setHint] = useState(false);
  const id = React.useId();
  const expected = item.exercise_answer.trim();
  const placeholder = useGapHint(expected.split(/\s+/).length);
  const correct = checked && answer.trim().toLowerCase() === expected.toLowerCase();
  const [before, after] = item.exercise_gap_fill.split('___');
  return <div className={styles.plank} data-state={checked ? (correct ? 'right' : 'wrong') : undefined}>
    <div className={styles.clipRow}>
      <strong>{t.grammarExercise} {index + 1}</strong>
      {!checked && !locked && <button type="button" className={base.textButton} aria-expanded={hint} onClick={()=>setHint(!hint)}>
        <Lightbulb size={20} aria-hidden="true" /> {t.grammarHint}
      </button>}
    </div>
    <div id={id}>
      <p className={styles.grammarClue}>{t[grammarClue(item)]}</p>
      <p className={styles.clipPrompt}>{before}<strong className={styles.blank} data-full={checked}>
        {checked ? expected : hint ? grammarHint(expected) : '___'}</strong>{after}</p>
    </div>
    <div className={styles.clipActions}>
      <input className={styles.answer} disabled={locked} aria-label={t.grammarExercise+' '+(index+1)} placeholder={placeholder}
        aria-describedby={id} value={answer} autoComplete="off" spellCheck={false}
        onChange={e=>change(e.target.value)} onKeyDown={e=>{if(e.key==='Enter') check?.();}} />
      {check && <button type="button" className={styles.check} disabled={locked || !answer.trim() || correct} onClick={check}>{t.gapCheck}</button>}
    </div>
    {checked && <div className={styles.grammarFeedback}>
      <strong role="status">{correct ? t.gapCorrect : t.grammarAnswer+' — '+expected}</strong>
      <h3 className={styles.grammarTitle}>{item.pattern}</h3>
      <p className={styles.grammarRule}>{item.rule}</p>
      {item.example_from_video && item.example_from_video !== item.exercise_gap_fill.replace('___',expected) &&
        <p className={styles.grammarExample}>{item.example_from_video}</p>}
    </div>}
  </div>;
}

/** One part of the lesson: what it is on the left, the work on the right. */
function Part({ title, hint, hidden, children }: { title: React.ReactNode; hint?: React.ReactNode; hidden?: boolean; children: React.ReactNode }) {
  return <section className={styles.part} hidden={hidden}>
    <div className={styles.aside}>
      <h2>{title}</h2>
      {hint && <p>{hint}</p>}
    </div>
    <div className={styles.work}>{children}</div>
  </section>;
}

type SectionTab = 'listening' | 'all' | 'vocab' | 'quiz' | 'grammar' | 'speaking';

export const StudentLessonView: React.FC<{ preview?: LessonResponse; onBack?: () => void }> = ({ preview, onBack }) => {
  const intl = useIntl();
  useRoomHeader('lesson');
  usePrintWithoutHeader();
  const { shareToken } = useParams<{ shareToken: string }>();
  const [searchParams] = useSearchParams();
  const assignmentId = preview ? null : searchParams.get('assignmentId');
  const { isLoggedIn } = useContext(AuthContext);

  const [lesson, setLesson] = useState<LessonResponse | null>(preview || null);
  const [isLoading, setIsLoading] = useState(!preview);
  const [missing, setMissing] = useState(false);
  const [activeTab, setActiveTab] = useState<SectionTab>('all');

  const {teacherFeedback, back: backToDraft} = useTeacherCopy();
  const [draft, setDraft] = useState(emptyDraft);
  const {quiz: userAnswers, grammar: grammarInputs, notes: speakingNotes} = draft;
  const storageKey = useRef<string>();
  const [draftStatus,setDraftStatus] = useState<'draftRestored'|'draftSaved'|'draftUnavailable'>();
  const [grammarChecked, setGrammarChecked] = useState<Record<number, boolean>>({});
  const [confirming, setConfirming] = useState(false);
  const [submittingAssignment, setSubmittingAssignment] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<SubmitAssignmentResult | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState<StudentAttempt>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const complete = submissionResult || (attempt?.status === 'completed' ? attempt : null);
  const locked = !!assignmentId && (!attempt || !!complete || submittingAssignment);

  const listening = useMemo(() => lesson?.content ? listeningTasks(lesson.content) : [], [lesson]);

  function edit(changes: Partial<HomeworkDraft>) {
    if (locked) return;
    const next = {...draft,...changes};
    setDraft(next);
    if (!assignmentId || !lesson || !storageKey.current) return;
    try {
      if (storageKey.current !== draftKey(assignmentId,lesson.id)) throw Error('Account changed');
      localStorage.setItem(storageKey.current, JSON.stringify(next));
      setDraftStatus('draftSaved');
    } catch {
      setDraftStatus('draftUnavailable');
    }
  }

  function discardDraft() {
    try {
      if (storageKey.current) localStorage.removeItem(storageKey.current);
    } catch {
      // A completed server attempt always takes precedence over local storage.
    }
    storageKey.current = undefined;
  }

  useEffect(() => {
    if (!assignmentId || !isLoggedIn || !lesson) return;
    let active = true;
    GroupService.openAssignment(assignmentId).then(saved => {
      if (!active) return;
      if (saved.assignmentId !== assignmentId || saved.lessonId !== lesson.id ||
          !['opened','completed'].includes(saved.status)) throw Error('Invalid attempt');
      try {
        storageKey.current = draftKey(assignmentId,lesson.id);
        if (saved.status === 'opened') {
          const restored = readDraft(storageKey.current,lesson,listening.length);
          if (restored) {
            setDraft(restored);
            setDraftStatus('draftRestored');
          }
        }
      } catch {
        setDraftStatus('draftUnavailable');
      }
      if (saved.status === 'completed') {
        discardDraft();
        setDraft({...emptyDraft(),quiz:saved.answers.comprehension || {},grammar:saved.answers.grammar || {}});
      }
      setAttempt(saved);
    }).catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [assignmentId, isLoggedIn, lesson, refresh, listening.length]);

  useEffect(() => {
    if (!assignmentId || !isLoggedIn || complete) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === constants.userId || event.key === null) {
        // Recheck the session before another account can see or submit this work.
        window.location.reload();
      } else if (event.key === storageKey.current && event.newValue === null) {
        setConfirming(false);
        setAttempt(undefined);
        setRefresh(n=>n+1);
      }
    };
    window.addEventListener('storage',onStorage);
    return () => window.removeEventListener('storage',onStorage);
  }, [assignmentId, isLoggedIn, complete]);

  const handleSubmitAssignment = async () => {
    if (!assignmentId || locked || !isLoggedIn) return;
    setConfirming(false);
    setSubmittingAssignment(true);
    setSubmissionError(null);
    try {
      const result = await GroupService.submitAssignment(assignmentId, userAnswers, grammarInputs);
      discardDraft();
      setSubmissionResult(result);
    } catch (error) {
      if ((error as {response?:{status:number}}).response?.status === 409) {
        setAttempt(undefined);
        setRefresh(n=>n+1);
      } else setSubmissionError(t.submitError);
    } finally {
      setSubmittingAssignment(false);
    }
  };

  const [known, setKnown] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const videoIframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (preview || !shareToken) return;

    let isMounted = true;
    setIsLoading(true);
    LessonService.getSharedLesson(shareToken)
      .then((data) => {
        if (isMounted) {
          setDraft(emptyDraft());
          setGrammarChecked({});
          setLesson(data);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setMissing(true);
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [shareToken, preview]);

  const t = useStudioCopy();
  // Keep original indices for graded assignments, including older worksheets.
  const grammar = useMemo(() => (lesson?.content?.grammar_focus || [])
    .map((item,index) => ({ item,index }))
    .filter(({item}) => assignmentId || usableGrammar(item)), [lesson, assignmentId]);
  const playPronunciation = (word: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleSeekVideo = (seconds: number) => {
    if (videoIframeRef.current && videoIframeRef.current.contentWindow) {
      videoIframeRef.current.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'seekTo',
          args: [seconds, true],
        }),
        '*'
      );
      videoIframeRef.current.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'playVideo',
          args: [],
        }),
        '*'
      );
    }
  };

  const handleSelectQuizAnswer = (questionIdx: number, optionIdx: number) => {
    if (locked || (!assignmentId && userAnswers[questionIdx] !== undefined)) return;
    edit({quiz:{...userAnswers,[questionIdx]:optionIdx}});
  };

  const handleCheckGrammar = (idx: number) => {
    if (!grammarInputs[idx]?.trim()) return;
    setGrammarChecked((prev) => ({ ...prev, [idx]: true }));
  };

  const totalQuestions = lesson?.content?.comprehension_questions?.length || 0;
  const answeredQuestionsCount = Object.keys(userAnswers).length;
  const showResults = !assignmentId || !!complete;
  const gradedGrammar = grammar.filter(({item}) => item.exercise_answer?.trim());
  const total = totalQuestions + gradedGrammar.length;
  const answered = answeredQuestionsCount + gradedGrammar.filter(({index}) => grammarInputs[index]?.trim()).length;
  const progress = total > 0 && <p>{t.answered}: {answered} / {total} · {t.unanswered}: {total - answered}</p>;
  const correctCount = Object.entries(userAnswers).filter(([qIdx, answerIdx]) => {
    const question = lesson?.content?.comprehension_questions[parseInt(qIdx, 10)];
    return question && question.correct_index === answerIdx;
  }).length;

  if (assignmentId && (!isLoggedIn || loadFailed)) {
    return <LessonNotice alert title={isLoggedIn ? t.attemptError : t.loginHomework}>
      {isLoggedIn && <button type="button" className={base.boxButton} onClick={()=>{setLoadFailed(false); setRefresh(n=>n+1);}}>{t.retryAttempt}</button>}
    </LessonNotice>;
  }

  if (isLoading || (assignmentId && lesson && !attempt)) return <LessonNotice loading title={t.sheetLoading} />;

  if (missing || !lesson) {
    return <LessonNotice title={t.sheetMissing} text={t.sheetMissingHint}>
      <Link to="/videos" className={base.boxButton}>{t.sheetExplore}<ArrowRight size={24} aria-hidden="true" /></Link>
    </LessonNotice>;
  }

  const { content } = lesson;
  const exercises = complete && complete.score < complete.maxScore
    ? practiceItems(content, userAnswers, grammarInputs) : [];
  const practiceParams = new URLSearchParams(searchParams);
  if (exercises.length && searchParams.get('practice') === 'mistakes') {
    practiceParams.delete('practice');
    return <HomeworkPractice title={content.title || lesson.title} items={exercises} back={'?' + practiceParams}/>;
  }
  practiceParams.set('practice', 'mistakes');

  const answeredIn = (answers: Record<number, unknown>) =>
    Object.values(answers).filter(value => typeof value !== 'string' || value.trim()).length;
  const layers: Layer<SectionTab>[] = ([
    { id: 'vocab', name: t.vocabulary, count: content.vocabulary?.length || 0, done: preview ? 0 : known },
    { id: 'listening', name: t.listening, count: listening.length, done: complete ? listening.length : answeredIn(draft.listening) },
    { id: 'quiz', name: t.sheetQuiz, count: totalQuestions, done: answeredQuestionsCount },
    { id: 'grammar', name: t.grammar_focus, count: grammar.length, done: grammar.filter(({index}) => grammarInputs[index]?.trim()).length },
    { id: 'speaking', name: t.sheetTalk, count: content.speaking_prompts?.length || 0, done: answeredIn(speakingNotes) },
  ] as const).filter(({ count }) => count > 0).map(({ id, name, count, done }) => ({ id, name, count, fill: share(done, count) }));
  const shows = (tab: SectionTab) => activeTab === 'all' || activeTab === tab;

  const choose = (tab: SectionTab) => {
    setActiveTab(tab);
    // The chosen part is right under the first screen.
    if (tab !== 'all') body.current?.scrollIntoView?.({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <main className={`${base.page} ${room.page} ${styles.page}`}>
      <header className={styles.first}>
        <div className={styles.head}>
          {onBack && <button type="button" className={base.textButton} onClick={onBack}><ArrowLeft size={18} aria-hidden="true" />{backToDraft}</button>}
          <p className={styles.facts}><span>{lesson.target_level || content.level || 'B1'}</span> · {content.estimated_time_min || 45} {t.sheetMinutes}</p>
          <h1 data-long={Array.from(content.title || lesson.title).length > 34}>{content.title || lesson.title}</h1>
          {content.summary && <p className={styles.summary}>{content.summary}</p>}
          {assignmentId && <div role="status" className={styles.status}>{complete
            ? <><strong className={styles.score}>{t.turnedIn}{complete.maxScore > 0 ? ' · '+complete.score+' / '+complete.maxScore : ''}</strong> <span>{t.readOnlyHomework}</span></>
            : t.oneAttempt}</div>}
          {attempt?.status === 'completed' && attempt.feedback && (
            <section className={styles.feedback}>
              <strong>{teacherFeedback}</strong>
              <p>{attempt.feedback}</p>
            </section>
          )}
          <div className={`${base.actions} ${styles.tools}`}>
            {!!exercises.length && <Link className={base.boxButton} to={'?' + practiceParams}>{t.practice} · {exercises.length}</Link>}
            <button type="button" className={base.textButton} onClick={() => window.print()} data-tip={t.sheetPrintHint}>
              <Printer size={20} aria-hidden="true" />{t.sheetPrint}
            </button>
          </div>
        </div>
        <div className={styles.scene}>
          <LessonStack label={t.sheetSections} whole={intl.formatMessage({ id: 'lesson.whole', defaultMessage: 'Whole lesson' })}
            layers={layers} value={activeTab} all="all" onChange={choose} />
          <p className={styles.legend}>
            {intl.formatMessage({ id: 'lesson.parts', defaultMessage: 'Every layer is a part of the lesson. Press one to see only it.' })}
            {!complete && !preview && ' ' + intl.formatMessage({ id: 'lesson.fills', defaultMessage: 'It fills with color as you answer.' })}
          </p>
        </div>
      </header>

      <div ref={body} className={styles.body} data-video={Boolean(lesson.youtube_id)}>
        {lesson.youtube_id && (
          <div className={styles.videoWrapper}>
            <div className={styles.screen}>
              <iframe
                ref={videoIframeRef}
                src={`https://www.youtube-nocookie.com/embed/${lesson.youtube_id}?enablejsapi=1&rel=0`}
                title={content.title || lesson.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        )}
        <div className={styles.parts}>
          {shows('vocab') && content.vocabulary?.length > 0 && (
            <LessonVocabulary key={'words:'+lesson.id} lesson={lesson} groupName={attempt?.groupName} preview={!!preview} seek={handleSeekVideo} speak={playPronunciation} onKnown={setKnown}/>
          )}

          {listening.length > 0 && (complete ? (
            <Part title={t.listening} hidden={!shows('listening')}>
              {listening.map(task => <div key={task.time+task.prompt} className={styles.plank}><p className={styles.clipPrompt}>
                <strong>{formatTimestampSec(task.time)}</strong> {task.prompt.replace('___', () => task.answer)}
              </p></div>)}
            </Part>
          ) : <ListeningPractice key={lesson.id} tasks={listening}
            answers={draft.listening} change={(index,value)=>edit({listening:{...draft.listening,[index]:value}})}
            visible={shows('listening')} seek={lesson.youtube_id ? handleSeekVideo : undefined}/>)}

          {shows('quiz') && totalQuestions > 0 && (
            <Part title={t.sheetQuizTitle} hint={complete ? t.readOnlyHomework : assignmentId ? t.editAnswers : t.sheetQuizHint}>
              {content.comprehension_questions.map((q, idx) => {
                const selectedIdx = userAnswers[idx];
                const isAnswered = showResults && selectedIdx !== undefined;
                return (
                  <div key={idx} className={styles.question}>
                    <h3>{idx + 1}. {q.question}</h3>
                    <div className={styles.options}>
                      {q.options.map((opt, optIdx) => {
                        const state = !isAnswered ? undefined : optIdx === q.correct_index ? 'right' : optIdx === selectedIdx ? 'wrong' : 'left';
                        return (
                          <button
                            type="button"
                            key={optIdx}
                            className={styles.option}
                            data-state={state}
                            onClick={() => handleSelectQuizAnswer(idx, optIdx)}
                            aria-pressed={assignmentId ? optIdx === selectedIdx : undefined}
                            disabled={locked || isAnswered}
                          >
                            <span className={styles.letter}>{String.fromCharCode(65 + optIdx)}</span>
                            <span>{opt}</span>
                            {state === 'right' && <Check size={24} aria-hidden="true" />}
                            {state === 'wrong' && <X size={24} aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                    {isAnswered && q.explanation && <p className={styles.explanation}><strong>{t.sheetExplanation}: </strong>{q.explanation}</p>}
                  </div>
                );
              })}
              {showResults && answeredQuestionsCount > 0 && (
                <p className={styles.total}>
                  {t.sheetScore}: {correctCount} / {totalQuestions} ({Math.round((correctCount / totalQuestions) * 100)}%)
                </p>
              )}
              {!assignmentId && answeredQuestionsCount === totalQuestions && correctCount < totalQuestions && (
                <MistakePractice key={lesson.id} questions={content.comprehension_questions} answers={userAnswers} />
              )}
            </Part>
          )}

          {shows('grammar') && grammar.length > 0 && (
            <Part title={t.grammar_focus} hint={complete ? t.readOnlyHomework : t.grammarTask}>
              {grammar.map(({item,index}, position) => <GrammarGap key={lesson.id+':'+index}
                item={item} index={position} locked={locked} answer={grammarInputs[index] || ''} checked={!!complete || !!grammarChecked[index]}
                change={value=>{
                  edit({grammar:{...grammarInputs,[index]:value}});
                  setGrammarChecked(prev=>({...prev,[index]:false}));
                }}
                check={assignmentId ? undefined : ()=>handleCheckGrammar(index)} />)}
            </Part>
          )}

          {shows('speaking') && content.speaking_prompts?.length > 0 && (
            <Part title={t.sheetTalkTitle} hint={complete ? t.readOnlyHomework : assignmentId ? t.sheetTalkPrivate : t.sheetTalkHint}>
              {content.speaking_prompts.map((prompt, idx) => (
                <div key={idx} className={styles.question}>
                  <h3>{idx + 1}. {prompt}</h3>
                  {complete ? <p>{speakingNotes[idx]}</p> : <div className={base.field}><textarea
                    rows={3}
                    aria-label={prompt}
                    placeholder={t.sheetTalkDraft}
                    value={speakingNotes[idx] || ''}
                    onChange={(e) => edit({notes:{...speakingNotes,[idx]:e.target.value}})}
                  /></div>}
                </div>
              ))}
            </Part>
          )}

          {content.homework_idea && <Part title={t.sheetMission}><p className={styles.mission}>{content.homework_idea}</p></Part>}
        </div>
      </div>

      {assignmentId && isLoggedIn && (
        <section className={styles.hand}>
          <div>
            <h2>{complete ? t.turnedIn : t.turnIn}</h2>
            <p>{complete ? t.readOnlyHomework : t.oneAttempt}</p>
            {!complete && progress}
            {!complete && draftStatus && <p role="status">{t[draftStatus]}</p>}
            {submissionError && <p role="alert" className={base.alert}>{submissionError}</p>}
          </div>
          <div className={styles.handActions}>
            {!complete && <button type="button" className={base.boxButton} onClick={()=>setConfirming(true)} disabled={locked || (total > 0 && !answered)}>
              {submittingAssignment ? t.turningIn : t.submitHomework}
            </button>}
            {!complete && <ConfirmModal isOpen={confirming} onClose={()=>setConfirming(false)}
              title={t.turnIn} message={<>{progress}{t.oneAttempt}</>}
              confirmText={t.confirmSubmission} cancelText={t.keepEditing} onConfirm={handleSubmitAssignment}/>}
            <Link to="/groups" className={base.textButton}>{t.sheetToGroups}<ArrowRight size={18} aria-hidden="true" /></Link>
          </div>
        </section>
      )}
    </main>
  );
};

export default function StudentLessonPage() {
  usePixzenTheme();
  const { shareToken } = useParams();
  const [params] = useSearchParams();
  const {isLoggedIn} = useContext(AuthContext);
  return <StudentLessonView key={JSON.stringify([shareToken,params.get('assignmentId'),isLoggedIn])} />;
}
