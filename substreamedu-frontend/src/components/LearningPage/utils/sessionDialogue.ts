const lines: Record<string, [string, string]> = {
    en: ['What happened next?', 'How did your day go?'],
    uk: ['Що сталося далі?', 'Як минув твій день?'],
    ru: ['Что случилось дальше?', 'Как прошёл твой день?'],
    de: ['Was ist dann passiert?', 'Wie war dein Tag?'],
    es: ['¿Qué pasó después?', '¿Qué tal tu día?'],
    pt: ['O que aconteceu depois?', 'Como foi seu dia?'],
    pl: ['Co się stało potem?', 'Jak minął ci dzień?'],
    tr: ['Sonra ne oldu?', 'Günün nasıl geçti?'],
    fr: ["Que s’est-il passé ensuite ?", "Comment s’est passée ta journée ?"],
    it: ['Che cosa è successo dopo?', 'Com’è andata la giornata?'],
    id: ['Apa yang terjadi selanjutnya?', 'Bagaimana harimu?'],
    ar: ['ماذا حدث بعد ذلك؟', 'كيف كان يومك؟'],
    vi: ['Sau đó chuyện gì xảy ra?', 'Hôm nay của bạn thế nào?'],
};

export function openingLine(language: string, context: string) {
    return (lines[language.toLowerCase().split(/[-_]/)[0]] || lines.en)[context.trim() ? 0 : 1];
}

export function repeatsExample(draft: string, examples: string[]) {
    const normalize = (value: string) => value.normalize('NFKC').toLowerCase()
        .replace(new RegExp('[^\\p{L}\\p{N}]', 'gu'), '');
    const answer = normalize(draft);
    return Boolean(answer && examples.some(text => normalize(text) === answer));
}
