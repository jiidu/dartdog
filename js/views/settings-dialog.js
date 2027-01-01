import {
  FEEDBACK_SETTINGS,
  confirmEntry,
  isFeedbackOn,
  setFeedback,
} from '../entry-feedback.js';
import { createDialog } from './dialog.js';
import { h } from './dom.js';
import { createPictureSettings } from './picture-settings.js';

export function createSettingsDialog() {
  const pictures = createPictureSettings();
  const switches = FEEDBACK_SETTINGS.map(({ key, label }) => {
    const checkbox = h('input', {
      type: 'checkbox',
      checked: isFeedbackOn(key),
      onchange: () => {
        setFeedback(key, checkbox.checked);
        confirmEntry();
      },
    });
    return h('label', { class: 'switch' }, checkbox, label);
  });
  return createDialog(
    'Settings',
    {},
    switches,
    h(
      'button',
      { type: 'button', onclick: pictures.open },
      'Pictures of difficult darts',
    ),
    pictures.element,
  );
}
