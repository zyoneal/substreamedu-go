import { baseURL, urls } from '../constants/urls';
import { axiosService } from './AxiosService';

export type GroupRole = 'teacher' | 'student';

export interface LearningGroup {
    id: string;
    ownerId: string;
    ownerEmail: string;
    name: string;
    description: string;
    targetLevel: string;
    meetingUrl?: string;
    scheduleNote?: string;
    inviteCode?: string;
    myRole?: GroupRole;
    memberCount: number;
    lessonCount: number;
    createdAt: string;
    updatedAt: string;
}

export interface GroupMemberProgress {
    userId: string;
    email: string;
    displayName?: string;
    avatarUrl?: string;
    role: GroupRole;
    joinedAt: string;
    totalWords: number;
    masteredWords: number;
    learningWords: number;
    reviewsLast7Days: number;
    overdueCount?: number;
    isAtRisk?: boolean;
    lastActiveAt?: string;
}

export interface GroupLessonItem {
    lessonId: string;
    shareToken: string;
    title: string;
    targetLevel: string;
    mediaSource: string;
    assignedAt: string;
}

export interface GroupDetail {
    group: LearningGroup;
    myRole: GroupRole;
    members: GroupMemberProgress[];
    lessons: GroupLessonItem[];
}

export interface CreateGroupPayload {
    name: string;
    description?: string;
    targetLevel?: string;
}

export interface JoinGroupResponse {
    group: LearningGroup;
    alreadyMember: boolean;
}

export type AttemptStatus = 'not_started' | 'opened' | 'completed';

export interface AssignmentAttemptSummary {
    userId: string;
    email: string;
    displayName?: string;
    status: AttemptStatus;
    score?: number;
    maxScore?: number;
    openedAt?: string;
    completedAt?: string;
}

export interface AssignmentItem {
    questionResults?: { kind: 'quiz' | 'grammar'; prompt: string; answered: number; correct: number }[];
    id: string;
    groupId: string;
    groupName?: string;
    lessonId: string;
    shareToken: string;
    title: string;
    targetLevel: string;
    mediaSource: string;
    instructions: string;
    dueAt?: string;
    createdAt: string;
    completedCount?: number;
    openedCount?: number;
    totalStudents?: number;
    myAttempt?: AssignmentAttemptSummary;
    attempts?: AssignmentAttemptSummary[];
}

export interface CreateAssignmentPayload {
    lessonId: string;
    title?: string;
    instructions?: string;
    dueAt?: string;
}

export interface StudentAttempt {
    feedback?: string;
    assignmentId: string;
    lessonId: string;
    groupName: string;
    status: 'opened' | 'completed';
    score: number;
    maxScore: number;
    completedAt?: string;
    answers: { comprehension?: Record<number, number> | null; grammar?: Record<number, string> | null };
}

export interface SubmitAssignmentResult {
    assignmentId: string;
    status: AttemptStatus;
    score: number;
    maxScore: number;
    completedAt: string;
}

export interface WordSetItem {
    id: string;
    wordSetId: string;
    text: string;
    translation: string;
    context: string;
    definition: string;
    cefr: string;
    position: number;
    adoptedCount?: number;
    masteredCount?: number;
    strugglingCount?: number;
}

export interface WordSet {
    id: string;
    groupId: string;
    ownerId: string;
    title: string;
    sourceLessonId?: string;
    createdAt: string;
    items: WordSetItem[];
}

export interface WordSetItemInput {
    text: string;
    translation?: string;
    context?: string;
    definition?: string;
    cefr?: string;
}

export interface CreateWordSetPayload {
    title?: string;
    sourceLessonId?: string;
    items?: WordSetItemInput[];
}

export interface AdoptWordSetResult {
    wordSetId: string;
    resourceName: string;
    adoptedCount: number;
    skippedCount: number;
}

export interface AddGroupWordPayload {
    wordSetTitle?: string;
    text: string;
    translation?: string;
    context?: string;
    definition?: string;
    cefr?: string;
}

export interface AddGroupWordResult {
    wordSetId: string;
    wordSetTitle: string;
    item: WordSetItem;
    alreadyExists: boolean;
}

export interface GroupBoardScene {
    elements: readonly Record<string, unknown>[];
    appState?: Record<string, unknown>;
    files?: Record<string, unknown>;
}

export interface GroupBoard {
    groupId: string;
    scene: GroupBoardScene;
    version: number;
    updatedBy?: string;
    updatedAt?: string;
    canEdit: boolean;
}

const groupsRoot = `${baseURL}${urls.groups}`;
const dictRoot = `${baseURL}${urls.dictionary}`;

