import { h } from './dom.js';

/** Buttons that change what is shown in the same place. `tabs` is [{ key, label }]. */
export function createTabs(tabs, selectedKey, onSelect) {
  const buttons = new Map(
    tabs.map(({ key, label }) => [
      key,
      h('button', { type: 'button', onclick: () => onSelect(key) }, label),
    ]),
  );

  function select(selected) {
    buttons.forEach((button, key) =>
      button.setAttribute('aria-pressed', `${key === selected}`),
    );
  }

  select(selectedKey);
  return { element: h('nav', { class: 'tabs' }, ...buttons.values()), buttons, select };
}
