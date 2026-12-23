import React from 'react';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { GroupService } from '../../services/GroupService';
import GroupDetailPage from './GroupDetailPage';

jest.mock('../../services/DictionaryService', () => ({
    DictionaryService: { fetchDictionaryItemsByUser: async () => [] },
}));

function openClass(completedCount = 0, openedCount = 0) {
    jest.spyOn(GroupService, 'getGroupDetail').mockResolvedValue({
        group: {
            id: 'g', name: 'English B2', ownerId: 't', ownerEmail: '', description: '',
            targetLevel: 'B2', inviteCode: '', memberCount: 1, lessonCount: 1,
            createdAt: '', updatedAt: '',
        },
        members: [], lessons: [], myRole: 'teacher',
    });
    jest.spyOn(GroupService, 'listGroupWordSets').mockResolvedValue([]);
    jest.spyOn(GroupService, 'listGroupAssignments').mockResolvedValue([
        {
            id: 'a', title: 'Walking', lessonId: 'l', completedCount, openedCount,
            groupId: 'g', shareToken: 'lesson', targetLevel: 'B2', mediaSource: 'video',
            instructions: '', createdAt: '',
        },
    ]);
    jest.spyOn(GroupService, 'deleteAssignment').mockResolvedValue(undefined);
    jest.spyOn(GroupService, 'deleteGroup').mockResolvedValue(undefined);
    render(<MemoryRouter initialEntries={['/groups/g']}><Routes>
        <Route path="/groups/:groupId" element={<GroupDetailPage />} />
    </Routes></MemoryRouter>);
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
