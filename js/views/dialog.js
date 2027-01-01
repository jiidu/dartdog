import { h } from './dom.js';

/**
 * A window over the view, for choices that would not fit the view itself. It fills a phone. `Done`
 * is at the top, where the keyboard of a phone does not cover it.
 */
export function createDialog(title, { className = '' } = {}, ...content) {
  const closeButton = h(
    'button',
    { type: 'button', class: 'primary', onclick: () => element.close() },
    'Done',
  );
  const element = h(
    'dialog',
    {
      class: className,
      'aria-label': title,
      // The content covers the whole dialog, so a click on the dialog itself is outside of it.
      onclick: (event) => event.target === element && element.close(),
    },
    h(
      'div',
      { class: 'dialog-content' },
      h('header', { class: 'dialog-header' }, h('h2', {}, title), closeButton),
      ...content.flat(),
    ),
  );
  return { element, open: () => element.showModal() };
}
