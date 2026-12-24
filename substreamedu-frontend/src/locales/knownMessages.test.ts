import { createIntl } from 'react-intl';
import { validateAvatarFile, validateDisplayNameInput, MAX_DISPLAY_NAME_LENGTH } from '../components/ProfilePage/avatarUtils';
import { getLocaleMessages } from './homeTranslations';
import { translateKnown, translateMediaSource, translateSource } from './knownMessages';

const uk = createIntl({ locale: 'uk', messages: getLocaleMessages('uk') });

describe('translateKnown', () => {
    it('translates server theme names and leaves user titles alone', () => {
        expect(translateKnown(uk, 'Food & Dining')).toBe('Їжа та ресторани');
        expect(translateKnown(uk, 'My own list')).toBe('My own list');
    });

    it('translates the prefix of class and lesson word sets, but not the title', () => {
        expect(translateSource(uk, 'Class: 7-B')).toBe('Клас: 7-B');
        expect(translateSource(uk, 'Group: Mastering Context Clues')).toBe('Урок: Mastering Context Clues');
        expect(translateSource(uk, 'Group chat phrases')).toBe('Group chat phrases');
        expect(translateSource(uk, 'Pasted text')).toBe('Вставлений текст');
    });

    it('names the material a lesson was made from', () => {
        expect(translateMediaSource(uk, 'youtube')).toBe('YouTube');
        expect(translateMediaSource(uk, 'upload')).toBe('Своє відео');
        expect(translateMediaSource(uk, 'Стаття')).toBe('Стаття');
    });

    it('knows the profile validation errors', () => {
        const errors = [
            validateAvatarFile(new File(['x'], 'a.gif', { type: 'image/gif' })),
            validateDisplayNameInput('a'.repeat(MAX_DISPLAY_NAME_LENGTH + 1)),
            validateDisplayNameInput('a\u0007b'),
        ];
        errors.forEach(error => expect(translateKnown(uk, error!)).not.toBe(error));
    });
});
