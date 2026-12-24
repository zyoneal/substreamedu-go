import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { render } from '../../../testUtils/intl';
import { LessonStudioModal } from './LessonStudioModal';
import { LessonService } from '../../../services/LessonService';

jest.mock('../../../services/LessonService', () => ({
  sanitizeLessonTitle: (t: string) => t || 'Video English Lesson',
  LessonService: {
    generateLesson: jest.fn(),
    questionTask: jest.fn(),
    saveLesson: jest.fn(),
  },
}));

describe('LessonStudioModal P0-05 grounding & partial drafts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('surfaces incomplete sections and suggested action before publishing a partial draft', async () => {
    (LessonService.generateLesson as jest.Mock).mockResolvedValue({
      title: 'Short Clip',
      level: 'B1',
      estimated_time_min: 45,
      summary: 'Partial draft',
      vocabulary: [{word:'agreement', definition:'A shared understanding', context:'We reached an agreement.', cefr:'B1', timestamp_sec:0}],
      comprehension_questions: [],
      grammar_focus: [],
      speaking_prompts: ['Discuss the scene.'],
      homework_idea: 'Write a short reflection.',
      draft_status: {
        is_partial: true,
        incomplete_sections: ['comprehension_questions', 'grammar_focus'],
        suggested_action: 'Try another excerpt with more dialogue.',
        grounded_quote_count: 0,
        provider_used: 'transcript_fallback',
      },
    });

    render(
      <LessonStudioModal
        isOpen={true}
        onClose={jest.fn()}
        videoTitle="Short Clip"
        subtitles={[{ start:0, end:3, text:"We reached an agreement." }]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Generate Lesson/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        /Partial draft — incomplete sections before publishing: Comprehension, Grammar/i,
      );
    });
    expect(screen.getByRole('status')).toHaveTextContent(/Try another excerpt/i);
  });

  it('labels verified transcript quotes separately from synthetic teaching examples', async () => {
    (LessonService.generateLesson as jest.Mock).mockResolvedValue({
      title: 'Grounded Lesson',
      level: 'B2',
      estimated_time_min: 45,
      summary: 'Summary',
      vocabulary: [
        {
          word: 'agreement',
          definition: 'A shared understanding.',
          context: 'You should have respected the agreement.',
          timestamp_sec: 180,
          cefr: 'B1',
          source_type: 'transcript_quote',
          cue_ref: {
            cue_index: 0,
            start_sec: 180,
            end_sec: 185,
            quote: 'You should have respected the agreement.',
          },
        },
      ],
      comprehension_questions: [
        {
          question: 'At 03:00, what should have been respected?',
          type: 'multiple-choice',
          options: ['The agreement', 'Nothing'],
          correct_index: 0,
          explanation: 'Stated at 03:00.',
          source_type: 'transcript_quote',
          cue_ref: {
            cue_index: 0,
            start_sec: 180,
            end_sec: 185,
            quote: 'You should have respected the agreement.',
          },
        },
      ],
      grammar_focus: [
        {
          pattern: 'Modal Perfect',
          rule: 'should have + V3',
          example_from_video: 'You should have respected the agreement.',
          exercise_gap_fill: 'You ___ the agreement.',
          exercise_answer: 'should have respected',
          source_type: 'transcript_quote',
          cue_ref: {
            cue_index: 0,
            start_sec: 180,
            end_sec: 185,
            quote: 'You should have respected the agreement.',
          },
        },
        {
          pattern: 'Synthetic Conditional',
          rule: 'If + past simple',
          example_from_video: 'If she studied harder, she would pass.',
          exercise_gap_fill: 'If she ___ harder, she would pass.',
          exercise_answer: 'studied',
          source_type: 'teaching_example',
        },
      ],
      speaking_prompts: ['Discuss the agreement.'],
      homework_idea: 'Write 4 sentences.',
      draft_status: {
        is_partial: false,
        grounded_quote_count: 3,
        provider_used: 'ai',
      },
    });

    render(
      <LessonStudioModal
        isOpen={true}
        onClose={jest.fn()}
        videoTitle="Grounded Lesson"
        subtitles={[{ start: 180, end: 185, text: 'You should have respected the agreement.' }]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Generate Lesson/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Vocabulary/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/Partial draft/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Vocabulary/i }));
    expect(screen.getByText(/Verified quote \(3:00\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Grammar/i }));
    expect(screen.getByText(/Verified video quote \(3:00\):/i)).toBeInTheDocument();
    expect(screen.getByText(/Teaching example \(not from video\):/i)).toBeInTheDocument();
  });
});

