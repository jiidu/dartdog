/** Sound effects made with Web Audio, so there are no sound files to load, and speech. */
import { load, save } from './storage.js';

const SPEECH_LANGUAGE = 'en-GB';
const SILENCE = 0.0001;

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

/** The thud of a dart; a bright note on top for trebles, doubles and the bull. */
export function playHit({ multiplier }) {
  playThud();
  if (multiplier > 1) {
    playNote({
      frequency: multiplier === 3 ? 1320 : 990,
      delay: 0.05,
      length: 0.35,
      volume: 0.12,
    });
  }
}

export function playMiss() {
  playNote({ frequency: 330, delay: 0, length: 0.16, volume: 0.15 });
  playNote({ frequency: 247, delay: 0.14, length: 0.28, volume: 0.15 });
}

/** The camera did not see a dart, or cannot see the board. */
export function playNotRecognised() {
  playNote({ frequency: 620, delay: 0, length: 0.09, volume: 0.15 });
  playNote({ frequency: 620, delay: 0.16, length: 0.09, volume: 0.15 });
}

/** A quiet tick for an entry by hand. It has its own setting, apart from the camera sounds. */
export function playTap() {
  playNote({ frequency: 1100, delay: 0, length: 0.04, volume: 0.08 }, audioContext());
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

function playNote({ frequency, delay, length, volume }, audio = activeContext()) {
  if (!audio) {
    return;
  }
  const start = audio.currentTime + delay;
  const oscillator = new OscillatorNode(audio, { type: 'triangle', frequency });
  oscillator.connect(fadingGain(audio, start, length, volume));
  oscillator.start(start);
  oscillator.stop(start + length);
}

/** A falling low tone for the board and a short burst of noise for the point going in. */
function playThud() {
  const audio = activeContext();
  if (!audio) {
    return;
  }
  const BODY_SECONDS = 0.14;
  const POINT_SECONDS = 0.04;
  const start = audio.currentTime;

  const body = new OscillatorNode(audio, { type: 'sine', frequency: 170 });
  body.frequency.exponentialRampToValueAtTime(55, start + BODY_SECONDS);
  body.connect(fadingGain(audio, start, BODY_SECONDS, 0.8));
  body.start(start);
  body.stop(start + BODY_SECONDS);

  const length = Math.ceil(audio.sampleRate * POINT_SECONDS);
  const buffer = new AudioBuffer({ length, sampleRate: audio.sampleRate });
  const samples = buffer.getChannelData(0);
  samples.forEach((_, i) => {
    samples[i] = Math.random() * 2 - 1;
  });
  const point = new AudioBufferSourceNode(audio, { buffer });
  const filter = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 2200 });
  point.connect(filter).connect(fadingGain(audio, start, POINT_SECONDS, 0.35));
  point.start(start);
}

function fadingGain(audio, start, length, volume) {
  const gain = new GainNode(audio, { gain: volume });
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(SILENCE, start + length);
  gain.connect(audio.destination);
  return gain;
}
