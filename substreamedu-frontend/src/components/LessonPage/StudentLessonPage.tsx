import { formatTimestampSec } from '../../utils/videoTimestampUtils';
import { useStudioCopy, useGapHint } from '../../locales/lessonStudio';
import { grammarClue, grammarHint, usableGrammar } from './grammar.logic';
import { constants } from '../../constants/constants';
import { useTeacherCopy } from '../../locales/teacher';
import reviewStyles from './SubmissionReview.module.css';
import { draftKey, readDraft, emptyDraft, HomeworkDraft } from './homeworkDraft.logic';
import { listeningTasks } from './listening.logic';
import { HomeworkPractice, practiceItems } from './HomeworkPractice';
import { MistakePractice } from './MistakePractice';
import React, { useEffect, useState, useRef, useContext, useMemo } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  GraduationCap,
  Volume2,
  CheckCircle2,
  XCircle,
  Printer,
  Clock,
  HelpCircle,
  Lightbulb,
  MessageSquare,
  Loader2,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';
import {
  LessonService,
  LessonResponse,
  LessonGrammarPoint,
} from '../../services/LessonService';
import { GroupService, StudentAttempt, SubmitAssignmentResult } from '../../services/GroupService';
import { LessonVocabulary } from './LessonVocabulary';
import { AuthContext } from '../../store/AuthContext';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import {
  Badge,
  Button,
  ConfirmModal,
  EmptyState,
  Input,
  SegmentedControl,
  Textarea,
} from '../ui';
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
  return <div className={styles.grammarBox}>
    <div className={styles.clipRow}>
      <strong>{t.clipNumber} {index + 1}</strong>
      {play ? <Button variant="secondary" onClick={play}>
        <Volume2 size={16} aria-hidden /> {playing ? t.stop : t.playClip} · {time}
      </Button> : <span>{t.atTime} <strong>{time}</strong></span>}
    </div>
    <p className={styles.clipPrompt} id={id}>{before}<strong className={styles.blank}>
      {correct || shown ? task.answer : '___'}</strong>{after}</p>
    <div className={styles.clipActions}>
      <Input aria-label={t.gapLabel+' '+(index+1)} aria-describedby={id} placeholder={hint}
        value={answer} autoComplete="off" spellCheck={false} autoCapitalize="none"
        onChange={e=>{ change(e.target.value); setChecked(false); setShown(false); }}
        onKeyDown={e=>{ if(e.key==='Enter' && answer.trim()) setChecked(true); }} />
      <Button disabled={!answer.trim() || correct} onClick={()=>setChecked(true)}>{t.gapCheck}</Button>
    </div>
    {checked && <div className={styles.clipRow}>
      <span role="status">{correct ? t.gapCorrect : shown ? t.gapRevealed : t.again}</span>
      {!correct && !shown && <Button variant="link" onClick={()=>setShown(true)}>{t.revealGap}</Button>}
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

  return <section className={styles.sectionBlock} hidden={!visible}>
    <h2 className={styles.sectionTitle}><Volume2 size={20} aria-hidden/> {t.listening}</h2>
    <p className={styles.sectionSubtitle}>{t.listenTask}</p>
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
        <Button variant="secondary" onClick={()=>picker.current?.click()}>{file ? t.changeFilm : t.chooseFilm}</Button>
        <span>{file ? file.name : t.listenLocal}</span>
      </div>
      {failed && <p role="alert">{t.clipError}</p>}
    </>}
    {tasks.map((task,i) => <ListeningGap key={task.time+task.prompt} task={task} index={i}
      answer={answers[i] || ''} change={value=>change(i,value)}
      playing={playing === task} play={seek || file ? ()=>listen(task) : undefined}/>)}
  </section>;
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
  return <div className={styles.grammarBox}>
    <div className={styles.clipRow}>
      <strong>{t.grammarExercise} {index + 1}</strong>
      {!checked && !locked && <Button variant="secondary" size="sm" aria-expanded={hint} onClick={()=>setHint(!hint)}>
        <Lightbulb size={16} aria-hidden /> {t.grammarHint}
      </Button>}
    </div>
    <div id={id}>
      <p className={styles.grammarClue}>{t[grammarClue(item)]}</p>
      <p className={styles.clipPrompt}>{before}<strong className={styles.blank}>
        {checked ? expected : hint ? grammarHint(expected) : '___'}</strong>{after}</p>
    </div>
    <div className={styles.clipActions}>
      <Input disabled={locked} aria-label={t.grammarExercise+' '+(index+1)} placeholder={placeholder}
        aria-describedby={id} value={answer} autoComplete="off" spellCheck={false}
        onChange={e=>change(e.target.value)} onKeyDown={e=>{if(e.key==='Enter') check?.();}} />
      {check && <Button disabled={locked || !answer.trim() || correct} onClick={check}>{t.gapCheck}</Button>}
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

