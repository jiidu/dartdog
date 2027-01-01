import { h } from './dom.js';

/** A row of buttons of which one is selected. */
export function choiceField({ key, label, choices }, selected, onSelect, className = '') {
  return h(
    'fieldset',
    { class: className },
    h('legend', {}, label),
    h(
      'div',
      { class: 'choices' },
      choices.map((choice) =>
        h(
          'label',
          {},
          h('input', {
            type: 'radio',
            name: key,
            checked: choice.value === selected,
            onchange: () => onSelect(choice.value),
          }),
          h('span', {}, choice.label),
        ),
      ),
    ),
  );
}
