import { usableGrammar } from '../../LessonPage/grammar.logic';
import {
  GenerateLessonRequest,
  LessonCueRef,
  LessonPlan,
  LessonService,
} from '../../../services/LessonService';
import { generationSource, timeLabel } from './LessonStudio.logic';

type Lines = NonNullable<GenerateLessonRequest['subtitles']>;
export const sizes = {
  express: { minutes: 15, scenes: 1, words: 3, questions: 2, grammar: 1, discussion: 1, homework: 1 },
  standard: { minutes: 45, scenes: 4, words: 12, questions: 7, grammar: 3, discussion: 3, homework: 1 },
  extended: { minutes: 90, scenes: 10, words: 26, questions: 15, grammar: 6, discussion: 6, homework: 2 },
  pack: { minutes: 120, scenes: 12, words: 30, questions: 20, grammar: 8, discussion: 8, homework: 3 },
};
export type Size = keyof typeof sizes;

export function defaultSize(lines: Lines): Size {
  const span = lines.length ? lines[lines.length - 1].end - lines[0].start : 0;
  if (span < 600 || lines.length < 40) return 'express';
  return span < 3000 ? 'standard' : 'extended';
}

// Partition the dialogue, looking near each boundary for a pause after
// a sentence. For very long chapters take a contiguous window within each.
export function scenesFor(lines: Lines, size: Size) {
  if (!lines.length) return [];
  const count = Math.min(sizes[size].scenes, Math.max(1, Math.floor(lines.length / 20)));
  if (count === 1) return [{ start: 0, lines }];
  const stride = lines.length / count;
  const boundaries = [0];
  for (let i = 1; i < count; i++) {
    const middle = Math.round(i * stride);
    const radius = Math.floor(stride / 5);
    let best = middle,
      score = -Infinity;
    for (let j = middle - radius; j <= middle + radius; j++) {
      const pause = Math.min(8, lines[j].start - lines[j - 1].end);
      const rank = pause + (/[.!?]$/.test(lines[j - 1].text) ? 1 : 0) - Math.abs(j - middle) / radius;
      if (rank > score) {
        score = rank;
        best = j;
      }
    }
    boundaries.push(best);
  }
  boundaries.push(lines.length);
  return boundaries.slice(0, -1).map((lo, i) => {
    const hi = boundaries[i + 1];
    const length = Math.min(90, hi - lo);
    const start = lo + Math.round(((hi - lo - length) * i) / (count - 1));
    return { start, lines: lines.slice(start, start + length) };
  });
}

const key = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
type Part = { plan: LessonPlan; start: number; time: number };

function balanced<T>(parts: Part[], read: (part: Part) => T[], identify: (item: T) => string, cap: number) {
  const buckets = parts.map(read);
  const picked: { item: T; index: number }[] = [];
  const seen = new Set<string>();
  // Take one from each scene before filling remaining slots.
  const order = buckets.map((_, i) => i);
  if (cap < order.length) {
    const spread = Array.from({ length: cap }, (_, i) =>
      Math.round((i * (order.length - 1)) / Math.max(1, cap - 1)),
    );
    order.splice(0, order.length, ...spread, ...order.filter((i) => !spread.includes(i)));
  }
  for (let row = 0; row < Math.max(...buckets.map((b) => b.length)); row++) {
    for (const index of order) {
      const item = buckets[index][row];
      if (!item || picked.length >= cap) continue;
      const id = key(identify(item));
      if (!id || seen.has(id)) continue;
      seen.add(id);
      picked.push({ item, index });
    }
  }
  return picked.sort((a, b) => a.index - b.index).map((p) => p.item);
}

function align<T extends { cue_ref?: LessonCueRef }>(items: T[], start: number) {
  return (items || []).map((item) =>
    item.cue_ref
      ? {
          ...item,
          cue_ref: { ...item.cue_ref, cue_index: start + item.cue_ref.cue_index },
        }
      : item,
  );
}

const practice: Record<string, string> = {
  A1: 'Ask who or what. Gap a common action verb. Role-play a greeting or request.',
  A2: 'Ask about a simple sequence. Gap a past form or time phrase. Role-play making plans.',
  B1: 'Ask why a choice was made. Gap a cause or sequence linker. Explain a choice with a reason.',
  B2: 'Link two clues to test cause or contrast. Gap a conditional, modal or contrast marker. Debate alternatives using evidence from the dialogue.',
  C1: 'Infer stance from wording. Gap a hedge or reduced clause. Defend competing interpretations with evidence.',
  C2: 'Explore ambiguity or subtext. Gap a subtle shift in modality or register. Debate how a reformulation changes intent.',
};

