import { readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import React from 'react';
import { render } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { useGapHint, useStudioCopy } from './lessonStudio';
import { useTeacherCopy } from './teacher';

const pages = (folder: string): string => readdirSync(folder, { withFileTypes: true }).map(entry => {
  const path = join(folder, entry.name);
  if (entry.isDirectory()) return pages(path);
  return /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.') ? readFileSync(path, 'utf8') : '';
}).join('\n');

/** Read by a computed name: the state of a class, the templates, the hints of the gaps, the draft. */
const COMPUTED = ['checking', 'checkFailed', 'assigned', 'retry', 'assign', 'results', 'article', 'song', 'speakingClub', 'trailer',
  'additionClue', 'alternativeClue', 'contrastClue', 'causeClue', 'resultClue', 'conditionClue', 'futureClue', 'modalClue',
  'prepositionClue', 'verbClue', 'phraseClue', 'draftSaved', 'draftRestored', 'draftUnavailable'];
/** Written the same way as in English. */
const SAME = ['definition', 'sheetMinutes', 'stop'];

function textsIn(locale: string) {
  let texts = {} as { teacher: Record<string, string>; studio: Record<string, string>; gaps: string[] };
  const Probe = () => {
    texts = { teacher: useTeacherCopy(), studio: useStudioCopy(), gaps: [useGapHint(1), useGapHint(2), useGapHint(5)] };
    return null;
  };
  render(<IntlProvider locale={locale} onError={() => undefined}><Probe /></IntlProvider>);
  return texts;
}

const source = pages(resolve(__dirname, '../components/LessonPage'));
const used = new Set([...COMPUTED, ...Array.from(source.matchAll(/\b(?:t|studio)\.(\w+)/g), match => match[1])]);

it.each(['pl', 'es', 'de', 'pt', 'tr'])('the pages of the lessons are written in %s', locale => {
  const own = textsIn(locale);
  const english = textsIn('en');
  const missing = (['teacher', 'studio'] as const).flatMap(part => Object.keys(english[part])
    .filter(key => used.has(key) && !SAME.includes(key) && own[part][key] === english[part][key]).map(key => `${part}.${key}`));
  expect(used.size).toBeGreaterThan(100);
  expect(missing).toEqual([]);
  expect(own.gaps.filter(text => english.gaps.includes(text))).toEqual([]);
  expect(own.gaps[2]).toContain('5');
});