it('offers a single generation action, identifies the active level and skips empty sources', () => {
  jest.clearAllMocks();
  render(<LessonStudioModal isOpen onClose={jest.fn()} videoTitle="Video" subtitles={[]} />);
  expect(screen.getByRole('button', {name:'B1', pressed:true})).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name:/Generate Lesson/i}));
  expect(LessonService.generateLesson).not.toHaveBeenCalled();
  expect(screen.getByRole('status')).toHaveTextContent(/Load subtitles/i);
});

it('sends consecutive turns from the selected scene with the requested level and keeps the draft on failure', async () => {
  const source = Array.from({ length: 180 }, (_, i) => ({
    start: i * 2, end: i * 2 + 1, text: i === 91 ? 'No!' : 'Dialogue ' + i + '.',
  }));
  const generate = LessonService.generateLesson as jest.Mock;
  generate.mockResolvedValueOnce({
    title: 'Scene two', vocabulary: [], grammar_focus: [], speaking_prompts: [],
    summary: 'Summary', homework_idea: '', comprehension_questions: [
      {question: 'What did they say?', options: ['No', 'Yes'], correct_index: 0},
    ],
  }).mockRejectedValueOnce(new Error());
  render(<LessonStudioModal isOpen onClose={jest.fn()} videoTitle="Conversation" subtitles={source} />);
  fireEvent.click(screen.getByRole('button', {name:'Custom range'}));
  fireEvent.change(screen.getByLabelText('From'), {target: {value:'3:00'}});
  fireEvent.click(screen.getByRole('button', {name:'A2'}));
  fireEvent.click(screen.getByRole('button', {name:'Generate Lesson'}));
  await screen.findByDisplayValue('Scene two');
  expect(generate).toHaveBeenCalledWith(expect.objectContaining({target_level:'A2', subtitles:source.slice(90)}), expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', {name:'Settings'}));
  fireEvent.click(screen.getByRole('button', {name:'Generate again'}));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', {name:'Back to draft'}));
  expect(screen.getByDisplayValue('Scene two')).toBeVisible();
});

it('saves the latest version before copying an edited lesson link', async () => {
  (LessonService.questionTask as jest.Mock).mockResolvedValueOnce({status:"verified"});
  const save = LessonService.saveLesson as jest.Mock;
  save.mockResolvedValueOnce({share_token:'first'}).mockResolvedValueOnce({share_token:'edited'});
  (LessonService.generateLesson as jest.Mock).mockResolvedValueOnce({
    title:'Draft', summary:'A summary', homework_idea:'Write an example.',
    vocabulary:[], grammar_focus:[], speaking_prompts:[],
    comprehension_questions:[{question:'What happened?', options:['A','B'], correct_index:1}],
  });
  render(<LessonStudioModal isOpen onClose={jest.fn()} videoTitle="Conversation"
    subtitles={[{start:0, end:2, text:'A short dialogue.'}]} />);
  fireEvent.click(screen.getByRole('button', {name:'Generate Lesson'}));
  fireEvent.click(await screen.findByRole('button', {name:'Save lesson'}));
  await screen.findByRole('button', {name:'Saved'});
  fireEvent.change(screen.getByDisplayValue('Draft'), {target: {value:'Edited'}});
  fireEvent.click(screen.getByRole('button', {name:'Copy student link'}));
  await screen.findByRole('button', {name:'Saved'});
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({title:'Edited',review_source:[{start:0,end:2,text:'A short dialogue.'}]}));
  expect(save).toHaveBeenCalledTimes(2);
});

