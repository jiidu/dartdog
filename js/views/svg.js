const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export function svg(tag, attributes = {}, text = '') {
  const element = document.createElementNS(SVG_NAMESPACE, tag);
  Object.entries(attributes).forEach(([name, value]) =>
    element.setAttribute(name, value),
  );
  element.textContent = text;
  return element;
}
