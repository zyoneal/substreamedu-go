import React from 'react';
import { act, render, fireEvent, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { IntlProvider } from 'react-intl';
import LessonLibraryPage from './LessonLibraryPage';
import { GroupService } from '../../services/GroupService';
import { LessonService } from '../../services/LessonService';

jest.mock('../../services/LessonService');
jest.mock('../../services/GroupService');
jest.mock('../HomePage/pixzen/usePixzenTheme', () => ({ usePixzenTheme: jest.fn() }));

const lesson = {
    id: 'original', assigned: true, title: 'Choices', target_level: 'B1', share_token: 'old',
    content: { title: 'Choices', summary: 'A story', vocabulary: [], speaking_prompts: [], grammar_focus: [],
        comprehension_questions: [{ question: 'Who?', options: ['Jack', 'Sam'], correct_index: 0 }] },
};
const mount = async () => {
    (LessonService.getMyLessons as jest.Mock).mockResolvedValue([lesson]);
    render(<MemoryRouter initialEntries={['/teacher?assignmentId=test']}>
        <IntlProvider locale="en"><LessonLibraryPage /></IntlProvider>
    </MemoryRouter>);
    await screen.findByRole('heading', { name: 'Choices' });
};
const click = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
beforeEach(() => {
    jest.clearAllMocks();
    (LessonService.questionTask as jest.Mock).mockResolvedValue({status:'verified'});
});

it('previews the unsaved quiz without registering an attempt and returns to the edited version', async () => {
    (LessonService.updateLesson as jest.Mock).mockResolvedValue({ ...lesson, id: 'new' });
    await mount();
    await click('Edit');
    fireEvent.change(await screen.findByDisplayValue('Who?'), { target: { value: 'Who called?' } });
    await click('Student preview');
    expect(await screen.findByText(/Who called/)).toBeVisible();
    expect(GroupService.openAssignment).not.toHaveBeenCalled();
    expect(LessonService.getSharedLesson).not.toHaveBeenCalled();
    await click('Back to draft');
    await waitFor(() => expect(screen.getByDisplayValue('Who called?')).toBeVisible());
    await click('Save new version');
    await screen.findByText(/Add the source/);
    expect(LessonService.updateLesson).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Source for answer checks'), {target:{value:'Jack called.'}});
    await click('Save new version');
    await waitFor(() => expect(LessonService.updateLesson).toHaveBeenCalledWith('original',
        expect.objectContaining({ review_source: [expect.objectContaining({text:'Jack called.'})], content: expect.objectContaining({
            comprehension_questions: [expect.objectContaining({ question: 'Who called?' })],
        }) })));
    expect(lesson.content.comprehension_questions[0].question).toBe('Who?');
});

it('assigns only to teaching groups, retries only failures and shows per-question results', async () => {
    (GroupService.listGroups as jest.Mock).mockResolvedValue([
        { id: 'a', name: 'Monday', myRole: 'teacher' }, { id: 'b', name: 'Tuesday', myRole: 'teacher' },
        { id: 's', name: 'Wednesday', myRole: 'student' },
    ]);
    (GroupService.listGroupAssignments as jest.Mock).mockResolvedValue([]);
    (GroupService.createAssignment as jest.Mock).mockImplementation(async (groupId: string) => {
        if (groupId === 'b') throw Error();
        return { id: 'task', lessonId: 'original', groupId };
    });
    await mount();
    await click('Assign');
    await waitFor(() => expect(screen.getByLabelText('Tuesday')).toBeEnabled());
    fireEvent.click(screen.getByLabelText('Monday'));
    fireEvent.click(screen.getByLabelText('Tuesday'));
    expect(screen.queryByText('Wednesday')).toBeNull();
    await click('Assign to selected classes');
    await screen.findByText('Try again');
    (GroupService.createAssignment as jest.Mock).mockResolvedValue({ id: 'second', lessonId: 'original' });
    await click('Assign to selected classes');
    await waitFor(() => expect(GroupService.createAssignment).toHaveBeenCalledTimes(3));
    expect((GroupService.createAssignment as jest.Mock).mock.calls.map(c => c[0])).toEqual(['a','b','b']);
    await click('Done');
    (GroupService.listGroupAssignments as jest.Mock).mockResolvedValue([{
        id: 'task', lessonId: 'original', title: 'Choices', completedCount: 3, totalStudents: 4,
        questionResults: [{ prompt: 'Who?', kind: 'quiz', answered: 2, correct: 1 }],
    }]);
    await click('Results');
    expect(await screen.findByText('Who?')).toBeVisible();
    expect(screen.getByText(/Answered · 2/)).toBeVisible();
    expect(screen.getByText(/Correct · 1/)).toBeVisible();
    expect(screen.getByText(/Skipped · 1/)).toBeVisible();
});

it('keeps a generated lesson as a draft and validates new questions before saving', async () => {
    (LessonService.generateLesson as jest.Mock).mockResolvedValue(lesson.content);
    (LessonService.saveLesson as jest.Mock).mockResolvedValue({ ...lesson, id: 'fresh' });
    await mount();
    await click('New lesson from text');
    fireEvent.change(await screen.findByLabelText('English text, lyrics or book excerpt'), {
        target: { value: 'When the phone rang, Jack answered and talked to Sam for an hour.' },
    });
    await click('Generate draft');
    await click('Add question');
    expect(LessonService.saveLesson).not.toHaveBeenCalled();
    await click('Save lesson');
    await screen.findByText(/Complete each question/);
    expect(LessonService.saveLesson).not.toHaveBeenCalled();
    for (const [name, value] of [['Question', 'How long?'], ['Answer 1', 'One hour'], ['Answer 2', 'Two hours']]) {
        fireEvent.change(screen.getAllByLabelText(name)[1], { target: { value } });
    }
    fireEvent.click(screen.getAllByLabelText('Correct 1')[1]);
    await click('Save lesson');
    await waitFor(() => expect(LessonService.saveLesson).toHaveBeenCalledWith(expect.objectContaining({
        content: expect.objectContaining({
            comprehension_questions: [expect.anything(), expect.objectContaining({ question: 'How long?', correct_index: 0 })],
        }),
    })));
});

it('blocks a disputed key and checks again when the source changes', async () => {
    (LessonService.questionTask as jest.Mock).mockResolvedValueOnce({status:'mismatch'});
    (LessonService.updateLesson as jest.Mock).mockResolvedValue(lesson);
    await mount();
    await click('Edit');
    const source = await screen.findByLabelText('Source for answer checks');
    fireEvent.change(source,{target:{value:'Sam called.'}});
    await click('Save new version');
    await screen.findByText(/different answer/);
    expect(LessonService.updateLesson).not.toHaveBeenCalled();
    fireEvent.change(source,{target:{value:'Jack called.'}});
    await click('Save new version');
    await waitFor(() => expect(LessonService.updateLesson).toHaveBeenCalledTimes(1));
    expect(LessonService.questionTask).toHaveBeenCalledTimes(2);
});

it('keeps a copy unpublished when the server rejects a previously verified key', async () => {
    (LessonService.saveLesson as jest.Mock).mockRejectedValueOnce({
        response: {data: {data: {number: 1, status: 'unsupported'}}},
    });
    await mount();
    await click('Duplicate Choices');
    expect(LessonService.saveLesson).not.toHaveBeenCalled();
    fireEvent.change(await screen.findByLabelText('Source for answer checks'), {target:{value:'Jack called.'}});
    await click('Save lesson');
    await waitFor(() => expect(screen.getByText(/Insufficient evidence/)).toBeVisible());
    expect(screen.getByDisplayValue('Who?')).toBeVisible();
    expect(LessonService.updateLesson).not.toHaveBeenCalled();
});

it('opens only submitted work, compares answers and retries feedback without losing edits', async () => {
    (GroupService.listGroups as jest.Mock).mockResolvedValue([{id:'a', name:'Monday', myRole:'teacher'}]);
    (GroupService.listGroupAssignments as jest.Mock).mockResolvedValue([{
        id:'task',lessonId:'original',title:'Choices',attempts:[
            {userId:'a1',displayName:'Alice',email:'alice@example.com',status:'completed',score:0,maxScore:1},
            {userId:'a2',email:'Bob',status:'opened'},
            {userId:'a3',displayName:' ',email:'Chris',status:'completed',score:1,maxScore:1},
        ],
    }]);
    await mount();
    await click('Results');
    const row=await screen.findByText('Alice');
    expect(screen.queryByText('Bob')).toBeNull();
    const review=GroupService.reviewSubmission as jest.Mock;
    expect(review).not.toHaveBeenCalled();
    review.mockResolvedValueOnce({assignmentId:'task',lessonId:'original',status:'completed',
        answers:{comprehension:{0:1}},feedback:'First comment'});
    fireEvent.click(row);
    await waitFor(()=>expect(screen.getByText('Sam')).toBeVisible());
    expect(screen.getByText('Jack')).toBeVisible();
    expect(review).toHaveBeenCalledWith('task','a1');
    const input=screen.getByDisplayValue('First comment');
    fireEvent.change(input,{target:{value:'Look at the first scene'}});
    const save=GroupService.saveFeedback as jest.Mock;
    save.mockRejectedValueOnce(Error()).mockResolvedValueOnce(undefined);
    await click('Save feedback');
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(input).toHaveValue('Look at the first scene');
    await click('Save feedback');
    expect(await screen.findByText('Feedback saved')).toBeVisible();
    expect(save).toHaveBeenCalledWith('task','a1','Look at the first scene');
    review.mockResolvedValueOnce({assignmentId:'task',lessonId:'original',status:'completed',answers:{comprehension:{0:0}}});
    fireEvent.click(screen.getByText('Chris'));
    await waitFor(()=>expect(screen.getAllByLabelText('Feedback for student')).toHaveLength(2));
    expect(screen.getAllByLabelText('Feedback for student')[1]).toHaveValue('');
});

const classes = [
    { id: 'a', name: 'Monday', myRole: 'teacher' },
    { id: 'b', name: 'Tuesday', myRole: 'teacher' },
];

it('shows the existing deadline and assigns only to the new class', async () => {
    (GroupService.listGroups as jest.Mock).mockResolvedValue(classes);
    (GroupService.listGroupAssignments as jest.Mock).mockImplementation(async id => id === 'a'
        ? [{ lessonId: lesson.id, dueAt: '2030-01-02T10:00:00Z' }] : []);
    (GroupService.createAssignment as jest.Mock).mockResolvedValue({ id: 'new', lessonId: lesson.id });
    await mount();
    await click('Assign');
    expect(await screen.findByText(/Already assigned/)).toHaveTextContent('2030');
    expect(screen.getByLabelText('Monday')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Tuesday'));
    fireEvent.change(screen.getByLabelText('Instructions'), { target: { value: 'Watch twice' } });
    fireEvent.keyDown(window, { key: 'Escape' });
    await click('Keep editing');
    expect(screen.getByLabelText('Tuesday')).toBeChecked();
    expect(screen.getByLabelText('Instructions')).toHaveValue('Watch twice');
    await click('Assign to selected classes');
    await screen.findByText('Assigned');
    expect(GroupService.createAssignment).toHaveBeenCalledTimes(1);
    expect(GroupService.createAssignment).toHaveBeenCalledWith('b', expect.objectContaining({instructions:'Watch twice'}));
    await click('Done');
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('checks again before sending and never reports success for an existing task', async () => {
    (GroupService.listGroups as jest.Mock).mockResolvedValue(classes.slice(0, 1));
    (GroupService.listGroupAssignments as jest.Mock).mockResolvedValueOnce([]).mockResolvedValue([{lessonId:lesson.id}]);
    await mount();
    await click('Assign');
    await waitFor(() => expect(screen.getByLabelText('Monday')).toBeEnabled());
    fireEvent.click(screen.getByLabelText('Monday'));
    await click('Assign to selected classes');
    expect(await screen.findByText(/Already assigned/)).toHaveTextContent('No deadline');
    expect(GroupService.createAssignment).not.toHaveBeenCalled();
    expect(screen.queryByText('Assigned')).toBeNull();
});

it('keeps feedback separate by assignment, warns before losing edits and permits explicit discard', async () => {
    (GroupService.listGroups as jest.Mock).mockResolvedValue(classes);
    (GroupService.listGroupAssignments as jest.Mock).mockImplementation(async id => [{
        id, lessonId:lesson.id, title:'Choices', attempts:[{userId:'same',email:'Alice',status:'completed'}],
    }]);
    (GroupService.reviewSubmission as jest.Mock).mockImplementation(async id => ({
        assignmentId:id,lessonId:lesson.id,status:'completed',answers:{comprehension:{}},feedback:id,
    }));
    await mount();
    await click('Results');
    fireEvent.click(await screen.findByText('Alice'));
    fireEvent.change(await screen.findByDisplayValue('a'), {target:{value:'First draft'}});
    fireEvent.change(screen.getByLabelText('Classes'), {target:{value:'b'}});
    fireEvent.click(await screen.findByText('Alice'));
    expect(await screen.findByLabelText('Feedback for student')).toHaveValue('b');
    fireEvent.change(screen.getByLabelText('Classes'), {target:{value:'a'}});
    fireEvent.click(await screen.findByText('Alice'));
    expect(await screen.findByLabelText('Feedback for student')).toHaveValue('First draft');
    fireEvent.keyDown(window, {key:'Escape'});
    await click('Keep editing');
    expect(screen.getByLabelText('Feedback for student')).toHaveValue('First draft');
    await click('Done');
    await click('Discard changes');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(GroupService.saveFeedback).not.toHaveBeenCalled();
});

it('blocks unchecked classes and retries only the failed lookup', async () => {
    (GroupService.listGroups as jest.Mock).mockResolvedValue(classes);
    (GroupService.listGroupAssignments as jest.Mock).mockRejectedValueOnce(Error()).mockResolvedValue([]);
    await mount();
    await click('Assign');
    await screen.findByText('Could not check assignments');
    expect(screen.getByLabelText('Monday')).toBeDisabled();
    expect(screen.getByLabelText('Tuesday')).toBeEnabled();
    await click('Try again');
    await waitFor(() => expect(screen.getByLabelText('Monday')).toBeEnabled());
    expect((GroupService.listGroupAssignments as jest.Mock).mock.calls.map(([id]) => id)).toEqual(['a','b','a']);
    expect(GroupService.createAssignment).not.toHaveBeenCalled();
});

it('prevents closing or changing class during a save and preserves the draft on failure', async () => {
    (GroupService.listGroups as jest.Mock).mockResolvedValue(classes);
    (GroupService.listGroupAssignments as jest.Mock).mockResolvedValue([{
        id:'task', lessonId:lesson.id, title:'Choices', attempts:[{userId:'one',email:'Alice',status:'completed'}],
    }]);
    (GroupService.reviewSubmission as jest.Mock).mockResolvedValue({
        assignmentId:'task',lessonId:lesson.id,status:'completed',answers:{comprehension:{}},feedback:'Initial',
    });
    let fail!: () => void;
    (GroupService.saveFeedback as jest.Mock).mockReturnValueOnce(new Promise((_, reject) => {
        fail = () => reject(Error());
    })).mockResolvedValueOnce(undefined);
    await mount();
    await click('Results');
    fireEvent.click(await screen.findByText('Alice'));
    fireEvent.change(await screen.findByDisplayValue('Initial'), {target:{value:'Updated'}});
    await click('Save feedback');
    fireEvent.keyDown(window, {key:'Escape'});
    expect(screen.getByLabelText('Classes')).toBeDisabled();
    expect(screen.getByText('Done')).toBeDisabled();
    fail();
    await screen.findByRole('alert');
    fireEvent.click(screen.getByText('Done'));
    await click('Keep editing');
    expect(screen.getByLabelText('Feedback for student')).toHaveValue('Updated');
    await click('Save feedback');
    await screen.findByText('Feedback saved');
    await click('Done');
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('leaves the editor at once when nothing changed and asks first when something did', async () => {
    await mount();
    await click('Edit');
    await click('Cancel');
    await screen.findByRole('heading', { name: 'Choices' });
    await click('Edit');
    fireEvent.change(await screen.findByLabelText('Lesson title'), { target: { value: 'Harder choices' } });
    await click('Cancel');
    await click('Keep editing');
    expect(screen.getByLabelText('Lesson title')).toHaveValue('Harder choices');
    fireEvent.keyDown(window, { key: 'Escape' });
    await click('Discard changes');
    expect(await screen.findByRole('heading', { name: 'Choices' })).toBeVisible();
    await click('Edit');
    expect(await screen.findByLabelText('Lesson title')).toHaveValue('Choices');
    expect(LessonService.updateLesson).not.toHaveBeenCalled();
});

const Address = () => {
    const navigate = useNavigate();
    return <><output>{useLocation().search}</output><button onClick={() => navigate(-1)}>browser back</button></>;
};

it('answers to the Back button of the browser and never loses unsaved work by it', async () => {
    (LessonService.getMyLessons as jest.Mock).mockResolvedValue([lesson]);
    render(<MemoryRouter initialEntries={['/teacher?view=edit']}>
        <IntlProvider locale="en"><LessonLibraryPage /><Address /></IntlProvider>
    </MemoryRouter>);
    // Nothing is being edited after a reload, so the old address opens the lessons.
    await screen.findByRole('heading', { name: 'Choices' });
    expect(screen.getByRole('status')).toHaveTextContent(/^$/);
    await click('Edit');
    await click('browser back');
    await screen.findByRole('heading', { name: 'Choices' });
    await click('Edit');
    fireEvent.change(await screen.findByLabelText('Lesson title'), { target: { value: 'Harder choices' } });
    await click('browser back');
    await click('Keep editing');
    expect(screen.getByLabelText('Lesson title')).toHaveValue('Harder choices');
    expect(screen.getByRole('status')).toHaveTextContent('?view=edit');
    await click('Student preview');
    await screen.findByRole('heading', { name: 'Harder choices' });
    await click('browser back');
    expect(await screen.findByLabelText('Lesson title')).toHaveValue('Harder choices');
});

it('opens another lesson of the pile and shows its own actions', async () => {
    (LessonService.getMyLessons as jest.Mock).mockResolvedValue([lesson, { ...lesson, id: 'two', title: 'Coffee', assigned: false }]);
    render(<MemoryRouter><IntlProvider locale="en"><LessonLibraryPage /></IntlProvider></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /^Coffee/ }));
    expect(screen.getByRole('button', { name: /^Coffee/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /^Choices/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Delete Coffee' })).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Search lessons'), { target: { value: 'nothing like it' } });
    expect(screen.getByText('No matching lessons')).toBeVisible();
});

it('keeps the pasted text when a lesson could not be generated and makes it on the next try', async () => {
    (LessonService.generateLesson as jest.Mock).mockRejectedValueOnce(new Error('424')).mockResolvedValueOnce(lesson.content);
    await mount();
    await click('New lesson from text');
    const text = 'When the phone rang, Jack answered and talked to Sam for an hour.';
    fireEvent.change(await screen.findByLabelText('English text, lyrics or book excerpt'), { target: { value: text } });
    await click('Generate draft');
    expect(await screen.findByRole('alert')).toHaveTextContent('Your text is still here');
    expect(screen.getByLabelText('English text, lyrics or book excerpt')).toHaveValue(text);
    await click('Generate draft');
    expect(await screen.findByRole('button', { name: 'Save lesson' })).toBeVisible();
});

it('does not bring the teacher back when the lesson is ready after they went to another page', async () => {
    (LessonService.getMyLessons as jest.Mock).mockResolvedValue([lesson]);
    let finish: (plan: unknown) => void = () => undefined;
    (LessonService.generateLesson as jest.Mock).mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const Away = () => <Link to="/dashboard">Away</Link>;
    const Address = () => { const { pathname, search } = useLocation(); return <output>{pathname + search}</output>; };
    render(<MemoryRouter initialEntries={['/teacher']}>
        <IntlProvider locale="en"><Away /><Address /><Routes>
            <Route path="/teacher" element={<LessonLibraryPage />} />
            <Route path="/dashboard" element={<p>Dashboard</p>} />
        </Routes></IntlProvider>
    </MemoryRouter>);
    await click('New lesson from text');
    fireEvent.change(document.getElementById('gen-text') as HTMLElement, { target: { value: 'word '.repeat(20) } });
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
    await waitFor(() => expect(LessonService.generateLesson).toHaveBeenCalled());
    fireEvent.click(screen.getByText('Away'));
    await screen.findByText('Dashboard');
    await act(async () => { finish(lesson.content); });
    expect(screen.getByRole('status')).toHaveTextContent(/^\/dashboard$/);
});

it('closes on the very first press after the task has been sent', async () => {
    (GroupService.listGroups as jest.Mock).mockResolvedValue([{ id: 'a', name: 'Monday', myRole: 'teacher' }]);
    (GroupService.listGroupAssignments as jest.Mock).mockResolvedValue([]);
    let sent: (task: unknown) => void = () => {};
    (GroupService.createAssignment as jest.Mock).mockImplementation(() => new Promise(done => { sent = done; }));
    await mount();
    await click('Assign');
    await waitFor(() => expect(screen.getByLabelText('Monday')).toBeEnabled());
    fireEvent.click(screen.getByLabelText('Monday'));
    await click('Assign to selected classes');
    await waitFor(() => expect(screen.getByText('Done')).toBeDisabled());
    await waitFor(() => expect(GroupService.createAssignment).toHaveBeenCalledTimes(1));
    // As fast as anybody can be: in the very moment the button is drawn as free.
    const done = screen.getByText('Done') as HTMLButtonElement;
    const pressed = new Promise<void>(resolve => {
        new MutationObserver((_, watcher) => { watcher.disconnect(); done.click(); resolve(); }).observe(done, { attributes: true, attributeFilter: ['disabled'] });
    });
    const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    environment.IS_REACT_ACT_ENVIRONMENT = false;
    // A busy computer: React stops for a breath between drawing the button and telling the page.
    let time = performance.now();
    const clock = jest.spyOn(performance, 'now').mockImplementation(() => (time += 50));
    sent({ id: 'task', lessonId: 'original' });
    await pressed;
    clock.mockRestore();
    environment.IS_REACT_ACT_ENVIRONMENT = true;
    expect(await screen.findByRole('button', { name: 'Results' })).toBeInTheDocument();
});