export const GroupService = {
    async listGroups(): Promise<LearningGroup[]> {
        const res = await axiosService.get<LearningGroup[]>(groupsRoot);
        return Array.isArray(res.data) ? res.data : [];
    },

    async createGroup(payload: CreateGroupPayload): Promise<LearningGroup> {
        const res = await axiosService.post<LearningGroup>(groupsRoot, payload);
        return res.data;
    },

    async joinByCode(inviteCode: string): Promise<JoinGroupResponse> {
        const res = await axiosService.post<JoinGroupResponse>(`${groupsRoot}/join`, { inviteCode });
        return res.data;
    },

    async getGroupDetail(groupId: string): Promise<GroupDetail> {
        const res = await axiosService.get<GroupDetail>(`${groupsRoot}/${groupId}`);
        return res.data;
    },

    async deleteGroup(groupId: string): Promise<void> {
        await axiosService.delete(`${groupsRoot}/${groupId}`);
    },

    async updateGroupSettings(
        groupId: string,
        payload: { meetingUrl: string; scheduleNote: string }
    ): Promise<void> {
        await axiosService.patch(`${groupsRoot}/${groupId}`, payload);
    },

    async regenerateInviteCode(groupId: string): Promise<string> {
        const res = await axiosService.post<{ inviteCode: string }>(`${groupsRoot}/${groupId}/regenerate-code`, {});
        return res.data.inviteCode;
    },

    async removeMember(groupId: string, memberId: string): Promise<void> {
        await axiosService.delete(`${groupsRoot}/${groupId}/members/${memberId}`);
    },

    async leaveGroup(groupId: string): Promise<void> {
        await axiosService.post(`${groupsRoot}/${groupId}/leave`, {});
    },

    async assignLesson(groupId: string, lessonId: string): Promise<void> {
        await axiosService.post(`${groupsRoot}/${groupId}/lessons`, { lessonId });
    },

    async unassignLesson(groupId: string, lessonId: string): Promise<void> {
        await axiosService.delete(`${groupsRoot}/${groupId}/lessons/${lessonId}`);
    },

    async listGroupAssignments(groupId: string): Promise<AssignmentItem[]> {
        const res = await axiosService.get<AssignmentItem[]>(`${groupsRoot}/${groupId}/assignments`);
        return Array.isArray(res.data) ? res.data : [];
    },

    async createAssignment(groupId: string, payload: CreateAssignmentPayload): Promise<AssignmentItem> {
        const res = await axiosService.post<AssignmentItem>(`${groupsRoot}/${groupId}/assignments`, payload);
        return res.data;
    },

    async deleteAssignment(groupId: string, assignmentId: string): Promise<void> {
        await axiosService.delete(`${groupsRoot}/${groupId}/assignments/${assignmentId}`);
    },

    async listMyAssignments(): Promise<AssignmentItem[]> {
        const res = await axiosService.get<AssignmentItem[]>(`${dictRoot}/me/assignments`);
        return Array.isArray(res.data) ? res.data : [];
    },

    async reviewSubmission(assignmentId: string, studentId: string): Promise<StudentAttempt> {
        const result = await axiosService.get<StudentAttempt>(
            `${dictRoot}/assignments/${encodeURIComponent(assignmentId)}/reviews/${encodeURIComponent(studentId)}`
        );
        return result.data;
    },

    async saveFeedback(assignmentId: string, studentId: string, feedback: string): Promise<void> {
        await axiosService.put(
            `${dictRoot}/assignments/${encodeURIComponent(assignmentId)}/reviews/${encodeURIComponent(studentId)}`, {feedback}
        );
    },

    async openAssignment(assignmentId: string): Promise<StudentAttempt> {
        const res = await axiosService.post<StudentAttempt>(`${dictRoot}/assignments/${encodeURIComponent(assignmentId)}/open`, {});
        return res.data;
    },

    async submitAssignment(
        assignmentId: string,
        comprehensionAnswers: Record<string, number>,
        grammarAnswers: Record<string, string>
    ): Promise<SubmitAssignmentResult> {
        const res = await axiosService.post<SubmitAssignmentResult>(
            `${dictRoot}/assignments/${assignmentId}/submit`,
            { comprehensionAnswers, grammarAnswers }
        );
        return res.data;
    },

    async listGroupWordSets(groupId: string): Promise<WordSet[]> {
        const res = await axiosService.get<WordSet[]>(`${groupsRoot}/${groupId}/word-sets`);
        return Array.isArray(res.data) ? res.data : [];
    },

    async createWordSet(groupId: string, payload: CreateWordSetPayload): Promise<WordSet> {
        const res = await axiosService.post<WordSet>(`${groupsRoot}/${groupId}/word-sets`, payload);
        return res.data;
    },

    async deleteWordSet(groupId: string, wordSetId: string): Promise<void> {
        await axiosService.delete(`${groupsRoot}/${groupId}/word-sets/${wordSetId}`);
    },

    async adoptWordSet(wordSetId: string): Promise<AdoptWordSetResult> {
        const res = await axiosService.post<AdoptWordSetResult>(`${dictRoot}/word-sets/${wordSetId}/adopt`, {});
        return res.data;
    },

    async addWordToGroup(groupId: string, payload: AddGroupWordPayload): Promise<AddGroupWordResult> {
        const res = await axiosService.post<AddGroupWordResult>(`${groupsRoot}/${groupId}/word-sets/words`, payload);
        return res.data;
    },

    async getGroupBoard(groupId: string): Promise<GroupBoard> {
        const res = await axiosService.get<GroupBoard>(`${groupsRoot}/${groupId}/board`);
        return res.data;
    },

    async saveGroupBoard(groupId: string, scene: GroupBoardScene): Promise<GroupBoard> {
        const res = await axiosService.put<GroupBoard>(`${groupsRoot}/${groupId}/board`, { scene });
        return res.data;
    },
};
