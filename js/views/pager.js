import { h, setChildren } from './dom.js';

/**
 * Shows as many items as fit the space, and buttons for the rest, so that nothing has to be
 * scrolled. `render` makes an element from the items of one page.
 */
export function createPager(render, className = '') {
  let items = [];
  /** Index of the first item of every page up to the one that is shown. */
  let pageStarts = [0];
  let pageEnd = 0;

  const page = h('div', { class: 'pager-page' });
  const position = h('span', { role: 'status' });
  const previousButton = h(
    'button',
    { type: 'button', 'aria-label': 'Previous page', onclick: showPrevious },
    '‹',
  );
  const nextButton = h(
    'button',
    { type: 'button', 'aria-label': 'Next page', onclick: showNext },
    '›',
  );
  const controls = h(
    'div',
    { class: 'pager-controls' },
    previousButton,
    position,
    nextButton,
  );
  const element = h('div', { class: `pager ${className}` }, page, controls);

  function showPrevious() {
    pageStarts.pop();
    fill();
  }

  function showNext() {
    pageStarts.push(pageEnd);
    fill();
  }

  /** Returns whether the items fit. */
  function tryItems(start, end) {
    setChildren(page, [render(items.slice(start, end))]);
    return page.scrollHeight <= page.clientHeight;
  }

  function fill() {
    const start = pageStarts.at(-1);
    controls.hidden = true;
    pageEnd = items.length;
    if (element.clientHeight === 0 || (start === 0 && tryItems(0, items.length))) {
      return;
    }
    controls.hidden = false;
    // At least one item is shown even if it does not fit, or the pages would never end.
    pageEnd = start + 1;
    while (pageEnd < items.length && tryItems(start, pageEnd + 1)) {
      pageEnd += 1;
    }
    tryItems(start, pageEnd);
    position.textContent = `${start + 1}–${pageEnd} of ${items.length}`;
    previousButton.disabled = start === 0;
    nextButton.disabled = pageEnd === items.length;
  }

  function restart() {
    pageStarts = [0];
    fill();
  }

  // Also runs when the pager appears on the page, which is when its size is known.
  new ResizeObserver(restart).observe(element);

  return {
    element,
    setItems(newItems) {
      items = newItems;
      restart();
    },
  };
}
