import {
  BULL,
  MISS,
  RADIUS,
  SECTORS,
  SECTOR_ANGLE,
  pointToHit,
  polarToPoint,
} from '../board.js';
import { h } from './dom.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const NUMBER_RADIUS = 195;

/** Number buttons with double and treble switches that apply to the next number only. */
export function createNumberPad(onHit) {
  let multiplier = 1;
  const switches = [
    { value: 2, label: 'Tupla' },
    { value: 3, label: 'Tripla' },
  ].map(({ value, label }) => {
    const toggle = () => setMultiplier(multiplier === value ? 1 : value);
    const button = h(
      'button',
      {
        type: 'button',
        class: `multiplier m${value}`,
        'aria-pressed': 'false',
        onclick: toggle,
      },
      label,
    );
    return { value, button };
  });

  function setMultiplier(value) {
    multiplier = value;
    switches.forEach((item) => {
      item.button.setAttribute('aria-pressed', `${item.value === multiplier}`);
    });
  }

  function enter(hit) {
    setMultiplier(1);
    onHit(hit);
  }

  const specialButton = (label, hit) =>
    h('button', { type: 'button', class: 'special', onclick: () => enter(hit) }, label);

  const numbers = Array.from(SECTORS, (_, index) => index + 1);
  return h(
    'div',
    { class: 'pad' },
    h(
      'div',
      { class: 'pad-row' },
      switches.map(({ button }) => button),
    ),
    h(
      'div',
      { class: 'pad-numbers' },
      numbers.map((sector) =>
        h(
          'button',
          { type: 'button', onclick: () => enter({ sector, multiplier }) },
          `${sector}`,
        ),
      ),
    ),
    h(
      'div',
      { class: 'pad-row' },
      specialButton('Minibull 25', { sector: BULL, multiplier: 1 }),
      specialButton('Bull 50', { sector: BULL, multiplier: 2 }),
      specialButton('Ohi', MISS),
    ),
  );
}

/** Dartboard picture; a click scores the point that was clicked. */
export function createBoardInput(onHit) {
  const size = RADIUS.board;
  const board = svg('svg', {
    viewBox: `${-size} ${-size} ${size * 2} ${size * 2}`,
    class: 'board',
    role: 'img',
    'aria-label': 'Darttaulu, napauta osumakohtaa',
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
  board.addEventListener('click', (event) => {
    const toBoard = board.getScreenCTM().inverse();
    onHit(
      pointToHit(new DOMPoint(event.clientX, event.clientY).matrixTransform(toBoard)),
    );
  });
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
