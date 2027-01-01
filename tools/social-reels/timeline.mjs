// Seconds. The picture (scene.html) and the sound (audio.mjs) read the same cues.
export const DURATION = 21;
export const FPS = 30;
const scenes = { hook: 0, talk: 4, quiz: 8, answer: 13, save: 16, end: 19 };
export const CUES = {
  scenes,
  word: (i) => 0.5 + i * 0.25,
  hookSub: 0.1,
  lineB: scenes.talk + 1.5,
  mark: scenes.talk + 2.5,
  reveal: scenes.answer - 1,
  select: scenes.save + 0.5,
  saved: scenes.save + 2,
};
// Background and text color per scene, rotated so neighbouring reels differ in the feed.
export const PALETTES = [
  { hook: ['yellow'], talk: ['red', 'light'], quiz: ['blue', 'light'], answer: ['green', 'light'], save: ['pink'], end: ['yellow'] },
  { hook: ['blue', 'light'], talk: ['green', 'light'], quiz: ['red', 'light'], answer: ['yellow'], save: ['violet'], end: ['yellow'] },
  { hook: ['pink'], talk: ['blue', 'light'], quiz: ['green', 'light'], answer: ['red', 'light'], save: ['yellow'], end: ['yellow'] },
  { hook: ['red', 'light'], talk: ['yellow'], quiz: ['violet'], answer: ['blue', 'light'], save: ['pink'], end: ['yellow'] },
];
