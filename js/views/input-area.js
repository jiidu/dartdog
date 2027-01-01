import { h, setChildren } from './dom.js';
import { createTabs } from './tabs.js';

/**
 * Different ways to score in the same place, one at a time. `panels` is [{ key, label, element }].
 * The hidden ones stay on the page, because a phone may stop the video of a camera that is removed
 * from it.
 */
export function createInputArea(panels) {
  let chosenKey = panels[0].key;
  let forcedKey = null;

  const notice = h('div', { class: 'notice', hidden: true });
  const tabs = createTabs(panels, chosenKey, (key) => {
    chosenKey = key;
    forcedKey = null;
    update();
  });
  const element = h(
    'div',
    { class: 'input-area' },
    panels.map((panel) => h('div', { class: 'input-panel' }, panel.element)),
    notice,
  );

  function update() {
    const shownKey = forcedKey ?? chosenKey;
    element.dataset.shown = shownKey;
    tabs.select(shownKey);
    panels.forEach((panel) => {
      panel.element.parentElement.inert = panel.key !== shownKey;
    });
  }

  update();
  return {
    element,
    tabs: tabs.element,
    tabButton: (key) => tabs.buttons.get(key),
    isShown: (key) => element.dataset.shown === key,
    /** Shows a panel for the moment; null goes back to the one that the player chose. */
    force(key) {
      forcedKey = key;
      update();
    },
    /** Something that has to be noticed first, over the panels. Null removes it. */
    setNotice(content) {
      notice.hidden = content === null;
      setChildren(notice, [content]);
    },
  };
}
