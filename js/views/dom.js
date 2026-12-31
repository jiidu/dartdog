/**
 * Creates an element. Text is always added as text nodes, so player names cannot inject HTML.
 * Attributes starting with "on" are event listeners; false and null attributes are left out.
 */
export function h(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith('on')) {
      element.addEventListener(name.slice(2), value);
    } else if (value !== false && value !== null && value !== undefined) {
      element.setAttribute(name, value === true ? '' : value);
    }
  }
  setChildren(element, children);
  return element;
}

/** Emoji beside a text, never instead of it. Screen readers skip the emoji. */
export function withIcon(icon, text) {
  return [h('span', { class: 'icon', 'aria-hidden': 'true' }, icon), text];
}

/** Replaces the content. False, null and empty children are left out, so they can be conditional. */
export function setChildren(element, children) {
  element.replaceChildren(...children.flat().filter(Boolean));
}
