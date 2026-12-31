import { AUTHOR, VERSION } from '../version.js';
import { h } from './dom.js';

/** The same header on every view, with an optional button at the end. */
export function createHeader(actionButton = null) {
  return h(
    'header',
    { class: 'app-header' },
    h('img', { src: 'icons/logo.svg', alt: '' }),
    h(
      'div',
      {},
      h('h1', {}, 'DartDog'),
      h('p', { class: 'version' }, `v${VERSION} by ${AUTHOR}`),
    ),
    actionButton,
  );
}
