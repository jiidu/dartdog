import { h } from './dom.js';

const SHORT_MS = 2600;
const LONG_MS = 4500;

/**
 * Shows the name of a turn and the broken records over the game for a moment. It does not stop the
 * next entry.
 */
export function createCelebration() {
  const element = h('div', { class: 'celebration', role: 'status' });
  let timer = null;

  function clear() {
    clearTimeout(timer);
    element.replaceChildren();
  }

  /** `nickname` may be null, and `records` empty. */
  function show(nickname, records) {
    clear();
    if (!nickname && records.length === 0) {
      return;
    }
    const isGrand = nickname?.isGrand === true;
    const hasRecord = records.length > 0;
    element.append(
      h(
        'div',
        { class: isGrand ? 'nickname grand' : 'nickname' },
        isGrand && h('img', { src: 'icons/logo.svg', alt: '' }),
        nickname && h('strong', {}, nickname.name),
        nickname && h('span', {}, nickname.meaning),
        hasRecord && h('strong', { class: 'record' }, 'Personal best!'),
        records.map((record) => h('span', {}, record)),
      ),
    );
    timer = setTimeout(clear, isGrand || hasRecord ? LONG_MS : SHORT_MS);
  }

  return { element, show, clear };
}
