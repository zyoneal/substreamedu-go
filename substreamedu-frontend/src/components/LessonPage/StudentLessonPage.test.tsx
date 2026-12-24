jest.mock('axios', () => {
  const mAxios: any = {
    create: jest.fn(() => mAxios),
    get: jest.fn(),
    post: jest.fn(),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  };
  return mAxios;
});

import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LanguageContext } from '../LanguageContext';
import { getSourceType } from '../DictionaryPage/utils/dictionaryUtils';
import { GroupService, StudentAttempt } from '../../services/GroupService';
import { DictionaryService } from '../../services/DictionaryService';
import { IntlProvider } from 'react-intl';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import StudentLessonPage from './StudentLessonPage';
import { LessonService, LessonResponse } from '../../services/LessonService';

import { SubtitleService } from '../../services/SubtitleService';
import { AnalyticsService } from '../../services/AnalyticsService';

jest.mock('../../store/AuthContext', () => ({
  AuthContext: jest.requireActual('react').createContext({ isLoggedIn: true }),
}));
jest.mock('../../services/AnalyticsService', () => ({ AnalyticsService: { trackSaveWord: jest.fn() } }));
jest.mock('../../services/LessonService');
jest.mock('../../services/DictionaryService');
jest.mock('../../services/GroupService', () => ({GroupService:{openAssignment:jest.fn(),submitAssignment:jest.fn()}}));
jest.mock('../../services/SubtitleService', () => ({
  SubtitleService: {
    processHighlightedTextAfterTranslation: jest.fn(), getTranslationProd: jest.fn(),
  },
}));

const mockLessonData: LessonResponse = {
  id: 'lesson-1',
  share_token: 'valid-token',
  title: 'Mastering Context Clues',
  target_level: 'B1',
  media_source: 'youtube',
  youtube_id: 'test_yt_id',
  content: {
    title: 'Mastering Context Clues',
    level: 'B1',
    estimated_time_min: 45,
    summary: 'Learn how to deduce unfamiliar words through contextual cues.',
    vocabulary: [
      {
        word: 'unravel',
        definition: 'investigate and solve or explain',
        context: 'We will unravel the mystery together.',
        timestamp_sec: 14.5,
        cefr: 'B1',
      },
    ],
    comprehension_questions: [
      {
        question: 'What is the speaker trying to unravel?',
        type: 'multiple-choice',
        options: ['The mystery', 'A knot', 'A sweater', 'A recipe'],
        correct_index: 0,
        explanation: 'The speaker explicitly states we will unravel the mystery.',
      },
    ],
    grammar_focus: [
      {
        pattern: 'Future Intent with Will',
        rule: 'Used for spontaneous decisions or promises.',
        example_from_video: 'We will unravel...',
        exercise_gap_fill: 'We ___ unravel the mystery together.',
        exercise_answer: 'will',
      },
    ],
    speaking_prompts: ['Have you ever solved a mystery?'],
    homework_idea: 'Write 3 sentences using unravel.',
  },
  created_at: '2026-09-20T00:00:00Z',
  updated_at: '2026-09-20T00:00:00Z',
};

const opened = {assignmentId:'assigned',lessonId:'lesson-1',groupName:'Cinema club',status:'opened',answers:{}};
const submitted = {...opened,status:'completed',score:1,maxScore:2,completedAt:'2026-12-01T00:00:00Z',
  answers:{comprehension:{0:1}, grammar:{0:'will'}}};