function nextGrade(level: string) {
  const grades = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  return grades.slice(1)[grades.indexOf(level)];
}

function selectVocabulary(parts: Part[], level: string, cap: number) {
  const id = (v: LessonPlan['vocabulary'][number]) =>
    v.word.replace(/\s+(?:how|that|to)$/i, (word) => (/\s/.test(v.word.slice(0, -word.length)) ? '' : word));
  const select = (grade: string, limit: number, excluded = new Set<string>()) =>
    balanced(
      parts,
      (p) =>
        align(p.plan.vocabulary, p.start).filter(
          (v) => v.cefr?.trim().toUpperCase() === grade && !excluded.has(key(id(v))),
        ),
      id,
      limit,
    );
  const core = select(level, cap);
  const next = nextGrade(level);
  // One stretch phrase per four core phrases, rounded for short lists.
  const limit = Math.min(Math.round(cap / 5), Math.round(core.length / 4));
  const stretch = next && limit ? select(next, limit, new Set(core.map((v) => key(id(v))))) : [];
  return [...core.slice(0, cap - stretch.length), ...stretch].sort(
    (a, b) => a.timestamp_sec - b.timestamp_sec,
  );
}

function spareScenes(source: Lines, scenes: ReturnType<typeof scenesFor>) {
  const gaps = scenes.map((scene, i) => {
    const start = i ? scenes[i - 1].start + scenes[i - 1].lines.length : 0;
    return { start, length: scene.start - start };
  });
  return gaps
    .filter((g) => g.length >= 20)
    .sort((a, b) => b.length - a.length)
    .slice(0, 2)
    .map(({ start, length }) => ({ start, lines: source.slice(start, start + Math.min(length, 90)) }));
}

