/** Sound effects made with Web Audio, so there are no sound files to load, and speech. */
import { load, save } from './storage.js';

const SPEECH_LANGUAGE = 'en-GB';
const SILENCE = 0.0001;

/**
 * Every effect is soft and made of short filtered noise, never a note or a beep, so that it does not
 * disturb. An effect is one or more taps: `at` is when it starts, and a lower `pitch` sounds duller.
 * With `endPitch` the sound slides, like something flying past.
 */
const EFFECTS = {
  hit: [{ at: 0, pitch: 420, volume: 1.5, seconds: 0.05 }],
  /** Flies past and thuds into the wall. */
  miss: [
    { at: 0, pitch: 1600, endPitch: 500, volume: 0.5, seconds: 0.18 },
    { at: 0.16, pitch: 260, volume: 2.5, seconds: 0.12 },
  ],
  /** Ticks against the wire and rattles to a stop on the floor. */
  bounce: [
    { at: 0, pitch: 2400, volume: 1, seconds: 0.03 },
    { at: 0.24, pitch: 950, volume: 1.2, seconds: 0.05 },
    { at: 0.38, pitch: 900, volume: 0.9, seconds: 0.045 },
    { at: 0.47, pitch: 850, volume: 0.6, seconds: 0.04 },
    { at: 0.53, pitch: 800, volume: 0.4, seconds: 0.035 },
  ],
  notRecognised: [
    { at: 0, pitch: 260, volume: 1.2, seconds: 0.05 },
    { at: 0.22, pitch: 260, volume: 1.2, seconds: 0.05 },
  ],
  entry: [{ at: 0, pitch: 700, volume: 0.5, seconds: 0.025 }],
};

/** Quiet enough for the voice to be heard over it. `cheer` is the volume of the voices. */
const APPLAUSE_SOUNDS = {
  short: { seconds: 1.4, clapsPerSecond: 45, cheer: 0 },
  long: { seconds: 3.2, clapsPerSecond: 90, cheer: 0.12 },
};
const APPLAUSE_VOLUME = 0.5;
const CLAP = { pitch: 1500, seconds: 0.03, fadeSeconds: 0.006, quietest: 0.2 };
const CHEER_PITCH = 850;
/** The crowd needs a moment to start, and then stops little by little. */
const APPLAUSE_RISE_SECONDS = 0.15;

let context = null;
let isMuted = load('muted') === true;

export function areSoundsMuted() {
  return isMuted;
}

export function muteSounds(shouldMute) {
  isMuted = shouldMute;
  save('muted', isMuted);
  if (isMuted) {
    window.speechSynthesis?.cancel();
  }
}

/** The same tap for singles, doubles and trebles; the voice tells which one it was. */
export function playHit() {
  playEffect(EFFECTS.hit);
}

export function playMiss() {
  playEffect(EFFECTS.miss);
}

/** A dart dropped from the board. */
export function playBounce() {
  playEffect(EFFECTS.bounce);
}

/** The camera cannot see the board. */
export function playNotRecognised() {
  playEffect(EFFECTS.notRecognised);
}

/** Clapping, and cheering too when it is long. `length` is one of the keys of APPLAUSE_SOUNDS. */
export function playApplause(length) {
  const audio = activeContext();
  if (!audio) {
    return;
  }
  const { seconds, clapsPerSecond, cheer } = APPLAUSE_SOUNDS[length];
  const claps = clapsBuffer(audio, seconds, clapsPerSecond);
  playCrowd(audio, claps, CLAP.pitch, APPLAUSE_VOLUME);
  if (cheer > 0) {
    playCrowd(audio, noiseBuffer(audio, seconds), CHEER_PITCH, cheer);
  }
}

/** For an entry by hand. It has its own setting, apart from the camera sounds. */
export function playTap() {
  playEffect(EFFECTS.entry, audioContext());
}

/** Replaces what is being said: during fast throwing only the latest matters. */
export function say(text) {
  if (isMuted || !window.speechSynthesis) {
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = SPEECH_LANGUAGE;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

/** Null when muted. */
function activeContext() {
  return isMuted ? null : audioContext();
}

/** Browsers allow sound only after a touch, so the context is made late. */
function audioContext() {
  if (!window.AudioContext) {
    return null;
  }
  context ??= new AudioContext();
  if (context.state === 'suspended') {
    context.resume().catch((error) => console.warn('Sound is blocked', error));
  }
  return context;
}

function playEffect(taps, audio = activeContext()) {
  if (!audio) {
    return;
  }
  for (const { at, pitch, endPitch = pitch, volume, seconds } of taps) {
    const start = audio.currentTime + at;
    const noise = new AudioBufferSourceNode(audio, {
      buffer: noiseBuffer(audio, seconds),
    });
    const wood = new BiquadFilterNode(audio, {
      type: 'bandpass',
      frequency: pitch,
      Q: 1,
    });
    wood.frequency.setValueAtTime(pitch, start);
    wood.frequency.exponentialRampToValueAtTime(endPitch, start + seconds);
    noise.connect(wood).connect(fadingGain(audio, start, seconds, volume));
    noise.start(start);
  }
}

function playCrowd(audio, buffer, pitch, volume) {
  const start = audio.currentTime;
  const source = new AudioBufferSourceNode(audio, { buffer });
  const filter = new BiquadFilterNode(audio, {
    type: 'bandpass',
    frequency: pitch,
    Q: 0.7,
  });
  const gain = new GainNode(audio, { gain: 0 });
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.linearRampToValueAtTime(volume, start + APPLAUSE_RISE_SECONDS);
  gain.gain.linearRampToValueAtTime(0, start + buffer.duration);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(start);
}

/** Many hands: short bursts of noise at random moments, some nearer and louder than others. */
function clapsBuffer(audio, seconds, clapsPerSecond) {
  const { sampleRate } = audio;
  const length = Math.ceil(sampleRate * seconds);
  const buffer = new AudioBuffer({ length, sampleRate });
  const samples = buffer.getChannelData(0);
  const clapLength = Math.ceil(sampleRate * CLAP.seconds);
  for (let clap = 0; clap < seconds * clapsPerSecond; clap += 1) {
    const first = Math.floor(Math.random() * (length - clapLength));
    const loudness = CLAP.quietest + Math.random() * (1 - CLAP.quietest);
    for (let index = 0; index < clapLength; index += 1) {
      const fade = Math.exp(-index / (sampleRate * CLAP.fadeSeconds));
      samples[first + index] += (Math.random() * 2 - 1) * loudness * fade;
    }
  }
  return buffer;
}

function noiseBuffer(audio, seconds) {
  const length = Math.ceil(audio.sampleRate * seconds);
  const buffer = new AudioBuffer({ length, sampleRate: audio.sampleRate });
  const samples = buffer.getChannelData(0);
  samples.forEach((_, index) => {
    samples[index] = Math.random() * 2 - 1;
  });
  return buffer;
}

function fadingGain(audio, start, length, volume) {
  const gain = new GainNode(audio, { gain: volume });
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(SILENCE, start + length);
  gain.connect(audio.destination);
  return gain;
}