describe('StudentLessonPage', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('userId','alice');
    jest.clearAllMocks();
    (GroupService.openAssignment as jest.Mock).mockResolvedValue(opened);
    jest.mocked(DictionaryService.fetchDictionaryItemsLight).mockResolvedValue([]);
    (SubtitleService.getTranslationProd as jest.Mock).mockResolvedValue({translation:'розгадати'});
  });

  const Providers = ({children}: React.PropsWithChildren) => (
    <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
      <LanguageContext.Provider value={{learningLanguage:'en',fluentLanguage:'uk',setLearningLanguage:jest.fn(),setFluentLanguage:jest.fn()}}>
        <IntlProvider locale="en" onError={()=>{}}>{children}</IntlProvider>
      </LanguageContext.Provider>
    </QueryClientProvider>
  );
  const renderPage = (token = 'valid-token') => {
    return render(
      <MemoryRouter initialEntries={[`/lesson/${token}`]}>
        <Routes>
          <Route path="/lesson/:shareToken" element={<StudentLessonPage />} />
        </Routes>
      </MemoryRouter>, {wrapper:Providers}
    );
  };

  it('restores a private draft only for the same learner and assignment', async()=>{
    const word=mockLessonData.content.vocabulary[0];
    const lesson={...mockLessonData,content:{...mockLessonData.content,vocabulary:[
      {...word,cue_ref:{quote:word.context,start_sec:14.5,end_sec:17,cue_index:3}},
    ]}};
    async function open(id='assigned'){
      jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(lesson);
      (GroupService.openAssignment as jest.Mock).mockResolvedValueOnce({...opened,assignmentId:id});
      const page=renderPage('valid-token?assignmentId='+id);
      await screen.findByText('Submit homework');
      return page;
    }
    const first=await open();
    fireEvent.click(screen.getByText('The mystery'));
    fireEvent.change(screen.getByLabelText('Exercise 1'),{target:{value:'might'}});
    fireEvent.change(screen.getByLabelText('Listening answer 1'),{target:{value:'unravel'}});
    fireEvent.change(screen.getByPlaceholderText(/Draft your thoughts/),{target:{value:'private note'}});
    first.unmount();
    const other=await open('second');
    expect(screen.getByText('Submit homework')).toBeDisabled();
    other.unmount();
    localStorage.setItem('userId','bob');
    const bob=await open();
    expect(screen.queryByDisplayValue('private note')).toBeNull();
    expect(screen.getByText('Submit homework')).toBeDisabled();
    bob.unmount();
    localStorage.setItem('userId','alice');
    await open();
    expect(screen.getByText('The mystery').closest('button')).toHaveAttribute('aria-pressed','true');
    expect(screen.getByLabelText('Exercise 1')).toHaveValue('might');
    expect(screen.getByLabelText('Listening answer 1')).toHaveValue('unravel');
    expect(screen.getByDisplayValue('private note')).toBeVisible();
    expect(GroupService.submitAssignment).not.toHaveBeenCalled();
  });

  it('switches to the server result when another tab submits and removes the draft',async()=>{
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    (GroupService.openAssignment as jest.Mock).mockResolvedValueOnce(opened).mockResolvedValueOnce(submitted);
    renderPage('valid-token?assignmentId=assigned');
    fireEvent.change(await screen.findByLabelText('Exercise 1'),{target:{value:'could'}});
    const key=Object.keys(localStorage).find(k=>k.startsWith('homework:'))!;
    expect(key).toBeDefined();
    localStorage.removeItem(key);
    fireEvent(window,new StorageEvent('storage',{key,newValue:null}));
    expect(await screen.findByText('Completed · 1 / 2')).toBeVisible();
    expect(screen.getByDisplayValue('will')).toBeDisabled();
    expect(GroupService.submitAssignment).not.toHaveBeenCalled();
  });

  it('keeps editing available when browser storage is full',async()=>{
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    renderPage('valid-token?assignmentId=assigned');
    const input=await screen.findByLabelText('Exercise 1');
    const write=jest.spyOn(Storage.prototype,'setItem').mockImplementationOnce(()=>{throw Error('quota');});
    try {
      fireEvent.change(input,{target:{value:'can'}});
      expect(screen.getByText(/Cannot save locally/)).toBeVisible();
      expect(input).toHaveValue('can');
      expect(screen.getByText('Submit homework')).toBeEnabled();
    } finally { write.mockRestore(); }
  });

  it('fails closed if the attempt is unavailable or belongs to a different lesson',async()=>{
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    (GroupService.openAssignment as jest.Mock).mockRejectedValueOnce(Error('offline'))
      .mockResolvedValueOnce({...submitted, lessonId:'unrelated'});
    renderPage('valid-token?assignmentId=assigned');
    fireEvent.click(await screen.findByText('Try again'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your assignment');
    expect(screen.queryByText('Submit homework')).toBeNull();
    expect(screen.queryByDisplayValue('will')).toBeNull();
  });

  it('restores the graded attempt without offering another submission',async()=>{
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    (GroupService.openAssignment as jest.Mock).mockResolvedValueOnce({...submitted,feedback:'Review the first scene.'});
    renderPage('valid-token?assignmentId=assigned');
    expect(await screen.findByText('Review the first scene.')).toBeVisible();
    expect(await screen.findByText('Completed · 1 / 2')).toBeVisible();
    expect(screen.getByDisplayValue('will')).toBeDisabled();
    expect(screen.getByText('A knot').closest('button')).toBeDisabled();
    expect(screen.queryByText(/Submit homework|Resubmit answers/)).toBeNull();
    expect(screen.getByRole('link',{name:/Practice mistakes.*1/})).toBeVisible();
    expect(screen.queryByPlaceholderText(/Draft your thoughts/)).toBeNull();
    expect(GroupService.submitAssignment).not.toHaveBeenCalled();
  });

  it('allows edits before confirmation without showing the key or losing answers on cancel', async()=>{
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    renderPage('valid-token?assignmentId=assigned');
    const submit=await screen.findByText('Submit homework');
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByText('A knot'));
    fireEvent.click(screen.getByText('The mystery'));
    const selected=screen.getByText('The mystery').closest('button');
    expect(selected).toHaveAttribute('aria-pressed','true');
    expect(screen.queryByText(/Explanation|Your Score|Practice mistakes|^Check$/)).toBeNull();
    fireEvent.click(submit);
    expect(await screen.findByRole('dialog')).toHaveTextContent('Unanswered: 1');
    fireEvent.click(screen.getByText('Keep editing'));
    expect(selected).toHaveAttribute('aria-pressed','true');
    expect(GroupService.submitAssignment).not.toHaveBeenCalled();
  });

  it('keeps the last choice and requires a fresh confirmation after a network error', async()=>{
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    const submit=GroupService.submitAssignment as jest.Mock;
    submit.mockRejectedValueOnce(Error('offline'));
    renderPage('valid-token?assignmentId=assigned');
    const button=await screen.findByText('Submit homework');
    fireEvent.click(screen.getByText('A knot'));
    fireEvent.click(screen.getByText('The mystery'));
    fireEvent.click(button);
    fireEvent.click(screen.getByText('Confirm submission'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not submit homework');
    expect(submit).toHaveBeenCalledWith('assigned',{0:0},{});
    expect(screen.getByText('The mystery').closest('button')).toHaveAttribute('aria-pressed','true');
    fireEvent.click(button);
    await waitFor(()=>expect(screen.getByRole('dialog')).toBeVisible());
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it.each([false,true])('locks a successful or concurrent submission (conflict %s)',async conflict=>{
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    const submit=GroupService.submitAssignment as jest.Mock;
    if(conflict){
      submit.mockRejectedValueOnce({response:{status:409}});
      (GroupService.openAssignment as jest.Mock).mockResolvedValueOnce(opened).mockResolvedValueOnce(submitted);
    } else submit.mockResolvedValueOnce(submitted);
    renderPage('valid-token?assignmentId=assigned');
    const button=await screen.findByText('Submit homework');
    fireEvent.click(screen.getByText('A knot'));
    fireEvent.change(screen.getByLabelText('Exercise 1'),{target:{value:conflict?'can':'will'}});
    fireEvent.click(button);
    expect(submit).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByText('Confirm submission'));
    expect(await screen.findByText('Completed · 1 / 2')).toBeVisible();
    expect(screen.getByDisplayValue('will')).toBeDisabled();
    expect(screen.queryByText(/Submit homework|Resubmit answers/)).toBeNull();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(Object.keys(localStorage).filter(k=>k.startsWith('homework:'))).toHaveLength(0);
  });

  it('uses a verified phrase for independent listening practice', async () => {
    const word = mockLessonData.content.vocabulary[0];
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce({
      ...mockLessonData, content: {...mockLessonData.content, vocabulary: [
        {...word, cue_ref: {quote:word.context, start_sec:14.5, end_sec:17, cue_index:3}},
      ]},
    });
    renderPage();
    fireEvent.click(await screen.findByRole('tab',{name:/Listening/}));
    expect(screen.getByText('___').parentElement).toHaveTextContent('We will ___ the mystery together.');
    expect(screen.queryByText('unravel')).toBeNull();
    const input = screen.getByLabelText('Listening answer 1');
    fireEvent.change(input,{target:{value:'Unravel'}});
    fireEvent.click(screen.getByRole('button',{name:'Check'}));
    expect(screen.getByText('Correct!')).toBeVisible();
  });

  it('explains local listening, skips contextless gaps and lets the learner retry', async () => {
    const word = mockLessonData.content.vocabulary[0];
    const source = [
      { word:'level with me', quote:'Level with me, man.' },
      { word:'stemmed from', quote:'This belief stemmed from early exposure to music.' },
    ];
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce({
      ...mockLessonData, youtube_id:'', content:{...mockLessonData.content,
        vocabulary:source.map(({word:term,quote},i)=>({...word, word:term,
          cue_ref:{quote,start_sec:81,end_sec:84,cue_index:i}}))},
    });
    render(<IntlProvider locale="ru"><MemoryRouter initialEntries={['/lesson/valid-token']}>
      <Routes><Route path="/lesson/:shareToken" element={<StudentLessonPage/>}/></Routes>
    </MemoryRouter></IntlProvider>, {wrapper:Providers});
    fireEvent.click(await screen.findByRole('tab',{name:'Аудирование (1)'}));
    expect(screen.getByRole('button',{name:'Выбрать видео'})).toBeVisible();
    expect(screen.getByText(/1:21/)).toBeVisible();
    const input = screen.getByPlaceholderText('Введите 2 слова');
    fireEvent.change(input,{target:{value:'came from'}});
    fireEvent.click(screen.getByRole('button',{name:'Проверить'}));
    expect(screen.queryByText(/stemmed from/i)).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Показать ответ'}));
    expect(screen.getByText(/stemmed from/i)).toBeVisible();
    fireEvent.change(input,{target:{value:'Stemmed  from.'}});
    fireEvent.keyDown(input,{key:'Enter'});
    expect(screen.getByText('Верно!')).toBeVisible();
  });

  it('gives a functional grammar clue and excludes broken lines from practice', async () => {
    const sentences = ["___ it's Summer.", "___ this, if, um, you-", "She wants to keep it casual, ___ she's in my bed right now."];
    const grammar_focus = sentences.map(exercise_gap_fill => ({ exercise_gap_fill, exercise_answer:'but',
      pattern:'Contrast with but', rule:'Use but for contrast.', example_from_video:exercise_gap_fill.replace('___','but') }));
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce({...mockLessonData,content:{...mockLessonData.content,grammar_focus}});
    renderPage();
    fireEvent.click(await screen.findByRole('tab',{name:'Grammar (1)'}));
    expect(screen.queryByText(/Summer|this, if/)).toBeNull();
    expect(screen.getByText(/connect the two ideas.*contrast/i)).toBeVisible();
    expect(screen.queryByText(/\bbut\b/i)).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Hint'}));
    expect(screen.getByText('b••')).toBeVisible();
    fireEvent.change(screen.getByPlaceholderText('Type 1 word'), {target:{value:'but'}});
    fireEvent.click(screen.getByRole('button',{name:'Check'}));
    expect(screen.getByText('Correct!')).toBeVisible();
  });

  it('keeps legacy graded gaps in their original positions', async () => {
    const item = mockLessonData.content.grammar_focus[0];
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce({...mockLessonData,content:{
      ...mockLessonData.content,grammar_focus:[{...item,exercise_gap_fill:"___ it's Summer."},item]}});
    renderPage('valid-token?assignmentId=assigned');
    fireEvent.click(await screen.findByRole('tab',{name:'Grammar (2)'}));
    expect(screen.getByLabelText('Exercise 1')).toBeVisible();
    expect(screen.getByLabelText('Exercise 2')).toBeVisible();
  });

  it('reveals grammar help only after checking a nonempty attempt', async () => {
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    renderPage();
    const input = await screen.findByPlaceholderText('Type 1 word');
    const check = screen.getByRole('button', { name: 'Check' });
    expect(check).toBeDisabled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.queryByText(/We will unravel\.\.\./)).toBeNull();
    fireEvent.change(input, { target: { value: 'can' } });
    fireEvent.click(check);
    expect(screen.getByText(/We will unravel\.\.\./)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'will' } });
    expect(screen.queryByText(/We will unravel\.\.\./)).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('Correct!')).toBeInTheDocument();
  });

  it('renders lesson worksheet title, vocabulary, and level badge', async () => {
    (LessonService.getSharedLesson as jest.Mock).mockResolvedValueOnce(mockLessonData);

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Mastering Context Clues')).toBeInTheDocument();
    });

    expect(screen.getByText('B1')).toBeInTheDocument();
    expect(screen.getByText('unravel')).toBeInTheDocument();
    expect(screen.getByText('investigate and solve or explain')).toBeInTheDocument();
    expect(screen.getByText(/What is the speaker trying to unravel\?/i)).toBeInTheDocument();
  });

  it('reuses a translation from any collection without duplicating an existing card',async()=>{
    jest.mocked(DictionaryService.fetchDictionaryItemsLight).mockResolvedValueOnce([
      {id:12, highlightedText:' UNRAVEL ',translatedText:'розплутати',definition:'solve',cardType:0},
    ]);
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    renderPage();
    expect(await screen.findByText('(розплутати)')).toBeVisible();
    expect(screen.getByRole('button',{name:'Saved'})).toBeDisabled();
    expect(SubtitleService.getTranslationProd).not.toHaveBeenCalled();
    expect(SubtitleService.processHighlightedTextAfterTranslation).not.toHaveBeenCalled();
  });

  it('gets a real translation for a legacy definition-only entry without overwriting it',async()=>{
    jest.mocked(DictionaryService.fetchDictionaryItemsLight).mockResolvedValueOnce([
      {id:12,highlightedText:'unravel',translatedText:'solve',definition:'solve'},
    ]);
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    renderPage();
    expect(await screen.findByText('(розгадати)')).toBeVisible();
    expect(screen.getByRole('button',{name:'Saved'})).toBeDisabled();
  });

  it('saves assignment words under the class resource',async()=>{
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    const post = jest.mocked(SubtitleService.processHighlightedTextAfterTranslation);
    post.mockResolvedValueOnce({id:15});
    renderPage('valid-token?assignmentId=assigned');
    await screen.findByText('(розгадати)');
    fireEvent.click(screen.getByText('Save'));
    await screen.findByText('Saved');
    expect(post.mock.calls[0][0].resourceName).toBe('Class: Cinema club');
  });

  it('blocks saving if the dictionary cannot be checked, then retries',async()=>{
    jest.mocked(DictionaryService.fetchDictionaryItemsLight).mockRejectedValueOnce(Error('offline'));
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    renderPage();
    const retry=await screen.findByText('Retry dictionary lookup');
    expect(screen.getByTitle('Save to personal flashcards')).toBeDisabled();
    expect(SubtitleService.getTranslationProd).not.toHaveBeenCalled();
    fireEvent.click(retry);
    expect(await screen.findByText('(розгадати)')).toBeVisible();
  });

  it('does not substitute the definition when the translation fails',async()=>{
    (SubtitleService.getTranslationProd as jest.Mock).mockResolvedValueOnce({translation:'Error parsing AI response.'});
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    renderPage();
    const retry=await screen.findByText('Translate');
    expect(screen.getByTitle('Save to personal flashcards')).toBeDisabled();
    fireEvent.click(retry);
    expect(await screen.findByText('(розгадати)')).toBeVisible();
  });

  it('submits a worksheet word once and counts only the confirmed save', async () => {
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    const post = jest.mocked(SubtitleService.processHighlightedTextAfterTranslation);
    let finish!: (value: { id: number }) => void;
    post.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    renderPage();
    await screen.findByText('(розгадати)');
    const button = await screen.findByTitle('Save to personal flashcards');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(post).toHaveBeenCalledTimes(1);
    expect(SubtitleService.getTranslationProd).toHaveBeenCalledWith(expect.objectContaining({
      highlightedText:'unravel',fluentLanguage:'uk', context:'We will unravel the mystery together.',
    }));
    expect(post.mock.calls[0][0]).toMatchObject({translation:'розгадати',definition:'investigate and solve or explain'});
    expect(getSourceType(post.mock.calls[0][0].resourceName)).toBe('groups');
    expect(button).toBeDisabled();
    expect(AnalyticsService.trackSaveWord).toHaveBeenCalledTimes(1);
    finish({ id: 42 });
    await screen.findByText('Saved');
    expect(button).toBeDisabled();
    expect(jest.mocked(AnalyticsService.trackSaveWord).mock.calls).toEqual([
      [{ source: 'content', status: 'attempt' }],
      [{ source: 'content', status: 'success' }],
    ]);
  });

  it('allows another attempt after a worksheet save fails', async () => {
    const alert = jest.spyOn(window, 'alert').mockImplementation(() => {});
    try {
      jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
      const post = jest.mocked(SubtitleService.processHighlightedTextAfterTranslation);
      post.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ id: 43 });
      renderPage();
      await screen.findByText('(розгадати)');
    const button = await screen.findByTitle('Save to personal flashcards');
      fireEvent.click(button);
      await waitFor(() => expect(button).toBeEnabled());
      expect(alert).toHaveBeenCalledTimes(1);
      fireEvent.click(button);
      await screen.findByText('Saved');
      expect(post).toHaveBeenCalledTimes(2);
    } finally {
      alert.mockRestore();
    }
  });

  it('provides instant interactive feedback when selecting quiz option', async () => {
    (LessonService.getSharedLesson as jest.Mock).mockResolvedValueOnce(mockLessonData);

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('The mystery')).toBeInTheDocument();
    });

    // Select the correct option
    const correctOption = screen.getByText('The mystery');
    fireEvent.click(correctOption);

    // Explanation should appear immediately
    await waitFor(() => {
      expect(
        screen.getByText(/The speaker explicitly states we will unravel the mystery/i)
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/Your Score: 1 \/ 1 \(100%\)/i)).toBeInTheDocument();
  });

  it('renders graceful error state when lesson is not found', async () => {
    (LessonService.getSharedLesson as jest.Mock).mockRejectedValueOnce(
      new Error('Lesson not found')
    );

    renderPage('invalid-token');

    await waitFor(() => {
      expect(screen.getByText('Lesson Not Found')).toBeInTheDocument();
    });
  });

  it('rehearses missed questions separately from the submitted score', async () => {
    (LessonService.getSharedLesson as jest.Mock).mockResolvedValueOnce(mockLessonData);
    renderPage();
    fireEvent.click(await screen.findByText('A knot'));
    fireEvent.click(screen.getByText('Practice mistakes'));
    fireEvent.click(screen.getByRole('button', {name:'The mystery'}));
    expect(screen.getByText('Practice complete')).toBeVisible();
    expect(screen.getByText(/Your Score: 0 \/ 1/)).toBeVisible();
  });

  function review(answers: StudentAttempt['answers'], score=0) {
    jest.mocked(LessonService.getSharedLesson).mockResolvedValueOnce(mockLessonData);
    (GroupService.openAssignment as jest.Mock).mockResolvedValueOnce({...submitted,score,answers});
    renderPage('valid-token?assignmentId=assigned');
  }

  it('rehearses missed and skipped answers separately and returns to the original score', async()=>{
    review({comprehension:{0:1}});
    fireEvent.click(await screen.findByRole('link',{name:/Practice mistakes.*2/}));
    expect(screen.queryByText('Completed · 0 / 2')).toBeNull();
    expect(screen.getByText('Practice does not affect your score.')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'A knot'}));
    expect(screen.getByText('Try another answer')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'The mystery'}));
    expect(screen.getByText(/speaker explicitly/)).toBeVisible();
    fireEvent.click(screen.getByText('Next'));
    const input=screen.getByRole('textbox');
    fireEvent.change(input,{target:{value:'could'}});
    fireEvent.click(screen.getByText('Check answer'));
    expect(screen.getByText('Try another answer')).toBeVisible();
    fireEvent.change(input,{target:{value:' WILL '}});
    fireEvent.keyDown(input,{key:'Enter'});
    expect(screen.getByText(/spontaneous decisions/)).toBeVisible();
    fireEvent.click(screen.getByText('Finish practice'));
    expect(screen.getByText('Practice complete')).toBeVisible();
    fireEvent.click(screen.getByText('Practice again'));
    expect(screen.getByRole('button',{name:'A knot'})).toBeEnabled();
    fireEvent.click(screen.getByText('Back to result'));
    expect(screen.getByText('Completed · 0 / 2')).toBeVisible();
    expect(screen.getByText('A knot').closest('button')).toHaveAttribute('aria-pressed','true');
    expect(screen.getByLabelText('Exercise 1')).toHaveValue('');
    expect(GroupService.submitAssignment).not.toHaveBeenCalled();
    expect(GroupService.openAssignment).toHaveBeenCalledTimes(1);
  });
  it('includes only the missed grammar gap when the first quiz option is correct',async()=>{
    review({comprehension:{0:0},grammar:{0:'might'}},1);
    fireEvent.click(await screen.findByRole('link',{name:/Practice mistakes.*1/}));
    expect(screen.queryByText('The mystery')).toBeNull();
    expect(screen.getByRole('textbox')).toHaveValue('');
    fireEvent.click(screen.getByText('Hint'));
    expect(screen.getByText('w•••')).toBeVisible();
  });

  it('omits practice for a perfect score',async()=>{
    review({comprehension:{0:0},grammar:{0:' WILL '}},2);
    await screen.findByText('Completed · 2 / 2');
    expect(screen.queryByRole('link',{name:/Practice mistakes/})).toBeNull();
  });
});
