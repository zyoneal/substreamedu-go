import { FIRST_ROOM, RoomColor } from '../components/LearningPage/room/room.logic';

const ROOMS: Record<string, RoomColor> = {
    '/': 'open',
    '/dashboard': 'open',
    '/dictionary': 'city',
    '/dictionary-demo': 'city',
    '/learning': FIRST_ROOM,
    '/review-demo': FIRST_ROOM,
    '/videos': 'video',
    '/demo': 'video',
    '/youtube-demo': 'video',
    '/movies': 'video',
    '/books': 'book',
    '/subtitles': 'city',
    '/subtitles-demo': 'city',
    '/subscribe': 'open',
    '/songs': 'song',
    '/songs-demo': 'song',
    '/text-paste': 'memory',
    '/texts-demo': 'memory',
    '/groups': 'class',
    '/teacher': 'lesson',
    '/lessons': 'lesson',
    '/profile': 'me',
    '/telegramBot': 'bot',
    '/tt': 'song',
    '/admin': 'memory',
    '/ui-kit': 'open',
};

/** Pages of one class, lesson, book or file. */
const PREFIXES: readonly (readonly [string, RoomColor])[] = [['/groups/', 'class'], ['/lesson/', 'lesson'], ['/books/', 'book'], ['/subtitles/', 'city']];

/** The colour a page will have, known before its code has arrived. Null: the page is white or not known. */
export const roomOfPage = (pathname: string): RoomColor | null =>
    ROOMS[pathname.replace(/(.)\/+$/, '$1')] ?? PREFIXES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? null;