function merge(parts: Part[], size: Size, title: string, level: string): LessonPlan {
  const caps = sizes[size];
  const vocabulary = selectVocabulary(parts, level, caps.words);
  const questions = balanced(
    parts,
    (p) => align(p.plan.comprehension_questions, p.start),
    (q) => q.question,
    caps.questions,
  );
  // Cover distinct constructions first. A different usage of the same pattern
  // is still useful if the material offers fewer constructions than requested.
  const examplesByScene = (p: Part) => align(p.plan.grammar_focus, p.start);
  const pattern = (g: LessonPlan['grammar_focus'][number]) => g.pattern.replace(/\s*\(e\.g\..*$/i, '');
  const grammar = balanced(parts, examplesByScene, pattern, caps.grammar);
  const gaps = new Set(grammar.map((g) => key(g.exercise_answer)));
  for (const example of balanced(parts, examplesByScene, (g) => g.exercise_gap_fill, parts.length)) {
    if (grammar.length >= caps.grammar) break;
    if (gaps.has(key(example.exercise_answer))) continue;
    gaps.add(key(example.exercise_answer));
    grammar.push(example);
  }
  grammar.sort((a, b) => (a.cue_ref?.start_sec ?? 0) - (b.cue_ref?.start_sec ?? 0));
  const discussion = balanced(
    parts,
    (p) => (p.plan.speaking_prompts || []).map((text) => ({ text, time: p.time })),
    (prompt) => prompt.text,
    caps.discussion,
  );
  const tasks = balanced(
    parts,
    (p) => [p.plan.homework_idea],
    (task) => task,
    caps.homework,
  );
  const phrases = vocabulary.filter((v) => v.word.trim()).map((v) => v.word);
  const examples = Array.from(
    new Set([phrases[0], phrases[Math.floor(phrases.length / 2)], phrases[phrases.length - 1]]),
  );
  const missing = [
    !vocabulary.length && 'vocabulary',
    !questions.length && 'comprehension_questions',
    !grammar.length && 'grammar_focus',
  ].filter((s): s is string => !!s);
  return {
    title,
    level,
    estimated_time_min: caps.minutes,
    summary: phrases.length
      ? 'Before watching, predict how these expressions might be connected: ' +
        examples.join(' · ') +
        '. As you watch, note who uses each one and why. Afterwards, compare your predictions with the dialogue.'
      : parts[0].plan.summary,
    vocabulary,
    comprehension_questions: questions,
    grammar_focus: grammar,
    speaking_prompts: discussion.map((p) => timeLabel(p.time) + ' · ' + p.text),
    homework_idea: tasks.map((task, i) => (tasks.length > 1 ? i + 1 + '. ' + task : task)).join('\n'),
    draft_status: {
      provider_used: parts.every((p) => p.plan.draft_status?.provider_used === 'transcript_fallback')
        ? 'transcript_fallback'
        : 'ai',
      grounded_quote_count: [...vocabulary, ...questions, ...grammar].filter((item) => item.cue_ref).length,
      dropped_unverified: parts.reduce((sum, p) => sum + (p.plan.draft_status?.dropped_unverified || 0), 0),
      is_partial: !!missing.length,
      incomplete_sections: missing,
    },
  };
}

export async function buildPack(
  request: GenerateLessonRequest & { subtitles: Lines },
  size: Size,
  signal: AbortSignal,
  progress: (done: number, total: number) => void,
) {
  const source = generationSource(request.subtitles);
  const scenes = scenesFor(source, size);
  const parts: Part[] = [];
  const level = request.target_level;
  const higher = nextGrade(level);
  const focus = [
    request.custom_focus,
    'Select reusable ' +
      level +
      ' expressions only' +
      (higher ? ', with up to one ' + higher + ' expression' : '') +
      '. Estimate each CEFR independently. Omit unsuitable phrases. Keep verb particles and prepositions. Define in context with a short example.',
    practice[level],
    'For grammar choose a complete sentence with at least three meaningful words outside the gap. Avoid hesitations and interrupted dialogue. Describe the function in the pattern without revealing the answer.',
    'Use only constructions and details supported by this exchange.',
  ]
    .filter(Boolean)
    .join(' ');
  let stopped = false;
  let next = 0,
    done = 0;
  progress(0, scenes.length);
  async function worker() {
    while (!stopped && next < scenes.length && !signal.aborted) {
      const scene = scenes[next++];
      try {
        const plan = await LessonService.generateLesson(
          {
            ...request,
            subtitles: scene.lines,
            custom_focus: focus,
          },
          signal,
        );
        if (
          plan &&
          (plan.vocabulary?.length || plan.comprehension_questions?.length || plan.grammar_focus?.length)
        ) {
          parts.push({
            plan: { ...plan, grammar_focus: (plan.grammar_focus || []).filter(usableGrammar) },
            start: scene.start,
            time: scene.lines[0].start,
          });
        }
      } catch (error) {
        if (scenes.length === 1) throw error;
        // A throttled or denied request applies to the entire queue.
        const status = (error as { response?: { status?: number } })?.response?.status;
        if (status && [401, 403, 429].includes(status)) stopped = true;
      }
      if (!signal.aborted) progress(++done, scenes.length);
    }
  }
  await Promise.all([worker(), worker()]);
  if (signal.aborted) throw new Error('Cancelled');
  if (!parts.length) throw new Error('No scenes');
  const cap = sizes[size].words;
  if (
    !stopped &&
    scenes.length > 1 &&
    parts.length === scenes.length &&
    parts.every((p) => p.plan.draft_status?.provider_used !== 'transcript_fallback') &&
    selectVocabulary(parts, level, cap).length < cap
  ) {
    for (const scene of spareScenes(source, scenes)) {
      scenes.push(scene);
      progress(done, scenes.length);
      await worker();
      if (signal.aborted) throw new Error('Cancelled');
      if (stopped || selectVocabulary(parts, level, cap).length >= cap) break;
    }
  }
  parts.sort((a, b) => a.start - b.start);
  const plan =
    scenes.length === 1
      ? { ...parts[0].plan, level, vocabulary: selectVocabulary(parts, level, cap), estimated_time_min: 15 }
      : merge(parts, size, request.title, level);
  if (scenes.length === 1 && plan.draft_status) {
    const status = plan.draft_status;
    const missing = new Set(status.incomplete_sections);
    if (!plan.vocabulary.length) missing.add('vocabulary');
    if (!plan.grammar_focus.length) missing.add('grammar_focus');
    plan.draft_status = {
      ...status,
      is_partial: status.is_partial || !!missing.size,
      incomplete_sections: Array.from(missing),
      grounded_quote_count: [
        ...plan.vocabulary,
        ...plan.comprehension_questions,
        ...plan.grammar_focus,
      ].filter((v) => v.cue_ref).length,
    };
  }
  return {
    plan,
    source,
    missed: scenes.length - parts.length,
    total: scenes.length,
    fallback: parts.filter((p) => p.plan.draft_status?.provider_used === 'transcript_fallback').length,
  };
}
