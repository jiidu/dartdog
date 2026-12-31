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
  element.append(
    ...children
      .flat()
      .filter((child) => child !== null && child !== false && child !== ''),
  );
  return element;
}
