import { RADIUS, SECTORS, SECTOR_ANGLE, polarToPoint } from '../board.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const NUMBER_RADIUS = 195;

/** Dartboard as an SVG whose coordinates are board millimetres. */
export function createBoardPicture() {
  const size = RADIUS.board;
  const board = svg('svg', {
    viewBox: `${-size} ${-size} ${size * 2} ${size * 2}`,
    class: 'board',
  });
  board.append(svg('circle', { r: size, class: 'surround' }));
  SECTORS.forEach((sector, index) => {
    const isDark = index % 2 === 0;
    const ring = isDark ? 'red' : 'green';
    const single = isDark ? 'dark' : 'light';
    const angle = index * SECTOR_ANGLE;
    board.append(
      wedge(RADIUS.doubleOuter, angle, ring),
      wedge(RADIUS.doubleInner, angle, single),
      wedge(RADIUS.trebleOuter, angle, ring),
      wedge(RADIUS.trebleInner, angle, single),
      sectorNumber(sector, angle),
    );
  });
  board.append(
    svg('circle', { r: RADIUS.outerBull, class: 'green' }),
    svg('circle', { r: RADIUS.innerBull, class: 'red' }),
  );
  return board;
}

function wedge(radius, angle, className) {
  const from = polarToPoint(radius, angle - SECTOR_ANGLE / 2);
  const to = polarToPoint(radius, angle + SECTOR_ANGLE / 2);
  const path = `M0 0 L${from.x} ${from.y} A${radius} ${radius} 0 0 1 ${to.x} ${to.y} Z`;
  return svg('path', { d: path, class: className });
}

function sectorNumber(sector, angle) {
  const { x, y } = polarToPoint(NUMBER_RADIUS, angle);
  const text = svg('text', { x, y });
  text.textContent = sector;
  return text;
}

function svg(tag, attributes) {
  const element = document.createElementNS(SVG_NAMESPACE, tag);
  Object.entries(attributes).forEach(([name, value]) =>
    element.setAttribute(name, value),
  );
  return element;
}
