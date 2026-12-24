import type { IntlShape } from 'react-intl';

/** English texts that come from the server, storage or helpers without access to the interface language. */
const KNOWN_MESSAGES = [
    { id: 'known.theme.emotions', defaultMessage: 'Emotions & Traits' },
    { id: 'known.theme.work', defaultMessage: 'Work & Business' },
    { id: 'known.theme.tech', defaultMessage: 'Tech & Science' },
    { id: 'known.theme.home', defaultMessage: 'Daily Life & Home' },
    { id: 'known.theme.food', defaultMessage: 'Food & Dining' },
    { id: 'known.theme.travel', defaultMessage: 'Travel & Places' },
    { id: 'known.theme.social', defaultMessage: 'Social & Communication' },
    { id: 'known.theme.art', defaultMessage: 'Art, Media & Entertainment' },
    { id: 'known.theme.nature', defaultMessage: 'Nature & Environment' },
    { id: 'known.theme.health', defaultMessage: 'Health & Fitness' },
    { id: 'known.theme.slang', defaultMessage: 'Slang, Idioms & Phrasal Verbs' },
    { id: 'known.theme.abstract', defaultMessage: 'Abstract & Philosophy' },
    { id: 'known.theme.none', defaultMessage: 'Uncategorized' },
    { id: 'known.source.imported', defaultMessage: 'Imported Vocabulary' },
    { id: 'known.source.pasted', defaultMessage: 'Pasted text' },
    { id: 'known.book.unknownAuthor', defaultMessage: 'Unknown Author' },
    { id: 'known.book.customUpload', defaultMessage: 'Custom Upload' },
    { id: 'known.book.noText', defaultMessage: 'Could not extract readable text content from EPUB.' },
    { id: 'known.book.noContainer', defaultMessage: 'Invalid EPUB: META-INF/container.xml not found.' },
    { id: 'known.book.noRootfile', defaultMessage: 'Invalid EPUB: rootfile not specified in container.xml.' },
    { id: 'known.wordSet.noResource', defaultMessage: 'Resource name is missing' },
    { id: 'known.wordSet.shuffleFailed', defaultMessage: 'Failed to load all items for shuffle' },
    { id: 'known.profile.loadFailed', defaultMessage: 'Unable to load your account details. Please try again.' },
    { id: 'known.profile.noCode', defaultMessage: 'Enter a class invite code.' },
    { id: 'known.profile.badCode', defaultMessage: 'Invalid invite code.' },
    { id: 'known.profile.badCodeServer', defaultMessage: 'Invalid invite code. Please check with your teacher.' },
    { id: 'known.profile.saveFailed', defaultMessage: 'Could not update profile. Please try again.' },
    { id: 'known.profile.nameTooLong', defaultMessage: 'Display name must be at most 80 characters.' },
    { id: 'known.profile.nameInvalid', defaultMessage: 'Display name contains invalid characters.' },
    { id: 'known.photo.type', defaultMessage: 'Please choose a PNG, JPEG, or WebP image.' },
    { id: 'known.photo.size', defaultMessage: 'Image file must be smaller than 5 MB.' },
    { id: 'known.photo.read', defaultMessage: 'Could not read image file.' },
    { id: 'known.photo.decode', defaultMessage: 'Could not decode image file.' },
    { id: 'known.photo.dimensions', defaultMessage: 'Selected image has invalid dimensions.' },
    { id: 'known.photo.browser', defaultMessage: 'Your browser could not process this image.' },
    { id: 'known.photo.complex', defaultMessage: 'Compressed image is still too large. Please choose a simpler image.' },
    { id: 'known.photo.failed', defaultMessage: 'Failed to process selected image.' },
    { id: 'known.promo.activated', defaultMessage: 'Premium activated.' },
    { id: 'known.promo.activatedServer', defaultMessage: 'Premium activated successfully!' },
    { id: 'known.promo.invalid', defaultMessage: 'Invalid promo code' },
];

/** Translates a text from the list above; anything else, such as a user's own title, stays as is. */
export const translateKnown = (intl: IntlShape, text: string): string => {
    const message = KNOWN_MESSAGES.find(known => known.defaultMessage === text);
    return message ? intl.formatMessage(message) : text;
};
