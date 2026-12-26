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
    { id: 'known.book.damaged', defaultMessage: 'This EPUB file is damaged or is not a book. Try downloading it again.' },
    { id: 'known.book.emptyText', defaultMessage: 'There is no text in this file.' },
    { id: 'known.book.encoding', defaultMessage: 'We could not read the letters in this file. Save it in UTF-8 and upload it again.' },
    { id: 'known.book.noText', defaultMessage: 'Could not extract readable text content from EPUB.' },
    { id: 'known.book.noContainer', defaultMessage: 'Invalid EPUB: META-INF/container.xml not found.' },
    { id: 'known.book.noRootfile', defaultMessage: 'Invalid EPUB: rootfile not specified in container.xml.' },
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
    { id: 'known.group.noName', defaultMessage: 'Group name is required' },
    { id: 'known.group.nameLength', defaultMessage: 'Group name must be between 1 and 120 characters' },
    { id: 'known.group.descriptionLength', defaultMessage: 'Description is too long (max 500 characters)' },
    { id: 'known.group.tooMany', defaultMessage: 'Maximum number of groups reached' },
    { id: 'known.group.full', defaultMessage: 'This group has reached the maximum number of members' },
    { id: 'known.group.defaultSet', defaultMessage: 'Class vocabulary' },
    { id: 'known.group.setEmpty', defaultMessage: 'Word set must contain at least one word' },
    { id: 'known.group.setWordText', defaultMessage: 'Word text is required' },
    { id: 'known.group.setsUnavailable', defaultMessage: 'Word sets unavailable' },
    { id: 'known.practice.targetWord', defaultMessage: 'Target word' },
    { id: 'known.voice.unsupported', defaultMessage: 'Microphone recording is not supported in this browser.' },
    { id: 'known.voice.empty', defaultMessage: 'No audio was captured. Please try speaking again.' },
    { id: 'known.voice.failed', defaultMessage: 'Microphone recording failed. Please try again.' },
    { id: 'known.voice.denied', defaultMessage: 'Microphone permission was denied. Enable microphone access to use Voice Recall.' },
    { id: 'known.voice.noDevice', defaultMessage: 'Could not access microphone. Please check your audio input device.' },
    { id: 'known.login.wait', defaultMessage: 'Please wait before requesting a new code' },
    { id: 'known.login.sendFailed', defaultMessage: 'Failed to send code. Please try again.' },
    { id: 'known.login.mailFailed', defaultMessage: 'Failed to send OTP email' },
    { id: 'known.translate.failed', defaultMessage: 'Error fetching translation.' },
    { id: 'known.translate.nearby', defaultMessage: 'Try selecting a nearby phrase — we could not translate the selected word.' },
    { id: 'known.text.rateLimit', defaultMessage: 'Rate limit exceeded. Please wait a minute and try again.' },
    { id: 'known.text.unavailable', defaultMessage: 'Service temporarily unavailable. Please try again later.' },
    { id: 'known.text.failed', defaultMessage: 'Failed to generate text. Please try again.' },
    { id: 'known.youtube.required', defaultMessage: 'URL is required' },
    { id: 'known.youtube.invalid', defaultMessage: 'Please enter a valid YouTube URL (youtube.com/watch?v=...)' },
    { id: 'known.youtube.captionsFailed', defaultMessage: 'Failed to load YouTube subtitles.' },
    { id: 'known.subs.transient', defaultMessage: 'Temporarily unable to load subtitles.' },
    { id: 'known.subs.transientRetry', defaultMessage: 'Temporarily unable to load subtitles. Please try again.' },
    { id: 'known.subs.unavailable', defaultMessage: 'Subtitle service is temporarily unavailable. Please try again.' },
    { id: 'known.subs.processing', defaultMessage: 'Subtitles could not be processed for this video.' },
    { id: 'videoPage.subtitleUploadError', defaultMessage: 'Failed to upload subtitles. Please check the file format and try again.' },
    { id: 'known.subs.none', defaultMessage: 'No subtitles found for this video.' },
    { id: 'known.pick.comprehensible', defaultMessage: 'Natural conversational English, everyday vocabulary, and clear storytelling for learners.' },
    { id: 'known.pick.phrasalVerbs', defaultMessage: 'Real-life examples, clear Canadian pronunciation, and practical everyday verbs.' },
    { id: 'known.pick.masterclass', defaultMessage: 'Comprehensive speaking practice, clear American enunciation, and natural dialogue.' },
    { id: 'known.pick.bbc', defaultMessage: 'Engaging British RP conversations, rich topical vocabulary, and clear explanations.' },
    { id: 'known.song.unknownArtist', defaultMessage: 'Unknown Artist' },
];

/** Translates a text from the list above; anything else, such as a user's own title, stays as is. */
export const translateKnown = (intl: IntlShape, text: string): string => {
    const message = KNOWN_MESSAGES.find(known => known.defaultMessage === text);
    return message ? intl.formatMessage(message) : text;
};

/** Dictionary marks the AI returns with a translation: style of speech and part of speech. */
const WORD_LABELS = [
    { id: 'known.label.formal', defaultMessage: 'formal' },
    { id: 'known.label.informal', defaultMessage: 'informal' },
    { id: 'known.label.slang', defaultMessage: 'slang' },
    { id: 'known.label.neutral', defaultMessage: 'neutral' },
    { id: 'known.label.academic', defaultMessage: 'academic' },
    { id: 'known.label.literary', defaultMessage: 'literary' },
    { id: 'known.label.noun', defaultMessage: 'noun' },
    { id: 'known.label.verb', defaultMessage: 'verb' },
    { id: 'known.label.adjective', defaultMessage: 'adjective' },
    { id: 'known.label.adverb', defaultMessage: 'adverb' },
    { id: 'known.label.preposition', defaultMessage: 'preposition' },
    { id: 'known.label.conjunction', defaultMessage: 'conjunction' },
    { id: 'known.label.pronoun', defaultMessage: 'pronoun' },
    { id: 'known.label.interjection', defaultMessage: 'interjection' },
    { id: 'known.label.phrase', defaultMessage: 'phrase' },
    { id: 'known.label.idiom', defaultMessage: 'idiom' },
];

/** Translates a dictionary mark; an unexpected value stays as is. */
export const translateWordLabel = (intl: IntlShape, label: string): string => {
    const message = WORD_LABELS.find(known => known.defaultMessage === label.trim().toLowerCase());
    return message ? intl.formatMessage(message) : label;
};

/** Name of a word source. Words saved from a class or a lesson are stored under "Class: …" and "Group: …". */
export const translateSource = (intl: IntlShape, name: string): string => {
    const [, kind, title] = name.match(/^(Class|Group): (.+)$/) || [];
    if (kind === 'Class') return intl.formatMessage({ id: 'known.source.class', defaultMessage: 'Class: {title}' }, { title });
    if (kind === 'Group') return intl.formatMessage({ id: 'known.source.lesson', defaultMessage: 'Lesson: {title}' }, { title });
    return translateKnown(intl, name);
};

/** What a lesson was made from; templates already store a readable name. */
export const translateMediaSource = (intl: IntlShape, source: string): string => {
    if (source === 'youtube') return 'YouTube';
    if (source === 'upload') return intl.formatMessage({ id: 'known.source.upload', defaultMessage: 'Uploaded video' });
    return source;
};
