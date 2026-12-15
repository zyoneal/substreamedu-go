import {
    MAX_AVATAR_FILE_BYTES,
    MAX_DISPLAY_NAME_LENGTH,
    getProfileInitial,
    validateAvatarFile,
    validateDisplayNameInput,
} from './avatarUtils';

describe('avatarUtils', () => {
    describe('getProfileInitial', () => {
        it('prefers displayName initial over email initial', () => {
            expect(getProfileInitial('Viktor', 'alpha@example.com')).toBe('V');
            expect(getProfileInitial('  olena ', 'alpha@example.com')).toBe('O');
        });

        it('falls back to email initial when displayName is empty', () => {
            expect(getProfileInitial('', 'learner@example.com')).toBe('L');
            expect(getProfileInitial(undefined, 'learner@example.com')).toBe('L');
        });

        it('falls back to U when both are missing', () => {
            expect(getProfileInitial('', '')).toBe('U');
        });
    });

    describe('validateDisplayNameInput', () => {
        it('accepts empty or normal unicode names', () => {
            expect(validateDisplayNameInput('')).toBeNull();
            expect(validateDisplayNameInput('Віктор Півень')).toBeNull();
            expect(validateDisplayNameInput('a'.repeat(MAX_DISPLAY_NAME_LENGTH))).toBeNull();
        });

        it('rejects names exceeding max length or containing control characters', () => {
            expect(validateDisplayNameInput('a'.repeat(MAX_DISPLAY_NAME_LENGTH + 1))).toMatch(/at most 80/i);
            expect(validateDisplayNameInput('Bad\nName')).toMatch(/invalid characters/i);
        });
    });

    describe('validateAvatarFile', () => {
        it('accepts PNG, JPEG, and WebP files within size limit', () => {
            const file = new File(['abc'], 'avatar.png', { type: 'image/png' });
            expect(validateAvatarFile(file)).toBeNull();
        });

        it('rejects SVG and non-image MIME types', () => {
            const svg = new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' });
            expect(validateAvatarFile(svg)).toMatch(/PNG, JPEG, or WebP/i);
        });

        it('rejects files larger than 5 MB', () => {
            const big = new File([new Uint8Array(MAX_AVATAR_FILE_BYTES + 1)], 'huge.jpg', { type: 'image/jpeg' });
            expect(validateAvatarFile(big)).toMatch(/smaller than 5 MB/i);
        });
    });
});
