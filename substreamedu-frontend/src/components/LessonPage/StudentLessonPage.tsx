import React, { useEffect, useState, useRef, useContext, useMemo } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  GraduationCap,
  Volume2,
  BookmarkPlus,
  BookmarkCheck,
  CheckCircle2,
  XCircle,
  Printer,
  Clock,
  BookOpen,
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
} from '../../services/LessonService';
import { GroupService, SubmitAssignmentResult } from '../../services/GroupService';
import { SubtitleService } from '../../services/SubtitleService';
import { AuthContext } from '../../store/AuthContext';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  SegmentedControl,
  Textarea,
} from '../ui';
import styles from './StudentLessonPage.module.css';

type SectionTab = 'all' | 'vocab' | 'quiz' | 'grammar' | 'speaking';

const StudentLessonPage: React.FC = () => {
  usePixzenTheme();

  const { shareToken } = useParams<{ shareToken: string }>();
  const [searchParams] = useSearchParams();
  const assignmentId = searchParams.get('assignmentId');
  const { isLoggedIn } = useContext(AuthContext);

  const [lesson, setLesson] = useState<LessonResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SectionTab>('all');

  const [userAnswers, setUserAnswers] = useState<Record<number, number>>({});
  const [grammarInputs, setGrammarInputs] = useState<Record<number, string>>({});
  const [grammarChecked, setGrammarChecked] = useState<Record<number, boolean>>({});
  const [savedWords, setSavedWords] = useState<Record<string, boolean>>({});
  const [speakingNotes, setSpeakingNotes] = useState<Record<number, string>>({});
  const [submittingAssignment, setSubmittingAssignment] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<SubmitAssignmentResult | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  useEffect(() => {
    if (!assignmentId || !isLoggedIn) return;
    GroupService.openAssignment(assignmentId).catch(() => {
      // Ignore transient open-tracking errors.
    });
  }, [assignmentId, isLoggedIn]);

  const handleSubmitAssignment = async () => {
    if (!assignmentId) return;
    setSubmittingAssignment(true);
    setSubmissionError(null);
    try {
      const compMap: Record<string, number> = {};
      Object.entries(userAnswers).forEach(([k, v]) => {
        compMap[String(k)] = v;
      });
      const gramMap: Record<string, string> = {};
      Object.entries(grammarInputs).forEach(([k, v]) => {
        gramMap[String(k)] = v;
      });
      const result = await GroupService.submitAssignment(assignmentId, compMap, gramMap);
      setSubmissionResult(result);
    } catch {
      setSubmissionError('Could not submit homework. Please try again.');
    } finally {
      setSubmittingAssignment(false);
    }
  };

  const videoIframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!shareToken) return;

    let isMounted = true;
    setIsLoading(true);
    LessonService.getSharedLesson(shareToken)
      .then((data) => {
        if (isMounted) {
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
  }, [shareToken]);

  const tabOptions = useMemo(() => {
    const content = lesson?.content;
    return [
      { value: 'all' as const, label: 'All Worksheet' },
      { value: 'vocab' as const, label: `Vocabulary (${content?.vocabulary?.length || 0})` },
      { value: 'quiz' as const, label: `Comprehension (${content?.comprehension_questions?.length || 0})` },
      { value: 'grammar' as const, label: `Grammar (${content?.grammar_focus?.length || 0})` },
      { value: 'speaking' as const, label: `Discussion (${content?.speaking_prompts?.length || 0})` },
    ];
  }, [lesson]);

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

  const handleSaveWord = async (word: string, context: string, definition: string) => {
    if (!isLoggedIn) {
      alert('Sign in to save this word directly to your Spaced Repetition (FSRS) flashcard deck!');
      return;
    }
    try {
      await SubtitleService.processHighlightedTextAfterTranslation({
        resourceName: lesson?.title || 'Lesson Worksheet',
        highlightedText: word,
        context: context,
        translation: definition,
        note: '',
        transcription: null,
        definition: definition,
        imageUrl: null,
      });
      setSavedWords((prev) => ({ ...prev, [word.toLowerCase()]: true }));
    } catch {
      alert('Failed to save word to dictionary. Please try again.');
    }
  };

  const handleSelectQuizAnswer = (questionIdx: number, optionIdx: number) => {
    if (userAnswers[questionIdx] !== undefined) return;
    setUserAnswers((prev) => ({ ...prev, [questionIdx]: optionIdx }));
  };

  const handleCheckGrammar = (idx: number) => {
    setGrammarChecked((prev) => ({ ...prev, [idx]: true }));
  };

  const totalQuestions = lesson?.content?.comprehension_questions?.length || 0;
  const answeredQuestionsCount = Object.keys(userAnswers).length;
  const correctCount = Object.entries(userAnswers).filter(([qIdx, answerIdx]) => {
    const question = lesson?.content?.comprehension_questions[parseInt(qIdx, 10)];
    return question && question.correct_index === answerIdx;
  }).length;

  if (isLoading) {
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

        {/* SECTION 1: VOCABULARY */}
        {(activeTab === 'all' || activeTab === 'vocab') && content.vocabulary?.length > 0 && (
          <section className={styles.sectionBlock}>
            <h2 className={styles.sectionTitle}>
              <BookOpen size={20} className={styles.sectionIcon} aria-hidden="true" />
              <span>1. Target Vocabulary & Expressions</span>
            </h2>
            <p className={styles.sectionSubtitle}>
              Pre-watch key phrases from the video. Listen to native pronunciation and observe real contextual usage.
            </p>

            <div className={styles.vocabGrid}>
              {content.vocabulary.map((item, idx) => {
                const isSaved = Boolean(savedWords[item.word.toLowerCase()]);
                return (
                  <article key={idx} className={styles.vocabCard}>
                    <div>
                      <div className={styles.vocabTopRow}>
                        <h3 className={styles.vocabWord}>{item.word}</h3>
                        <button
                          type="button"
                          className={styles.soundBtn}
                          onClick={() => playPronunciation(item.word)}
                          title="Listen to pronunciation"
                          aria-label={`Listen to ${item.word}`}
                        >
                          <Volume2 size={18} />
                        </button>
                      </div>
                      <p className={styles.vocabDefinition}>{item.definition}</p>
                      {item.context && (
                        <p className={styles.vocabContextQuote}>&ldquo;{item.context}&rdquo;</p>
                      )}
                    </div>

                    <div className={styles.vocabFooter}>
                      {item.timestamp_sec > 0 && lesson.youtube_id ? (
                        <button
                          type="button"
                          className={styles.timestampLink}
                          onClick={() => handleSeekVideo(item.timestamp_sec)}
                          title="Jump video to cue"
                        >
                          <Clock size={12} aria-hidden="true" />
                          <span>
                            {Math.floor(item.timestamp_sec / 60)}:
                            {Math.floor(item.timestamp_sec % 60)
                              .toString()
                              .padStart(2, '0')}
                          </span>
                        </button>
                      ) : (
                        <span className={styles.cefrMeta}>{item.cefr || 'B1'}</span>
                      )}

                      <button
                        type="button"
                        className={`${styles.saveWordBtn} ${isSaved ? styles.saveWordBtnSaved : ''}`}
                        onClick={() => handleSaveWord(item.word, item.context, item.definition)}
                        title={
                          isSaved
                            ? 'Word saved to your SRS cards'
                            : 'Save to personal flashcards'
                        }
                      >
                        {isSaved ? (
                          <>
                            <BookmarkCheck size={14} />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus size={14} />
                            <span>Save</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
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
                Test your understanding of the dialogue and details. Select an option to check your answer immediately.
              </p>

              {content.comprehension_questions.map((q, idx) => {
                const selectedIdx = userAnswers[idx];
                const isAnswered = selectedIdx !== undefined;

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
                            disabled={isAnswered}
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

              {answeredQuestionsCount > 0 && (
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
            </section>
          )}

        {/* SECTION 3: GRAMMAR FOCUS */}
        {(activeTab === 'all' || activeTab === 'grammar') &&
          content.grammar_focus?.length > 0 && (
            <section className={styles.sectionBlock}>
              <h2 className={styles.sectionTitle}>
                <Lightbulb size={20} className={styles.sectionIcon} aria-hidden="true" />
                <span>3. Grammar in Action</span>
              </h2>
              <p className={styles.sectionSubtitle}>
                Targeted linguistic structures captured from authentic native dialogue.
              </p>

              {content.grammar_focus.map((g, idx) => {
                const isChecked = grammarChecked[idx];
                const userInput = (grammarInputs[idx] || '').trim().toLowerCase();
                const expected = g.exercise_answer.trim().toLowerCase();
                const isMatch = userInput === expected;

                return (
                  <div key={idx} className={styles.grammarBox}>
                    <h3 className={styles.grammarTitle}>{g.pattern}</h3>
                    <p className={styles.grammarRule}>{g.rule}</p>
                    {g.example_from_video && (
                      <p className={styles.grammarExample}>
                        Example from video: &ldquo;{g.example_from_video}&rdquo;
                      </p>
                    )}

                    <div className={styles.exercisePanel}>
                      <div className={styles.exerciseHeading}>Practice Exercise</div>
                      <div className={styles.exercisePrompt}>{g.exercise_gap_fill}</div>

                      <div className={styles.grammarInputGroup}>
                        <Input
                          type="text"
                          className={styles.grammarInput}
                          placeholder="Type missing word(s)..."
                          value={grammarInputs[idx] || ''}
                          onChange={(e) =>
                            setGrammarInputs({ ...grammarInputs, [idx]: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCheckGrammar(idx);
                          }}
                        />
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => handleCheckGrammar(idx)}
                        >
                          Check
                        </Button>

                        {isChecked && (
                          <div className={styles.grammarFeedback}>
                            {isMatch ? (
                              <span className={styles.statusSuccess}>
                                <CheckCircle2 size={16} /> Correct!
                              </span>
                            ) : (
                              <span className={styles.statusDanger}>
                                <XCircle size={16} /> Expected:{' '}
                                <strong>{g.exercise_answer}</strong>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

        {/* SECTION 4: SPEAKING & DISCUSSION */}
        {(activeTab === 'all' || activeTab === 'speaking') &&
          content.speaking_prompts?.length > 0 && (
            <section className={styles.sectionBlock}>
              <h2 className={styles.sectionTitle}>
                <MessageSquare size={20} className={styles.sectionIcon} aria-hidden="true" />
                <span>4. Speaking & Reflection Prompts</span>
              </h2>
              <p className={styles.sectionSubtitle}>
                Practice speaking out loud or write down your thoughts for your next lesson.
              </p>

              {content.speaking_prompts.map((prompt, idx) => (
                <div key={idx} className={styles.speakingCard}>
                  <h3 className={styles.speakingQuestion}>
                    {idx + 1}. {prompt}
                  </h3>
                  <Textarea
                    placeholder="Draft your thoughts or notes here for classroom conversation..."
                    value={speakingNotes[idx] || ''}
                    onChange={(e) =>
                      setSpeakingNotes({ ...speakingNotes, [idx]: e.target.value })
                    }
                  />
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
              {submissionResult ? (
                <>
                  <Badge variant="success">
                    {submissionResult.maxScore > 0
                      ? `Completed · ${submissionResult.score} / ${submissionResult.maxScore}`
                      : 'Completed'}
                  </Badge>
                  <p className={styles.assignmentSubmitText}>
                    Your answers have been recorded for your teacher.
                  </p>
                </>
              ) : (
                <>
                  <h2 className={styles.assignmentSubmitTitle}>Ready to turn in your homework?</h2>
                  <p className={styles.assignmentSubmitText}>
                    Submit your comprehension and grammar answers so your teacher sees your score.
                  </p>
                </>
              )}
              {submissionError && (
                <p role="alert" className={styles.assignmentSubmitError}>
                  {submissionError}
                </p>
              )}
            </div>

            <div className={styles.assignmentSubmitActions}>
              <Button
                variant={submissionResult ? 'secondary' : 'accent'}
                onClick={handleSubmitAssignment}
                disabled={submittingAssignment}
              >
                {submittingAssignment
                  ? 'Submitting...'
                  : submissionResult
                    ? 'Resubmit answers'
                    : 'Submit homework'}
              </Button>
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

export default StudentLessonPage;