type SectionTab = 'listening' | 'all' | 'vocab' | 'quiz' | 'grammar' | 'speaking';

export const StudentLessonView: React.FC<{ preview?: LessonResponse }> = ({ preview }) => {

  const { shareToken } = useParams<{ shareToken: string }>();
  const [searchParams] = useSearchParams();
  const assignmentId = preview ? null : searchParams.get('assignmentId');
  const { isLoggedIn } = useContext(AuthContext);

  const [lesson, setLesson] = useState<LessonResponse | null>(preview || null);
  const [isLoading, setIsLoading] = useState(!preview);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SectionTab>('all');

  const {teacherFeedback} = useTeacherCopy();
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
      .catch((err) => {
        if (isMounted) {
          setErrorMessage(err.message || 'Unable to load lesson');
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
  const tabOptions = useMemo(() => {
    const content = lesson?.content;
    return [
      { value: 'all' as const, label: 'All Worksheet' },
      { value: 'vocab' as const, label: `${t.vocabulary} (${content?.vocabulary?.length || 0})` },
      ...(listening.length ? [{value:'listening' as const,label:`${t.listening} (${listening.length})`}] : []),
      { value: 'quiz' as const, label: `Comprehension (${content?.comprehension_questions?.length || 0})` },
      ...(grammar.length ? [{ value: 'grammar' as const, label: `${t.grammar_focus} (${grammar.length})` }] : []),
      { value: 'speaking' as const, label: `Discussion (${content?.speaking_prompts?.length || 0})` },
    ];
  }, [lesson, listening, grammar, t.listening, t.grammar_focus, t.vocabulary]);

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
    return <main className={styles.pageContainer}><p role="alert">{isLoggedIn ? t.attemptError : t.loginHomework}</p>
      {isLoggedIn && <Button onClick={()=>{setLoadFailed(false); setRefresh(n=>n+1);}}>{t.retryAttempt}</Button>}
    </main>;
  }

  if (isLoading || (assignmentId && lesson && !attempt)) {
    return (
      <main className={styles.pageContainer}>
        <div className={styles.centerBox}>
          <EmptyState
            icon={<Loader2 size={24} className={styles.spinner} />}
            eyebrow="LESSON STUDIO"
            title="Loading Lesson Worksheet..."
            description="Preparing interactive vocabulary, comprehension questions, and grammar exercises."
          />
        </div>
      </main>
    );
  }

  if (errorMessage || !lesson) {
    return (
      <main className={styles.pageContainer}>
        <div className={styles.centerBox}>
          <EmptyState
            icon={<AlertCircle size={24} />}
            eyebrow="SHARED LESSON"
            title="Lesson Not Found"
            description={
              errorMessage || 'This lesson link may have expired or the lesson was deleted.'
            }
            action={
              <Button asChild variant="primary">
                <Link to="/videos">
                  <ArrowLeft size={16} />
                  <span>Explore Video Lessons</span>
                </Link>
              </Button>
            }
          />
        </div>
      </main>
    );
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

  return (
    <main className={styles.pageContainer}>
      <div className={styles.contentWrapper}>
        {/* Top Editorial Header Banner */}
        <header className={styles.headerBanner}>
          <div className={styles.headerTop}>
            <div className={styles.badgesRow}>
              <Badge variant="cefr">{lesson.target_level || content.level || 'B1'}</Badge>
              <span className={styles.timeBadge}>
                <Clock size={14} aria-hidden="true" />
                <span>{content.estimated_time_min || 45} mins</span>
              </span>
            </div>
            <div className={styles.actionButtons}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
                title="Print or export as PDF worksheet"
              >
                <Printer size={15} />
                <span>Print Worksheet</span>
              </Button>
            </div>
          </div>

          <h1 className={styles.title}>{content.title || lesson.title}</h1>
          {assignmentId && <div role="status">{complete
            ? <><Badge variant="success">{t.turnedIn}{complete.maxScore > 0 ? ' · '+complete.score+' / '+complete.maxScore : ''}</Badge> {t.readOnlyHomework}</>
            : t.oneAttempt}</div>}
          {!!exercises.length && <div className={styles.practiceLink}>
            <Button asChild variant="secondary">
              <Link to={'?' + practiceParams}>{t.practice} · {exercises.length}</Link>
            </Button>
          </div>}
          {attempt?.status === 'completed' && attempt.feedback && (
            <section className={reviewStyles.feedback}>
              <strong>{teacherFeedback}</strong>
              <p>{attempt.feedback}</p>
            </section>
          )}
          {content.summary && <p className={styles.summary}>{content.summary}</p>}
        </header>

        {/* Video Player Embed */}
        {lesson.youtube_id && (
          <div className={styles.videoWrapper}>
            <iframe
              ref={videoIframeRef}
              className={styles.iframeVideo}
              src={`https://www.youtube-nocookie.com/embed/${lesson.youtube_id}?enablejsapi=1&rel=0`}
              title={content.title || lesson.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}

        {/* Section Filter Segmented Control */}
        <div className={styles.navWrap}>
          <SegmentedControl
            ariaLabel="Lesson worksheet sections"
            variant="light"
            size="sm"
            value={activeTab}
            onChange={setActiveTab}
            options={tabOptions}
          />
        </div>

        {listening.length > 0 && (complete ? (
          <section className={styles.sectionBlock} hidden={activeTab !== 'all' && activeTab !== 'listening'}>
            <h2 className={styles.sectionTitle}>{t.listening}</h2>
            {listening.map(task => <p key={task.time+task.prompt} className={styles.clipPrompt}>
              <strong>{formatTimestampSec(task.time)}</strong> {task.prompt.replace('___', () => task.answer)}
            </p>)}
          </section>
        ) : <ListeningPractice key={lesson.id} tasks={listening}
          answers={draft.listening} change={(index,value)=>edit({listening:{...draft.listening,[index]:value}})}
          visible={activeTab === 'all' || activeTab === 'listening'} seek={lesson.youtube_id ? handleSeekVideo : undefined}/>)}

        {/* SECTION 1: VOCABULARY */}
        {(activeTab === 'all' || activeTab === 'vocab') && content.vocabulary?.length > 0 && (
          <LessonVocabulary key={'words:'+lesson.id} lesson={lesson} groupName={attempt?.groupName} preview={!!preview} seek={handleSeekVideo} speak={playPronunciation}/>
        )}

        {/* SECTION 2: COMPREHENSION QUIZ */}
        {(activeTab === 'all' || activeTab === 'quiz') &&
          content.comprehension_questions?.length > 0 && (
            <section className={styles.sectionBlock}>
              <h2 className={styles.sectionTitle}>
                <HelpCircle size={20} className={styles.sectionIcon} aria-hidden="true" />
                <span>2. Comprehension Check</span>
              </h2>
              <p className={styles.sectionSubtitle}>
                {complete ? t.readOnlyHomework : assignmentId ? t.editAnswers : 'Test your understanding of the dialogue and details. Select an option to check your answer immediately.'}
              </p>

              {content.comprehension_questions.map((q, idx) => {
                const selectedIdx = userAnswers[idx];
                const isAnswered = showResults && selectedIdx !== undefined;

                return (
                  <div key={idx} className={styles.quizCard}>
                    <h3 className={styles.quizQuestionTitle}>
                      {idx + 1}. {q.question}
                    </h3>

                    <div className={styles.optionsContainer}>
                      {q.options.map((opt, optIdx) => {
                        let optionClass = styles.quizOptionItem;
                        if (isAnswered) {
                          optionClass += ` ${styles.optionDisabled}`;
                          if (optIdx === q.correct_index) {
                            optionClass += ` ${styles.quizOptionCorrect}`;
                          } else if (optIdx === selectedIdx) {
                            optionClass += ` ${styles.quizOptionIncorrect}`;
                          }
                        }

                        return (
                          <button
                            type="button"
                            key={optIdx}
                            className={optionClass}
                            onClick={() => handleSelectQuizAnswer(idx, optIdx)}
                            aria-pressed={assignmentId ? optIdx === selectedIdx : undefined}
                            disabled={locked || isAnswered}
                          >
                            <div className={styles.quizOptionRow}>
                              <span className={styles.quizOptionLetter}>
                                {String.fromCharCode(65 + optIdx)}.
                              </span>
                              <span>{opt}</span>
                            </div>

                            {isAnswered && optIdx === q.correct_index && (
                              <CheckCircle2 size={18} className={styles.statusSuccess} />
                            )}
                            {isAnswered &&
                              optIdx === selectedIdx &&
                              optIdx !== q.correct_index && (
                                <XCircle size={18} className={styles.statusDanger} />
                              )}
                          </button>
                        );
                      })}
                    </div>

                    {isAnswered && q.explanation && (
                      <div className={styles.explanationBox}>
                        <strong>Explanation: </strong>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}

              {showResults && answeredQuestionsCount > 0 && (
                <div className={styles.scoreBanner}>
                  <span className={styles.scoreText}>
                    Your Score: {correctCount} / {totalQuestions} (
                    {Math.round((correctCount / totalQuestions) * 100)}%)
                  </span>
                  {answeredQuestionsCount === totalQuestions && (
                    <Badge variant="success">Quiz Completed</Badge>
                  )}
                </div>
              )}
              {!assignmentId && answeredQuestionsCount === totalQuestions && correctCount < totalQuestions && (
                <MistakePractice key={lesson.id} questions={content.comprehension_questions} answers={userAnswers} />
              )}
            </section>
          )}

        {/* SECTION 3: GRAMMAR FOCUS */}
        {(activeTab === 'all' || activeTab === 'grammar') &&
          grammar.length > 0 && (
            <section className={styles.sectionBlock}>
              <h2 className={styles.sectionTitle}>
                <Lightbulb size={20} className={styles.sectionIcon} aria-hidden="true" />
                {t.grammar_focus}
              </h2>
              <p className={styles.sectionSubtitle}>{complete ? t.readOnlyHomework : t.grammarTask}</p>
              {grammar.map(({item,index}, position) => <GrammarGap key={lesson.id+':'+index}
                item={item} index={position} locked={locked} answer={grammarInputs[index] || ''} checked={!!complete || !!grammarChecked[index]}
                change={value=>{
                  edit({grammar:{...grammarInputs,[index]:value}});
                  setGrammarChecked(prev=>({...prev,[index]:false}));
                }}
                check={assignmentId ? undefined : ()=>handleCheckGrammar(index)} />)}
            </section>
          )}

        {/* SECTION 4: SPEAKING & DISCUSSION */}
        {(activeTab === 'all' || activeTab === 'speaking') &&
          content.speaking_prompts?.length > 0 && (
            <section className={styles.sectionBlock}>
              <h2 className={styles.sectionTitle}>
                <MessageSquare size={20} className={styles.sectionIcon} aria-hidden="true" />
                <span>4. After watching · Speaking & Reflection</span>
              </h2>
              <p className={styles.sectionSubtitle}>
                {complete ? t.readOnlyHomework : !assignmentId
                  ? 'Practice speaking out loud or write down your thoughts for your next lesson.'
                  : 'These notes are private. Your teacher won’t receive them. Submitting clears the draft on this device. Copy any notes you want to keep before you submit.'}
              </p>

              {content.speaking_prompts.map((prompt, idx) => (
                <div key={idx} className={styles.speakingCard}>
                  <h3 className={styles.speakingQuestion}>
                    {idx + 1}. {prompt}
                  </h3>
                  {complete ? <p>{speakingNotes[idx]}</p> : <Textarea
                    placeholder="Draft your thoughts or notes here for classroom conversation..."
                    value={speakingNotes[idx] || ''}
                    onChange={(e) =>
                      edit({notes:{...speakingNotes,[idx]:e.target.value}})
                    }
                  />}
                </div>
              ))}
            </section>
          )}

        {/* SECTION 5: HOMEWORK / SELF-STUDY IDEA */}
        {content.homework_idea && (
          <section className={`${styles.sectionBlock} ${styles.sectionBlockDashed}`}>
            <h2 className={`${styles.sectionTitle} ${styles.sectionTitleCompact}`}>
              <GraduationCap size={18} className={styles.sectionIconMuted} aria-hidden="true" />
              <span>Self-Study & Practice Mission</span>
            </h2>
            <p className={styles.homeworkCopy}>{content.homework_idea}</p>
          </section>
        )}

        {/* ASSIGNMENT SUBMISSION BAR (when opened from a class assignment) */}
        {assignmentId && isLoggedIn && (
          <section className={styles.assignmentSubmitBar}>
            <div className={styles.assignmentSubmitInfo}>
              <h2 className={styles.assignmentSubmitTitle}>{complete ? t.turnedIn : t.turnIn}</h2>
              <p className={styles.assignmentSubmitText}>{complete ? t.readOnlyHomework : t.oneAttempt}</p>
              {!complete && progress}
              {!complete && draftStatus && <p role="status" className={styles.assignmentSubmitText}>{t[draftStatus]}</p>}
              {submissionError && (
                <p role="alert" className={styles.assignmentSubmitError}>
                  {submissionError}
                </p>
              )}
            </div>

            <div className={styles.assignmentSubmitActions}>
              {!complete && <Button variant="accent" onClick={()=>setConfirming(true)} disabled={locked || (total > 0 && !answered)}>
                {submittingAssignment ? t.turningIn : t.submitHomework}
              </Button>}
              {confirming && <ConfirmModal isOpen onClose={()=>setConfirming(false)}
                title={t.turnIn} message={<>{progress}{t.oneAttempt}</>}
                confirmText={t.confirmSubmission} cancelText={t.keepEditing} onConfirm={handleSubmitAssignment}/>}
              <Button variant="ghost" asChild>
                <Link to="/groups">Back to groups</Link>
              </Button>
            </div>
          </section>
        )}
      </div>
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
