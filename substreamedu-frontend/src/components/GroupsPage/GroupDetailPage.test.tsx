import React from 'react';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { getLocaleMessages } from '../../locales/homeTranslations';
import { DictionaryService } from '../../services/DictionaryService';
import { LessonService } from '../../services/LessonService';
import { GroupMemberProgress, GroupRole, GroupService, WordSet } from '../../services/GroupService';
import GroupDetailPage from './GroupDetailPage';

jest.mock('../../services/DictionaryService', () => ({
    DictionaryService: { fetchDictionaryItemsByUser: jest.fn(), importDictionaryWords: jest.fn(), deleteDictionaryItem: jest.fn() },
}));

function openClass(completedCount = 0, openedCount = 0, locale: 'en' | 'ru' | 'uk' = 'en', wordSets: WordSet[] = [], role: GroupRole = 'teacher', members: GroupMemberProgress[] = []) {
    localStorage.setItem('userId', 'me');
    (DictionaryService.fetchDictionaryItemsByUser as jest.Mock).mockResolvedValue([]);
    jest.spyOn(GroupService, 'getGroupBoard').mockResolvedValue({ groupId: 'g', scene: { elements: [] }, version: 1, canEdit: true });
    jest.spyOn(GroupService, 'getGroupDetail').mockResolvedValue({
        group: {
            id: 'g', name: 'English B2', ownerId: 't', ownerEmail: '', description: '',
            targetLevel: 'B2', inviteCode: role === 'teacher' ? '7K3F-9QWX' : '', memberCount: 1, lessonCount: 1,
            createdAt: '', updatedAt: '',
        },
        members, lessons: [], myRole: role,
    });
    jest.spyOn(GroupService, 'listGroupWordSets').mockResolvedValue(wordSets);
    jest.spyOn(GroupService, 'listGroupAssignments').mockResolvedValue([
        {
            id: 'a', title: 'Walking', lessonId: 'l', completedCount, openedCount,
            groupId: 'g', shareToken: 'lesson', targetLevel: 'B2', mediaSource: 'video',
            instructions: '', createdAt: '',
        },
    ]);
    jest.spyOn(GroupService, 'deleteAssignment').mockResolvedValue(undefined);
    jest.spyOn(GroupService, 'deleteGroup').mockResolvedValue(undefined);
    render(<IntlProvider locale={locale} messages={getLocaleMessages(locale)}><MemoryRouter initialEntries={['/groups/g']}><Routes>
        <Route path="/groups/:groupId" element={<GroupDetailPage />} />
    </Routes></MemoryRouter></IntlProvider>);
}

afterEach(() => { jest.restoreAllMocks(); });

it('starts on Cancel and sends no delete request on dismissal', async () => {
    openClass();
    fireEvent.click(await screen.findByLabelText('Delete Walking'));
    const modal = screen.getByRole('dialog', { name: 'Delete assignment?' });
    expect(modal).toHaveTextContent('English B2');
    expect(modal).toHaveTextContent('Walking');
    expect(modal).toHaveTextContent('Submitted: 0');
    expect(within(modal).getByText('Cancel')).toHaveFocus();
    fireEvent.click(within(modal).getByText('Cancel'));
    expect(GroupService.deleteAssignment).not.toHaveBeenCalled();
});

