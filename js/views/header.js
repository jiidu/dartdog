import { AUTHOR, VERSION } from '../version.js';
import { h } from './dom.js';

/** The same header on every view, with the buttons of the view at the end. */
export function createHeader(...actionButtons) {
  return h(
    'header',
    { class: 'app-header' },
    h('img', { src: 'icons/logo.svg', alt: '' }),
    h(
      'div',
      { class: 'app-name' },
      h('h1', {}, 'DartDog'),
      h('p', { class: 'version' }, `v${VERSION} By ${AUTHOR}`),
    ),
    ...actionButtons.filter(Boolean),
  );
}