it('checks the original clip, previews a replacement and changes only the selected question', async () => {
  const question = {question:'Train or bus?', options:['Train','Bus'], correct_index:0};
  const clip = [{start:2,end:7,text:'We considered the train but chose the bus.'}];
  (LessonService.generateLesson as jest.Mock).mockResolvedValueOnce({
    title:'Trip', summary:'Transport', homework_idea:'Write a dialogue.',
    vocabulary:[], grammar_focus:[], speaking_prompts:[],
    comprehension_questions:[question,{...question,question:'Another question?'}],
  });
  const run = LessonService.questionTask as jest.Mock;
  run.mockResolvedValueOnce({status:'verified'})
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({status:'mismatch',evidence:{start_sec:2,quote:clip[0].text}})
    .mockResolvedValueOnce({status:'verified',replacement:{...question,question:'What did they choose?',correct_index:1}});
  render(<LessonStudioModal isOpen onClose={jest.fn()} videoTitle="Trip" subtitles={clip} />);
  fireEvent.click(screen.getByRole('button', {name:'Generate Lesson'}));
  fireEvent.click(await screen.findByRole('button',{name:/Comprehension/}));
  fireEvent.click(screen.getAllByText('Check answer')[0]);
  await screen.findByText('AI chose the same answer.');
  fireEvent.click(screen.getAllByText('Check answer')[0]);
  await screen.findByText(/Could not check the answer/);
  expect(screen.queryByText('AI chose the same answer.')).toBeNull();
  fireEvent.click(screen.getAllByText('Check answer')[0]);
  await screen.findByText(/different answer/i);
  expect(run).toHaveBeenCalledWith(expect.objectContaining({action:'review',subtitles:clip,correct_index:0}));
  fireEvent.click(screen.getAllByText('Suggest replacement')[0]);
  await screen.findByText('What did they choose?');
  expect(screen.getByDisplayValue('Train or bus?')).toBeVisible();
  fireEvent.click(screen.getByText('Use this question'));
  expect(screen.getByDisplayValue('What did they choose?')).toBeVisible();
  expect(screen.getByDisplayValue('Another question?')).toBeVisible();
  expect(screen.queryByDisplayValue('Train or bus?')).toBeNull();
});

it('ignores a replacement that arrived after a manual edit', async () => {
  const question = {question:'First?', options:['A','B'], correct_index:0};
  (LessonService.generateLesson as jest.Mock).mockResolvedValueOnce({
    title:'Trip', summary:'Transport', homework_idea:'Write a dialogue.',
    vocabulary:[], grammar_focus:[], speaking_prompts:[], comprehension_questions:[question],
  });
  let finish!: (result: object) => void;
  (LessonService.questionTask as jest.Mock).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render(<LessonStudioModal isOpen onClose={jest.fn()} videoTitle="Trip"
    subtitles={[{start:0,end:1,text:'We arrived.'}]} />);
  fireEvent.click(screen.getByRole('button', {name:'Generate Lesson'}));
  fireEvent.click(await screen.findByRole('button', {name:/Comprehension/}));
  fireEvent.click(screen.getByText('Suggest replacement'));
  expect(screen.getByText('Preparing a question…')).toBeDisabled();
  fireEvent.change(screen.getByDisplayValue('First?'), {target:{value:'Manually edited?'}});
  finish({status:'verified',replacement:{...question,question:'Late candidate?'}});
  await screen.findByText('Suggest replacement');
  expect(screen.queryByText('Use this question')).toBeNull();
  expect(screen.getByDisplayValue('Manually edited?')).toBeVisible();
});

