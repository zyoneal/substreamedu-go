// Frequent constructions also work when the translation provider omits its suggestions.
const expressions = [
    'put up with', 'puts up with', 'putting up with', 'put off', 'put on', 'put away', 'give up', 'gave up', 'given up', 'giving up',
    'look forward to', 'looking forward to', 'look after', 'look up', 'look out for', 'look into',
    'get along with', 'get rid of', 'got rid of', 'get over', 'get used to', 'run out of', 'ran out of',
    'come up with', 'came up with', 'come across', 'came across', 'take care of', 'took care of',
    'take off', 'took off', 'turn down', 'turn up', 'find out', 'found out', 'figure out', 'work out',
    'break down', 'broke down', 'carry on', 'keep up with', 'catch up with', 'make up for',
    'pick up', 'picked up', 'set up', 'end up', 'ended up', 'deal with', 'call it a day',
    'on the other hand', 'as soon as', 'in spite of', 'by the way', 'out of the blue',
];

const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();
const token = /^[a-z]+(?:['’][a-z]+)?$/i;

export function phraseChoice(selected: string, sentence: string, hints: string[] = []): string | null {
    const word = normalize(selected);
    if (!token.test(word)) return null;
    const line = sentence.trim().replace(/\s+/g, ' ');
    const parts = line.split(new RegExp("([^\\p{L}\\p{N}'’_-]+)", 'u'));
    const positions = parts.map((text, i) => i % 2 === 0 && text.toLowerCase() === word ? i : -1)
        .filter(i => i >= 0);
    if (positions.length !== 1) return null;

    let best = '';
    for (const raw of [...expressions, ...hints]) {
        if (typeof raw !== 'string') continue;
        const words = normalize(raw).split(' ');
        const offset = words.indexOf(word);
        if (offset < 0 || words.length < 2 || words.length > 7 || !words.every(t => token.test(t))) continue;
        const start = positions[0] - offset * 2;
        if (start < 0) continue;
        const surface = parts.slice(start, start + words.length * 2 - 1).join('');
        if (surface.toLowerCase() !== words.join(' ')) continue;
        // Allow initial sentence capitalization, but avoid merging proper names or acronyms.
        if (/[A-Z]/.test(surface.slice(start === 0 ? 1 : 0))) continue;
        if (surface.length > best.length) best = surface;
    }
    return best || null;
}
