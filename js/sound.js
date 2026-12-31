/** Sound effects made with Web Audio, so there are no sound files to load, and speech. */
import { load, save } from './storage.js';

const SPEECH_LANGUAGE = 'en-GB';
const SILENCE = 0.0001;

/**
 * Every sound is a soft tap, like a finger on wood, so that it does not disturb: short filtered
 * noise and never a note or a beep. A lower `pitch` sounds duller.
 */
const TAPS = {
  hit: { pitch: 420, volume: 1.5, seconds: 0.05, gap: 0 },
  miss: { pitch: 180, volume: 1.5, seconds: 0.07, gap: 0 },
  notRecognised: { pitch: 260, volume: 1.2, seconds: 0.05, gap: 0.22 },
  entry: { pitch: 700, volume: 0.5, seconds: 0.025, gap: 0 },
};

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
  playTaps(TAPS.hit);
}

export function playMiss() {
  playTaps(TAPS.miss);
}

/** The camera did not see a dart, or cannot see the board. */
export function playNotRecognised() {
  playTaps(TAPS.notRecognised, 2);
}

/** For an entry by hand. It has its own setting, apart from the camera sounds. */
export function playTap() {
  playTaps(TAPS.entry, 1, audioContext());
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

function playTaps({ pitch, volume, seconds, gap }, count = 1, audio = activeContext()) {
  if (!audio) {
    return;
  }
  for (let index = 0; index < count; index += 1) {
    const start = audio.currentTime + index * gap;
    const noise = new AudioBufferSourceNode(audio, {
      buffer: noiseBuffer(audio, seconds),
    });
    const wood = new BiquadFilterNode(audio, {
      type: 'bandpass',
      frequency: pitch,
      Q: 1,
    });
    noise.connect(wood).connect(fadingGain(audio, start, seconds, volume));
    noise.start(start);
  }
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