describe('automatic review before publishing', () => {
  let studio: ReturnType<typeof render>;
  beforeEach(async () => {
    jest.clearAllMocks();
    (LessonService.generateLesson as jest.Mock).mockResolvedValue({
      title:'Trip', summary:'A journey', homework_idea:'Write a dialogue.',
      vocabulary:[], grammar_focus:[], speaking_prompts:[],
      comprehension_questions:['Where?', 'How?'].map(question => ({
        question, options:['Train','Bus'], correct_index:1,
      })),
    });
    (LessonService.saveLesson as jest.Mock).mockResolvedValue({share_token:'safe'});
    studio = render(<LessonStudioModal isOpen onClose={jest.fn()} videoTitle="Trip"
      subtitles={[{start:0,end:2,text:'We took a bus.'}]} />);
    fireEvent.click(screen.getByRole('button', {name:'Generate Lesson'}));
    await screen.findByRole('button', {name:'Save lesson'});
  });

  it.each(['unsupported','mismatch','ambiguous'])('blocks %s, then checks only the edited question', async status => {
    const run = LessonService.questionTask as jest.Mock;
    run.mockResolvedValueOnce({status:'verified'}).mockResolvedValueOnce({status});
    fireEvent.click(screen.getByRole('button', {name:'Copy student link'}));
    await screen.findByDisplayValue('How?');
    expect(LessonService.saveLesson).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name:'Save lesson'}));
    await screen.findByText(/Review question.*2/);
    expect(run).toHaveBeenCalledTimes(2);
    fireEvent.change(screen.getByDisplayValue('How?'), {target:{value:'What did we take?'}});
    run.mockResolvedValueOnce({status:'verified'});
    fireEvent.click(screen.getByRole('button', {name:'Save lesson'}));
    await screen.findByRole('button', {name:'Saved'});
    expect(run).toHaveBeenCalledTimes(3);
    expect(run).toHaveBeenLastCalledWith(expect.objectContaining({question:'What did we take?'}));
  });

  it('keeps the draft on network failure and retries the unanswered check', async () => {
    const run = LessonService.questionTask as jest.Mock;
    run.mockResolvedValueOnce({status:'verified'}).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', {name:'Save lesson'}));
    await screen.findByText(/Could not check the answer/);
    expect(LessonService.saveLesson).not.toHaveBeenCalled();
    run.mockResolvedValueOnce({status:'verified'});
    fireEvent.click(screen.getByRole('button', {name:'Save lesson'}));
    await screen.findByRole('button', {name:'Saved'});
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('does not print an ambiguous question', async () => {
    const print = jest.spyOn(window, 'print').mockImplementation(() => {});
    try {
      (LessonService.questionTask as jest.Mock).mockResolvedValueOnce({status:'ambiguous'})
        .mockResolvedValueOnce({status:'verified'});
      fireEvent.click(screen.getByRole('button', {name:'Print'}));
      await screen.findByText(/Review questions.*1/);
      expect(print).not.toHaveBeenCalled();
      expect(LessonService.saveLesson).not.toHaveBeenCalled();
      (LessonService.questionTask as jest.Mock).mockResolvedValueOnce({status:'verified'});
      fireEvent.click(screen.getAllByText('Check answer')[0]);
      await waitFor(() => expect(screen.queryByText(/Review questions.*1/)).toBeNull());
      await waitFor(() => expect(screen.getByRole('button', {name:'Print'})).toBeEnabled());
      fireEvent.click(screen.getByRole('button', {name:'Print'}));
      await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    } finally {
      print.mockRestore();
    }
  });

  it('stops a pending publication when the studio is unmounted', async () => {
    let resolve!: (result: object) => void;
    const pending = new Promise(done => { resolve = done; });
    (LessonService.questionTask as jest.Mock).mockReturnValueOnce(pending);
    fireEvent.click(screen.getByRole('button', {name:'Save lesson'}));
    expect(screen.getByRole('button', {name:'Copy student link'})).toBeDisabled();
    studio.unmount();
    resolve({status:'verified'});
    await pending;
    expect(LessonService.questionTask).toHaveBeenCalledTimes(1);
    expect(LessonService.saveLesson).not.toHaveBeenCalled();
  });
});

