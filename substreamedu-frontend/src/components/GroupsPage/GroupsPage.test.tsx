import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import GroupsPage from './GroupsPage';
import { GroupService } from '../../services/GroupService';

jest.mock('../../services/GroupService', () => ({
    GroupService: {
        listGroups: jest.fn(),
        createGroup: jest.fn(),
        joinByCode: jest.fn(),
    },
}));

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
    ...jest.requireActual('react-router-dom'),
    useNavigate: () => mockNavigate,
}));

describe('GroupsPage', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('renders teacher and student groups without exposing invite code on cards', async () => {
        (GroupService.listGroups as jest.Mock).mockResolvedValueOnce([
            {
                id: 'grp-1',
                ownerId: 'u1',
                ownerEmail: 't@example.com',
                name: 'English B2',
                description: 'Evening class',
                targetLevel: 'B2',
                inviteCode: 'AB23-CD45',
                myRole: 'teacher',
                memberCount: 5,
                lessonCount: 2,
                createdAt: '2026-12-01T00:00:00Z',
                updatedAt: '2026-12-01T00:00:00Z',
            },
            {
                id: 'grp-2',
                ownerId: 'u2',
                ownerEmail: 'other@example.com',
                name: 'Business C1',
                description: '',
                targetLevel: 'C1',
                inviteCode: '',
                myRole: 'student',
                memberCount: 8,
                lessonCount: 4,
                createdAt: '2026-12-02T00:00:00Z',
                updatedAt: '2026-12-02T00:00:00Z',
            },
        ]);

        render(
            <IntlProvider locale="en">
                <MemoryRouter initialEntries={['/groups']}>
                    <GroupsPage />
                </MemoryRouter>
            </IntlProvider>
        );

        expect(await screen.findByText('English B2')).toBeInTheDocument();
        expect(screen.getByText('Business C1')).toBeInTheDocument();
        expect(screen.queryByText('AB23-CD45')).not.toBeInTheDocument();
    });

    it('joins a group by invite code and navigates to the group page', async () => {
        (GroupService.listGroups as jest.Mock).mockResolvedValueOnce([]);
        (GroupService.joinByCode as jest.Mock).mockResolvedValueOnce({
            group: { id: 'grp-99', name: 'Joined Class' },
            alreadyMember: false,
        });

        render(
            <IntlProvider locale="en">
                <MemoryRouter initialEntries={['/groups']}>
                    <GroupsPage />
                </MemoryRouter>
            </IntlProvider>
        );

        const input = await screen.findByRole('textbox', { name: /class invite code/i });
        fireEvent.change(input, { target: { value: 'AB23-CD45' } });
        fireEvent.click(screen.getByRole('button', { name: /join group/i }));

        await waitFor(() => {
            expect(GroupService.joinByCode).toHaveBeenCalledWith('AB23-CD45');
            expect(mockNavigate).toHaveBeenCalledWith('/groups/grp-99');
        });
    });

    it('shows validation error on invalid invite code', async () => {
        (GroupService.listGroups as jest.Mock).mockResolvedValueOnce([]);
        (GroupService.joinByCode as jest.Mock).mockRejectedValueOnce({
            response: { data: { message: 'Invalid invite code. Please check with your teacher.' } },
        });

        render(
            <IntlProvider locale="en">
                <MemoryRouter initialEntries={['/groups']}>
                    <GroupsPage />
                </MemoryRouter>
            </IntlProvider>
        );

        const input = await screen.findByRole('textbox', { name: /class invite code/i });
        fireEvent.change(input, { target: { value: 'WRONG' } });
        fireEvent.click(screen.getByRole('button', { name: /join group/i }));

        expect(await screen.findByText(/invalid invite code/i)).toBeInTheDocument();
    });
});
