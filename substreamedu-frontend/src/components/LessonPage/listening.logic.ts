import type { LessonPlan } from '../../services/LessonService';

// Derive ungraded listening practice from verified quotes so edits, print
// and reopened lessons use the same words without a second answer key.
export function listeningTasks(plan: LessonPlan) {
  const seen = new Set<number>();
  const candidates = (plan.vocabulary || []).flatMap((v) => {
    const cue = v.cue_ref;
    const word = v.word.trim();
    if (!cue || !word || !cue.quote || seen.has(cue.cue_index)) return [];
    const start = cue.quote.toLowerCase().indexOf(word.toLowerCase());
    if (start < 0 || cue.quote.toLowerCase().indexOf(word.toLowerCase(), start + 1) >= 0) return [];
    const before = cue.quote.slice(0, start),
      after = cue.quote.slice(start + word.length);
    if (
      /\p{L}$/u.test(before) ||
      /^\p{L}/u.test(after) ||
      ((before + ' ' + after).match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) || []).length < 2
    )
      return [];
    seen.add(cue.cue_index);
    return [
      {
        time: cue.start_sec,
        end: cue.end_sec,
        count: word.split(/\s+/).length,
        prompt: before + '___' + after,
        answer: cue.quote.slice(start, start + word.length),
      },
    ];
  });
  const limit =
    plan.estimated_time_min >= 120
      ? 8
      : plan.estimated_time_min >= 90
        ? 6
        : plan.estimated_time_min >= 45
          ? 3
          : 1;
  if (candidates.length <= limit) return candidates;
  return Array.from(
    { length: limit },
    (_, i) => candidates[Math.round((i * (candidates.length - 1)) / Math.max(1, limit - 1))],
  );
}