it('uses the whole video in express mode and keeps late evidence for review and save', async () => {
  jest.clearAllMocks();
  const source = Array.from({length: 4000}, (_, i) => ({start:i*4, end:i*4+3, text:'Turn '+i}));
  const last = source[3999];
  const question = {question:'Which turn?', options:['3998','3999'], correct_index:1,
    cue_ref:{cue_index:3999,start_sec:last.start,end_sec:last.end,quote:last.text}};
  (LessonService.generateLesson as jest.Mock).mockResolvedValueOnce({
    title:'Whole', vocabulary:[],grammar_focus:[],speaking_prompts:[],summary:'',homework_idea:'',
    comprehension_questions:[question],
  });
  (LessonService.questionTask as jest.Mock).mockResolvedValueOnce({status:'verified'});
  (LessonService.saveLesson as jest.Mock).mockResolvedValueOnce({share_token:'full'});
  render(<LessonStudioModal isOpen onClose={jest.fn()} videoTitle="Long video" subtitles={source} duration={16200} />);
  expect(screen.getByRole('button',{name:'Full video',pressed:true})).toBeVisible();
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.getByText(/4:30:00/)).toBeVisible();
  expect(screen.getByRole('button',{name:/Extended/,pressed:true})).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:/Express/}));
  fireEvent.click(screen.getByRole('button',{name:'Generate Lesson'}));
  fireEvent.click(await screen.findByRole('button',{name:'Save lesson'}));
  await screen.findByRole('button',{name:'Saved'});
  expect((LessonService.generateLesson as jest.Mock).mock.calls[0][0].subtitles).toEqual(source);
  const review = (LessonService.questionTask as jest.Mock).mock.calls[0][0].subtitles;
  expect(review.length).toBeLessThanOrEqual(90);
  expect(review).toEqual(expect.arrayContaining([source[3998],last]));
  expect((LessonService.saveLesson as jest.Mock).mock.calls[0][0].review_source).toEqual(review);
});

it('checks manual times, gaps and overlaps, and keeps the range when toggled', async () => {
  jest.clearAllMocks();
  const source = [{start:0,end:1,text:'Earlier'}, {start:3600,end:3604,text:'First'},
    {start:3606,end:3610,text:'Second'}, {start:3609,end:3611,text:'Later'}];
  render(<LessonStudioModal isOpen onClose={jest.fn()} videoTitle="Long" subtitles={source} />);
  const toggle = (name:string) => fireEvent.click(screen.getByRole('button',{name}));
  const set = (label:string,value:string) => fireEvent.change(screen.getByLabelText(label),{target:{value}});
  const submit = screen.getByRole('button',{name:'Generate Lesson'});
  toggle('Custom range');
  for (const [a,b] of [['','0:30'],['0:61','1:00'],['2:00','1:00'],['0:01','1:00:00'],['0:00','1:00:12']]) {
    set('From',a); set('To',b);
    expect(submit).toBeDisabled();
  }
  toggle('Full video');
  expect(submit).toBeEnabled();
  toggle('Custom range');
  expect(screen.getByLabelText('To')).toHaveValue('1:00:12');
  set('From','60:02'); set('To','1:00:09');
  (LessonService.generateLesson as jest.Mock).mockRejectedValueOnce(new Error());
  fireEvent.click(submit);
  await screen.findByRole('alert');
  expect((LessonService.generateLesson as jest.Mock).mock.calls[0][0].subtitles).toEqual([
    {...source[1],start:3602}, {...source[2],end:3609},
  ]);
});

it('builds a multi-scene worksheet from a long video and edits one word at a time',async()=>{
  jest.clearAllMocks();
  const lines = Array.from({length:300},(_,i)=>({start:i*18,end:i*18+4,text:'Take road '+i+' today.'}));
  (LessonService.generateLesson as jest.Mock).mockImplementation(async ({subtitles})=>{
    const cue = subtitles[0];
    return {title:'Scene',summary:'A trip',grammar_focus:[],speaking_prompts:[],homework_idea:'',
      vocabulary:[{word:cue.text.slice(5,-7),definition:'A route',cefr:'B1',context:cue.text,
        timestamp_sec:cue.start,cue_ref:{cue_index:0,start_sec:cue.start,end_sec:cue.end,quote:cue.text}}],
      comprehension_questions:[]};
  });
  render(<LessonStudioModal isOpen onClose={jest.fn()} videoTitle="A trip" subtitles={lines}/>);
  fireEvent.click(screen.getByRole('button',{name:'Generate Lesson'}));
  const vocab = await screen.findByRole('button',{name:/Vocabulary.*10/});
  expect(LessonService.generateLesson).toHaveBeenCalledTimes(10);
  fireEvent.click(vocab);
  const rows = screen.getAllByRole('button',{name:/road [0-9]+/});
  fireEvent.click(rows[0]);
  expect(screen.getByDisplayValue('road 0')).toBeVisible();
  fireEvent.click(rows[1]);
  expect(screen.queryByDisplayValue('road 0')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:/Listening.*6/}));
  expect(screen.getAllByText('Take ___ today.')).toHaveLength(6);
});
