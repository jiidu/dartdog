import {
  FEEDBACK_SETTINGS,
  confirmEntry,
  isFeedbackOn,
  setFeedback,
} from '../entry-feedback.js';
import { h } from './dom.js';

export function createFeedbackSettings() {
  return h(
    'details',
    { class: 'settings' },
    h('summary', {}, 'Settings'),
    FEEDBACK_SETTINGS.map(({ key, label }) => {
      const checkbox = h('input', {
        type: 'checkbox',
        checked: isFeedbackOn(key),
        onchange: () => {
          setFeedback(key, checkbox.checked);
          confirmEntry();
        },
      });
      return h('label', {}, checkbox, label);
    }),
  );
}