it.each([[1, 0], [0, 1]])('protects both routes for completed=%i opened=%i', async (done, opened) => {
    openClass(done, opened);
    for (const name of ['Delete Walking', 'Delete group']) {
        fireEvent.click(await screen.findByRole('button', { name }));
        const modal = screen.getByRole('dialog');
        expect(modal).toHaveTextContent(/started or submitted/);
        expect(within(modal).queryByRole('button', { name: /^Delete (assignment|group)$/ })).toBeNull();
        fireEvent.click(within(modal).getByText('Close'));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    expect(GroupService.deleteGroup).not.toHaveBeenCalled();
    expect(GroupService.deleteAssignment).not.toHaveBeenCalled();
});

it('refreshes and explains a late attempt after confirmation', async () => {
    openClass();
    (GroupService.deleteAssignment as jest.Mock).mockRejectedValueOnce({ response: { status: 409 } });
    fireEvent.click(await screen.findByLabelText('Delete Walking'));
    (GroupService.listGroupAssignments as jest.Mock).mockResolvedValueOnce([
        { id: 'a', title: 'Walking', lessonId: 'l', completedCount: 1 },
    ]);
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Delete assignment'));
    expect(await screen.findByText('Submitted: 1')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent(/started or submitted/);
    expect(GroupService.deleteAssignment).toHaveBeenCalledWith('g', 'a');
    expect(GroupService.listGroupAssignments).toHaveBeenCalledTimes(2);
});

it('sends a single confirmed request and refreshes the list', async () => {
    openClass();
    fireEvent.click(await screen.findByLabelText('Delete Walking'));
    const confirm = within(screen.getByRole('dialog')).getByText('Delete assignment');
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(GroupService.listGroupAssignments).toHaveBeenCalledTimes(2));
    expect(GroupService.deleteAssignment).toHaveBeenCalledTimes(1);
});

it('keeps the class on screen after a group deletion error', async () => {
    openClass();
    (GroupService.deleteGroup as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete group' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Delete group'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not verify deletion');
    expect(GroupService.deleteGroup).toHaveBeenCalledWith('g');
    expect(screen.getByText('Walking')).toBeInTheDocument();
});

const wordSet = (id: string, title: string): WordSet => ({
    id, groupId: 'g', title, ownerId: 't', createdAt: '',
    items: [{ id: 'w' + id, wordSetId: id, text: 'resilient', translation: '', context: '', definition: '', cefr: '', position: 0 }],
});

it.each([
    ['ru', 'Сдали 2 из 0', 'Слова класса', '1 слово'],
    ['uk', 'Здали 2 з 0', 'Слова класу', '1 слово'],
] as const)('shows the class in %s and keeps user titles', async (locale, submitted, defaultSet, words) => {
    openClass(2, 0, locale, [wordSet('1', 'Class vocabulary'), wordSet('2', 'My own set')]);
    expect(await screen.findByText(submitted)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: defaultSet })).toBeInTheDocument();
    expect(screen.getByText('My own set')).toBeInTheDocument();
    expect(screen.getAllByText(words)).toHaveLength(2);
});

const member = (userId: string, more: Partial<GroupMemberProgress> = {}): GroupMemberProgress => ({
    userId, email: `${userId}@example.com`, role: 'student', joinedAt: '2026-12-01T00:00:00Z',
    totalWords: 0, masteredWords: 0, learningWords: 0, reviewsLast7Days: 0, ...more,
});

it('writes on the bench who the pressed figure is', async () => {
    openClass(0, 0, 'en', [], 'teacher', [member('me', { role: 'teacher' }), member('a', { displayName: 'Anna', totalWords: 12 }), member('b', { totalWords: 30 })]);
    const plaque = (await screen.findByText('The class has saved them together')).parentElement as HTMLElement;
    expect(plaque).toHaveTextContent('42 words');
    const figure = screen.getByRole('button', { name: 'Anna' });
    fireEvent.click(figure);
    expect(figure).toHaveAttribute('aria-pressed', 'true');
    expect(plaque).toHaveTextContent('Anna12 words');
    fireEvent.click(figure);
    expect(plaque).toHaveTextContent('42 words');
});

it('walks over the figures with the arrow keys', async () => {
    openClass(0, 0, 'en', [], 'teacher', [member('me', { role: 'teacher' }), member('a', { displayName: 'Anna' })]);
    const [first, second] = [await screen.findByRole('button', { name: 'me@example.com' }), screen.getByRole('button', { name: 'Anna' })];
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(second).toHaveFocus();
    expect(first).toHaveAttribute('tabindex', '-1');
});

it('shows a student the homework to do and neither the code nor the numbers of others', async () => {
    openClass(0, 0, 'en', [], 'student', [member('t', { role: 'teacher' }), member('me', { totalWords: 5 }), member('b')]);
    expect(await screen.findByRole('link', { name: 'Open homework' })).toHaveAttribute('href', '/lesson/lesson?assignmentId=a');
    expect(screen.queryByText('7K3F-9QWX')).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Remove|Delete)/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'b@example.com' }));
    expect(screen.getAllByText(/^Joined/)).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Leave group' })).toBeInTheDocument();
});

