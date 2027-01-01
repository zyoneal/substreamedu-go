// Original music and effects, synthesized from scratch: no samples, so no licence to clear.
import { CUES, DURATION } from './timeline.mjs';

const RATE = 44100;
const BEAT = 0.5; // 120 bpm, so scene changes fall on the beat
const PROGRESSIONS = [[0, 9, 5, 7], [9, 5, 0, 7], [0, 5, 9, 7], [5, 7, 9, 0]];
const MINOR = new Set([2, 4, 9]);
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export function synthesize(index, wordCount) {
  const out = new Float32Array(RATE * DURATION);
  let seed = index + 1;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823) - 1;
  const add = (at, length, sample) => {
    const start = Math.round(at * RATE);
    for (let i = 0; i < length * RATE && start + i < out.length; i++) out[start + i] += sample(i / RATE);
  };
  const tone = (at, f, length, gain, decay) => add(at, length, (t) => {
    const w = 2 * Math.PI * f * t;
    return gain * Math.min(1, t * 200) * Math.exp(-t * decay) * (Math.sin(w) + 0.4 * Math.sin(2 * w) + 0.15 * Math.sin(3 * w));
  });
  const kick = (at, gain = 0.55) => add(at, 0.25, (t) => gain * Math.exp(-t * 16) * Math.sin(2 * Math.PI * (48 * t + 3.2 * (1 - Math.exp(-t * 30)))));
  const hit = (at, gain, decay) => add(at, 0.2, (t) => gain * Math.exp(-t * decay) * noise());

  const key = 57 + ((index * 5) % 7);
  const progression = PROGRESSIONS[index % PROGRESSIONS.length];
  for (let beat = 0; beat * BEAT < DURATION - 1; beat++) {
    const at = beat * BEAT;
    const thinking = at >= CUES.scenes.quiz + 1 && at < CUES.reveal; // leave room for the countdown
    const root = key + progression[Math.floor(beat / 4) % 4];
    if (!thinking) { kick(at); if (beat % 2) hit(at, 0.13, 28); }
    hit(at + BEAT / 2, 0.045, 70);
    tone(at, hz(root - 24), 0.45, 0.2, 5);
    const third = MINOR.has(progression[Math.floor(beat / 4) % 4]) ? 3 : 4;
    const arpeggio = [0, third, 7, 12];
    for (let step = 0; step < 2; step++) tone(at + step * BEAT / 2, hz(root + arpeggio[(beat * 2 + step) % 4]), 0.4, 0.07, 9);
  }
  for (let i = 0; i < wordCount; i++) { kick(CUES.word(i) + 0.15, 0.7); hit(CUES.word(i) + 0.15, 0.2, 40); }
  for (const at of Object.values(CUES.scenes).slice(1)) add(at - 0.25, 0.3, (t) => 0.1 * (t / 0.3) ** 2 * noise());
  for (let n = 3; n >= 1; n--) tone(CUES.reveal - n, hz(81), 0.15, 0.28, 22);
  [0, 4, 7, 12].forEach((step, i) => tone(CUES.reveal + i * 0.07, hz(key + 12 + step), 0.9, 0.16, 5));
  tone(CUES.saved, hz(key + 24), 0.5, 0.2, 9);
  [0, 4, 7].forEach((step) => tone(DURATION - 1, hz(key + step), 1, 0.14, 3));
  return wav(out);
}

function wav(samples) {
  const peak = samples.reduce((max, x) => Math.max(max, Math.abs(x)), 1);
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + samples.length * 2, 4); buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(RATE, 24); buffer.writeUInt32LE(RATE * 2, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36); buffer.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((x, i) => buffer.writeInt16LE(Math.round((x / peak) * 32000), 44 + i * 2));
  return buffer;
}
