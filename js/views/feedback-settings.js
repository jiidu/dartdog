import {
  FEEDBACK_SETTINGS,
  confirmEntry,
  isFeedbackOn,
  setFeedback,
} from '../entry-feedback.js';
import { h } from './dom.js';
import { createPictureSettings } from './picture-settings.js';

export function createFeedbackSettings() {
  const pictures = createPictureSettings();
  const details = h(
    'details',
    {
      class: 'settings',
      ontoggle: () => details.open && pictures.refresh(),
    },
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
    pictures.element,
  );
  return details;
}