it('adds a word by one press and removes it only by its own button', async () => {
    openClass(0, 0, 'en', [wordSet('1', 'Set')], 'student');
    const brick = await screen.findByRole('button', { name: 'resilient' });
    (DictionaryService.fetchDictionaryItemsByUser as jest.Mock).mockResolvedValue([{ id: 7, highlightedText: 'Resilient', resourceName: 'Class: English B2' }]);
    fireEvent.click(brick);
    fireEvent.click(brick);
    const remove = await screen.findByRole('button', { name: 'Remove resilient from your dictionary' });
    expect(DictionaryService.importDictionaryWords).toHaveBeenCalledTimes(1);
    expect(DictionaryService.importDictionaryWords).toHaveBeenCalledWith('Class: English B2', [expect.objectContaining({ word: 'resilient' })]);
    expect(screen.queryByRole('button', { name: 'resilient' })).toBeNull();
    fireEvent.click(remove);
    expect(await screen.findByRole('button', { name: 'resilient' })).toBeInTheDocument();
    expect(DictionaryService.deleteDictionaryItem).toHaveBeenCalledWith('Class: English B2', 7);
});

it('says that a word was not added', async () => {
    openClass(0, 0, 'en', [wordSet('1', 'Set')], 'student');
    (DictionaryService.importDictionaryWords as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(await screen.findByRole('button', { name: 'resilient' }));
    expect(await screen.findByText('It did not work. Please try again.')).toBeInTheDocument();
});

it('asks before a set disappears from the class', async () => {
    openClass(0, 0, 'en', [wordSet('1', 'Set')]);
    jest.spyOn(GroupService, 'deleteWordSet').mockResolvedValue(undefined);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Set' }));
    expect(GroupService.deleteWordSet).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Remove'));
    await waitFor(() => expect(GroupService.deleteWordSet).toHaveBeenCalledWith('g', '1'));
});

it('shows new words on the wall while they are written and keeps them after an error', async () => {
    openClass();
    jest.spyOn(LessonService, 'getMyLessons').mockResolvedValue([]);
    jest.spyOn(GroupService, 'createWordSet').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(wordSet('9', 'New'));
    fireEvent.click(await screen.findByRole('button', { name: 'Add word set' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish word set' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter at least one word');
    fireEvent.change(screen.getByLabelText(/^Words \(one/), { target: { value: 'brew - make tea' } });
    expect(screen.getByText('brew')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publish word set' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not create word set.');
    fireEvent.click(screen.getByRole('button', { name: 'Publish word set' }));
    await waitFor(() => expect(screen.queryByLabelText(/^Words \(one/)).toBeNull());
    expect(GroupService.createWordSet).toHaveBeenLastCalledWith('g', { title: 'Class vocabulary', items: [{ text: 'brew', translation: 'make tea' }] });
});

it('assigns a saved lesson and keeps the form after an error', async () => {
    openClass();
    jest.spyOn(LessonService, 'getMyLessons').mockResolvedValue([{ id: 'l1', title: 'Coffee', target_level: 'A2' }] as never);
    jest.spyOn(GroupService, 'createAssignment').mockRejectedValueOnce(new Error('offline')).mockResolvedValue({} as never);
    fireEvent.click(await screen.findByRole('button', { name: 'Assign homework' }));
    fireEvent.change(await screen.findByLabelText('Custom title (optional)'), { target: { value: 'My coffee' } });
    expect(screen.getByText('My coffee')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Assign homework' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not assign the lesson');
    fireEvent.click(screen.getByRole('button', { name: 'Assign homework' }));
    await waitFor(() => expect(screen.queryByLabelText('Lesson')).toBeNull());
    expect(GroupService.createAssignment).toHaveBeenLastCalledWith('g', { lessonId: 'l1', title: 'My coffee', instructions: undefined, dueAt: undefined });
});

it('offers to load the class again', async () => {
    jest.spyOn(GroupService, 'getGroupDetail').mockRejectedValueOnce(new Error('offline'));
    openClass();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'English B2' })).toBeInTheDocument();
});
