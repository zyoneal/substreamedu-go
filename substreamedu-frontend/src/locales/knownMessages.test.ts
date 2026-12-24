import { createIntl } from 'react-intl';
import { validateAvatarFile, validateDisplayNameInput, MAX_DISPLAY_NAME_LENGTH } from '../components/ProfilePage/avatarUtils';
import { getLocaleMessages } from './homeTranslations';
import { translateKnown } from './knownMessages';

const uk = createIntl({ locale: 'uk', messages: getLocaleMessages('uk') });

describe('translateKnown', () => {
    it('translates server theme names and leaves user titles alone', () => {
        expect(translateKnown(uk, 'Food & Dining')).toBe('Їжа та ресторани');
        expect(translateKnown(uk, 'My own list')).toBe('My own list');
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
