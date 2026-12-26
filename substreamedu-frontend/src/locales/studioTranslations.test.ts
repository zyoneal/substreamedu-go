import { readFileSync } from 'fs';
import { resolve } from 'path';
import { STUDIO_TEXTS, TEACHER_TEXTS } from './studioTranslations';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');
const studio = read('components/VideoPage/components/LessonStudioModal.tsx');
const checks = read('components/VideoPage/components/LessonStudioChecks.tsx');
const editor = read('components/LessonPage/QuestionEditor.tsx');
const used = (name: string, ...sources: string[]) =>
  Array.from(new Set(sources.flatMap(source => Array.from(source.matchAll(new RegExp(`\\b${name}\\.(\\w+)`, 'g')), match => match[1]))));
/** Read by a computed name: sizes, tabs, range errors, answers of the check. */
const COMPUTED = ['express', 'standard', 'extended', 'pack', 'overview', 'vocabulary', 'comprehension_questions', 'grammar_focus',
  'listening', 'speaking', 'timeFormat', 'timeOrder', 'timeLimit', 'timeEmpty', 'verified', 'mismatch', 'unsupported', 'ambiguous',
  'unavailable', 'unchanged'];

it.each(['pl', 'es', 'de', 'pt', 'tr'])('the lesson window has every text in %s', locale => {
  const missing = (texts: Record<string, string> | undefined, keys: string[]) => keys.filter(key => !texts?.[key]);
  const labels = used('t', studio, checks);
  expect(labels.length).toBeGreaterThan(50);
  expect(missing(STUDIO_TEXTS[locale], [...labels, ...COMPUTED])).toEqual([]);
  expect(missing(TEACHER_TEXTS[locale], [...used('labels', studio), ...used('t', editor)])).toEqual([]);
  expect(STUDIO_TEXTS[locale]?.reviewBlocked).toContain('{numbers}');
});
