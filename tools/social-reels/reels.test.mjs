import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { synthesize } from './audio.mjs';
import { CUES, DURATION } from './timeline.mjs';

const phrases = JSON.parse(await readFile(new URL('./phrases.json', import.meta.url), 'utf8'));

test('every phrase can be rendered: unique id, quoted in the dialogue, one right answer of three', () => {
  assert.equal(new Set(phrases.map((p) => p.id)).size, phrases.length);
  for (const p of phrases) {
    assert.match(p.id, /^[a-z0-9-]+$/);
    for (const field of ['en', 'uk', 'hook', 'hook2', 'meaning']) assert.ok(p[field], `${p.id}: ${field}`);
    assert.equal(p.dialogue.length, 2, p.id);
    assert.ok(p.dialogue[1].toLowerCase().includes((p.used ?? p.en).toLowerCase()), `${p.id}: the reply must contain the phrase`);
    assert.equal(new Set(p.options).size, 3, p.id);
    assert.ok(p.options[p.correct], `${p.id}: correct`);
    const counted = p.hook.match(/ці (\d) слова/);
    if (counted) assert.equal(p.en.split(' ').length, Number(counted[1]), `${p.id}: word count in the hook`);
  }
});

test('right answers are spread over A, B and C', () => {
  for (const option of [0, 1, 2]) assert.ok(phrases.filter((p) => p.correct === option).length >= phrases.length / 5);
});

test('scenes run in order and the longest phrase lands before its scene ends', () => {
  const starts = [...Object.values(CUES.scenes), DURATION];
  starts.slice(1).forEach((start, i) => assert.ok(start > starts[i]));
  assert.ok(CUES.word(Math.max(...phrases.map((p) => p.en.split(' ').length))) < CUES.scenes.talk);
});

test('the soundtrack is audible, unclipped and as long as the picture', () => {
  const sound = synthesize(3, 4);
  assert.equal(sound.length, 44 + DURATION * 44100 * 2);
  let peak = 0;
  for (let i = 44; i < sound.length; i += 2) peak = Math.max(peak, Math.abs(sound.readInt16LE(i)));
  assert.ok(peak > 10000 && peak <= 32000, `peak ${peak}`);
});
