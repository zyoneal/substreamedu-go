import type { GenerateLessonRequest, LessonQuestion } from '../../../services/LessonService';

type Cue = NonNullable<GenerateLessonRequest['subtitles']>[number];

export function lessonLines(cues: Cue[]) {
  const lines: Cue[] = [];
  for (const cue of cues) {
    if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < 0 || cue.end < cue.start) continue;
    const text = cue.text?.replace(/<[^>]*>|\[[^\]]*\]|♪/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text || !/\p{L}/u.test(text)) continue;
    const last = lines[lines.length - 1];
    if (last?.text === text && cue.start <= last.end + 1) {
      last.end = Math.max(last.end, cue.end);
      continue;
    }
    lines.push({start: cue.start, end: cue.end, text});
  }

  return lines;
}

export { formatTimestampSec as timeLabel } from '../../../utils/videoTimestampUtils';

function parseTime(input: string) {
  const time = input.trim();
  if (!/^(?:\d+|\d+:[0-5]\d|\d+:[0-5]\d:[0-5]\d)$/.test(time)) return NaN;
  return time.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export function selectRange(lines: Cue[], limit: number, from: string, to: string) {
  const start = parseTime(from);
  const end = parseTime(to);
  if (!Number.isFinite(start + end)) return { error: 'timeFormat' } as const;
  if (start >= end) return { error: 'timeOrder' } as const;
  if (end > limit) return { error: 'timeLimit' } as const;
  const clip = lines.filter(c => c.start < end && c.end > start)
    .map(c => ({ ...c, start: Math.max(c.start, start), end: Math.min(c.end, end) }));
  return clip.length ? { clip } : { error: 'timeEmpty' } as const;
}

// Generation accepts the whole track. Review and publication share a 90-cue
// budget. Keep the evidence first, then its context and coverage of the range.
export function reviewContext(lines: Cue[], questions: LessonQuestion[]) {
  if (lines.length <= 90) return lines;
  const indices = new Set<number>();
  const add = (i: number) => {
    if (indices.size < 90 && lines[i]) indices.add(i);
  };
  const anchors = questions.flatMap(q => q.cue_ref ? [q.cue_ref.cue_index] : []);
  anchors.forEach(add);
  for (let offset = 1; offset <= 4; offset++) {
    anchors.forEach(i => { add(i - offset); add(i + offset); });
  }
  const remaining = 90 - indices.size;
  for (let i = 0; i < remaining; i++) {
    add(Math.round(i * (lines.length - 1) / Math.max(1, remaining - 1)));
  }
  return Array.from(indices).sort((a, b) => a - b).map(i => lines[i]);
}

// Reserve space for the rest of the JSON request under the 1 MiB gateway cap.
// Keep absolute times and both ends even when the transcript needs thinning.
export function generationSource(lines: Cue[]) {
  let result = lines;
  while (result.length > 2 && new Blob([JSON.stringify(result)]).size > 960 * 1024) {
    const count = Math.ceil(result.length / 2);
    result = Array.from({ length: count }, (_, i) =>
      lines[Math.round(i * (lines.length - 1) / (count - 1))]);
  }
  return result;
}
