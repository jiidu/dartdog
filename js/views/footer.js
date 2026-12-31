import { AUTHOR, SOURCE_URL } from '../version.js';
import { h } from './dom.js';

const LICENSE_URL = 'https://www.gnu.org/licenses/gpl-3.0.html';

/** Legal notices. NOTICE.md requires modified versions to keep the attribution. */
export function createFooter() {
  return h(
    'footer',
    { class: 'note' },
    h('p', {}, h('a', { href: SOURCE_URL }, `DartDog by ${AUTHOR}`), ' © 2026'),
    h(
      'p',
      {},
      'Free software under the ',
      h('a', { href: LICENSE_URL }, 'GNU GPLv3'),
      ', without any warranty.',
    ),
  );
}
