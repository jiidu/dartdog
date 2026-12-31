/** A small sign that a tap was registered, so that nobody has to check the screen. */
import { playTap } from './sound.js';
import { load, save } from './storage.js';

const VIBRATION_MS = 15;

/** Safari has no vibration, so the setting is not offered there. */
const canVibrate = typeof navigator.vibrate === 'function';

export const FEEDBACK_SETTINGS = [
  { key: 'tapSound', label: 'Tap sound', isAvailable: true },
  { key: 'tapVibration', label: 'Vibration', isAvailable: canVibrate },
].filter(({ isAvailable }) => isAvailable);

/** On until turned off. */
export function isFeedbackOn(key) {
  return load(key) !== false;
}

export function setFeedback(key, isOn) {
  save(key, isOn);
}

export function confirmEntry() {
  if (isFeedbackOn('tapSound')) {
    playTap();
  }
  if (canVibrate && isFeedbackOn('tapVibration')) {
    navigator.vibrate(VIBRATION_MS);
  }
}
