import type { Frame } from './timeline.logic';

export interface SceneSound {
  setOn(on: boolean): void;
  /** Silent while the scene is off screen or the tab is hidden. */
  setAudible(audible: boolean): void;
  follow(frame: Frame): void;
  chime(): void;
  dispose(): void;
}

/** A crowd murmur that clears into a chord when the phrase can be read. Created on the first click only. */
export function createSound(): SceneSound {
  const audio = new AudioContext();
  let on = false;
  let audible = true;
  // The browser may keep the sound off; the scene works without it.
  const update = () => { (on && audible ? audio.resume() : audio.suspend()).catch(() => undefined); };
  const master = audio.createGain();
  master.gain.value = 0;
  master.connect(audio.destination);

  const buffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  let value = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const t = i / audio.sampleRate;
    value += (Math.random() * 2 - 1 - value) * 0.25;
    samples[i] = value * (0.45 + 0.55 * Math.abs(Math.sin(t * Math.PI * 3.5) * Math.sin(t * Math.PI * 1.25)));
  }
  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const band = audio.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.6;
  const murmur = audio.createGain();
  murmur.gain.value = 0;
  noise.connect(band).connect(murmur).connect(master);
  noise.start();

  const chord = audio.createGain();
  chord.gain.value = 0;
  const low = audio.createBiquadFilter();
  low.frequency.value = 900;
  chord.connect(low).connect(master);
  [110, 164.8, 220.6, 277.2, 329.1].forEach((frequency, i) => {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.type = i < 2 ? 'sine' : 'triangle';
    tone.frequency.value = frequency;
    level.gain.value = 0.16 / (1 + i * 0.4);
    tone.connect(level).connect(chord);
    tone.start();
  });

  return {
    setOn(next) {
      on = next;
      update();
      master.gain.setTargetAtTime(next ? 0.5 : 0, audio.currentTime, 0.3);
    },
    setAudible(next) {
      audible = next;
      update();
    },
    follow({ between, erosion }) {
      if (!on) return;
      const now = audio.currentTime;
      const lost = Math.min(1, erosion);
      murmur.gain.setTargetAtTime(0.05 + 0.5 * between + 0.4 * lost, now, 0.12);
      band.frequency.setTargetAtTime(380 + 900 * between, now, 0.15);
      chord.gain.setTargetAtTime(0.35 * (1 - between) * (1 - lost) + 0.08, now, 0.25);
    },
    chime() {
      if (!on) return;
      [659.3, 987.8].forEach((frequency, i) => {
        const tone = audio.createOscillator();
        const level = audio.createGain();
        const start = audio.currentTime + 0.25 + i * 0.09;
        tone.frequency.value = frequency;
        level.gain.setValueAtTime(0, start);
        level.gain.linearRampToValueAtTime(0.18, start + 0.01);
        level.gain.exponentialRampToValueAtTime(0.001, start + 1.2);
        tone.connect(level).connect(master);
        tone.start(start);
        tone.stop(start + 1.3);
      });
    },
    dispose() {
      audio.close().catch(() => { /* Already closed. */ });
    },
  };
}
