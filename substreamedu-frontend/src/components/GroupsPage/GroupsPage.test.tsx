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

    const show = () => render(
        <IntlProvider locale="en">
            <MemoryRouter initialEntries={['/groups']}>
                <GroupsPage />
            </MemoryRouter>
        </IntlProvider>
    );
    const group = (id: string, myRole: string, memberCount: number) => ({
        id, name: `Class ${id}`, description: '', targetLevel: 'B1', myRole, memberCount, lessonCount: 1,
        ownerId: 'u', ownerEmail: 't@example.com', createdAt: '', updatedAt: '',
    });

    it('puts every member on the bench and opens the pressed class once', async () => {
        jest.useFakeTimers();
        try {
            (GroupService.listGroups as jest.Mock).mockResolvedValueOnce([group('a', 'teacher', 5), group('b', 'student', 9)]);
            const { container } = show();
            const link = await screen.findByRole('link', { name: /class a/i });
            expect(link).toHaveAttribute('href', '/groups/a');
            expect(container.querySelectorAll('a [data-who]')).toHaveLength(14);
            expect(container.querySelectorAll('[data-who="you"]')).toHaveLength(2);
            fireEvent.click(link);
            fireEvent.click(screen.getByRole('link', { name: /class b/i }));
            expect(mockNavigate).not.toHaveBeenCalled();
            jest.advanceTimersByTime(2000);
            expect(mockNavigate).toHaveBeenCalledTimes(1);
            expect(mockNavigate).toHaveBeenCalledWith('/groups/a');
        } finally {
            jest.useRealTimers();
        }
    });

    it('leaves a press with a modifier key to the browser', async () => {
        (GroupService.listGroups as jest.Mock).mockResolvedValueOnce([group('a', 'teacher', 1)]);
        const { container } = show();
        fireEvent.click(await screen.findByRole('link', { name: /class a/i }), { ctrlKey: true });
        expect(container.querySelector('[data-leaving="true"]')).toBeNull();
    });

    it('filters the classes when somebody both teaches and studies', async () => {
        (GroupService.listGroups as jest.Mock).mockResolvedValueOnce([group('a', 'teacher', 5), group('b', 'student', 9)]);
        show();
        fireEvent.click(await screen.findByRole('button', { name: 'Enrolled' }));
        expect(screen.queryByText('Class a')).not.toBeInTheDocument();
        expect(screen.getByText('Class b')).toBeInTheDocument();
    });

    it('writes a new class on its bench while it is typed and creates it', async () => {
        (GroupService.listGroups as jest.Mock).mockResolvedValueOnce([]);
        (GroupService.createGroup as jest.Mock).mockResolvedValueOnce({ id: 'new-1' });
        show();
        await screen.findByText('Your first class');
        fireEvent.click(screen.getByRole('button', { name: /create group/i }));
        fireEvent.click(screen.getByRole('button', { name: /create group/i }));
        expect(screen.getByRole('alert')).toHaveTextContent('Group name is required');
        const name = screen.getByLabelText('Group name');
        expect(name).toHaveFocus();
        fireEvent.change(name, { target: { value: ' Evening B2 ' } });
        expect(screen.getByText('Evening B2')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('radio', { name: 'B2' }));
        fireEvent.click(screen.getByRole('button', { name: /create group/i }));
        await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/groups/new-1'));
        expect(GroupService.createGroup).toHaveBeenCalledWith({ name: 'Evening B2', description: '', targetLevel: 'B2' });
    });

    it('goes back from the form with Escape and returns the focus', async () => {
        (GroupService.listGroups as jest.Mock).mockResolvedValueOnce([]);
        show();
        await screen.findByText('Your first class');
        fireEvent.click(screen.getByRole('button', { name: /create group/i }));
        fireEvent.keyDown(screen.getByLabelText('Group name'), { key: 'Escape' });
        expect(screen.getByRole('button', { name: /create group/i })).toHaveFocus();
    });

    it('offers to load the classes again after a failure', async () => {
        (GroupService.listGroups as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([group('a', 'student', 3)]);
        show();
        fireEvent.click(await screen.findByRole('button', { name: /try again/i }));
        expect(await screen.findByText('Class a')).toBeInTheDocument();
    });
});
