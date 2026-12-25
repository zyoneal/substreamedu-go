export interface CuratedVideo {
    id: string;
    title: string;
    description: string;
    level: string;
    url: string;
    thumbnailUrl: string;
    /** Something that is really said in the video. Its translation is the message `hall.line.<id>`. */
    line: string;
}

export const CURATED_VIDEOS: readonly CuratedVideo[] = [
    {
        id: 'comprehensible',
        title: '4+ Hours of English Comprehensible Input',
        description: 'Natural conversational English, everyday vocabulary, and clear storytelling for learners.',
        level: 'A2 – B1',
        url: 'https://www.youtube.com/watch?v=hsUkTQ1YTOQ',
        thumbnailUrl: 'https://img.youtube.com/vi/hsUkTQ1YTOQ/hqdefault.jpg',
        line: 'First just focus on listening.'
    },
    {
        id: 'phrasalVerbs',
        title: '150 Phrasal Verbs! Mega English Lesson!',
        description: 'Real-life examples, clear Canadian pronunciation, and practical everyday verbs.',
        level: 'A2 – B1',
        url: 'https://www.youtube.com/watch?v=d9gkFenaKFs',
        thumbnailUrl: 'https://img.youtube.com/vi/d9gkFenaKFs/hqdefault.jpg',
        line: 'Do you see how this works?'
    },
    {
        id: 'masterclass',
        title: '3 Hour Masterclass: Fluency, Pronunciation & Grammar',
        description: 'Comprehensive speaking practice, clear American enunciation, and natural dialogue.',
        level: 'B1 – B2',
        url: 'https://www.youtube.com/watch?v=BnRub9D5Ch8',
        thumbnailUrl: 'https://img.youtube.com/vi/BnRub9D5Ch8/hqdefault.jpg',
        line: 'What do you think?'
    },
    {
        id: 'bbc',
        title: 'BBC 6 Minute English: 1-Hour Lifestyle Mega-Class',
        description: 'Engaging British RP conversations, rich topical vocabulary, and clear explanations.',
        level: 'B1 – B2',
        url: 'https://www.youtube.com/watch?v=b5DOQ7iOzO4',
        thumbnailUrl: 'https://img.youtube.com/vi/b5DOQ7iOzO4/hqdefault.jpg',
        line: 'A coffee aficionado, eh?'
    }
];
