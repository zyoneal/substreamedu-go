export const TOPICS = ['all', 'cards', 'homework'] as const;
export type Topic = typeof TOPICS[number];

/** Browsers still know Kyiv by its old name, the bot does not. */
export const zoneOf = (browserZone: string | undefined): string =>
    browserZone === 'Europe/Kiev' ? 'Europe/Kyiv' : browserZone || 'UTC';

export const reminderCommand = (time: string, zone: string, topic: Topic): string =>
    (time ? `/reminders ${time} ${zone} ${topic}` : '');

/** Four digits of the clock; a dash stands where nothing is chosen yet. */
export const digitsOf = (time: string): string[] =>
    (/^\d\d:\d\d/.test(time) ? time.slice(0, 5).replace(':', '') : '––––').split('');
