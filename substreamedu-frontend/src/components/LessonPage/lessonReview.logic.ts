import type { LessonPlan } from '../../services/LessonService';

export function lessonEvidence(plan: LessonPlan) {
    const quotes = [
        ...(plan.comprehension_questions ?? []),
        ...(plan.vocabulary ?? []),
        ...(plan.grammar_focus ?? []),
    ].flatMap(item => item.cue_ref ? [item.cue_ref] : []);
    return Array.from(new Map(quotes.sort((a, b) => a.start_sec - b.start_sec)
        .map(cue => [cue.cue_index, cue.quote])).values()).join('\n');
}

export function reviewLines(text: string) {
    const lines = text.replace(/([.!?])\s+/g, '$1\n').split(/\n+/).map(line => line.trim()).filter(Boolean);
    const size = Math.ceil(lines.length / 90);
    const cues = [];
    for (let i = 0; i < lines.length; i += size) {
        cues.push({ start: 0, end: 0, text: lines.slice(i, i + size).join(' ') });
    }
    return cues;
}
