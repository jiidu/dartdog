import { BULL, MISS, SECTORS, pointToHit } from '../board.js';
import { createBoardPicture } from './board-picture.js';
import { h } from './dom.js';

/** Number buttons with double and treble switches that apply to the next number only. */
export function createNumberPad(onHit) {
  let multiplier = 1;
  const switches = [
    { value: 2, label: '2x' },
    { value: 3, label: '3x' },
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
    pad.dataset.multiplier = value;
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
  const pad = h(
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
      specialButton('Miss', MISS),
    ),
  );
  return pad;
}

/** A click on the board scores the point that was clicked. */
export function createBoardInput(onHit) {
  const board = createBoardPicture();
  board.setAttribute('role', 'img');
  board.setAttribute('aria-label', 'Dartboard, tap where the dart hit');
  board.addEventListener('click', (event) => {
    // The corners around the board are not a miss but a tap beside the picture.
    if (event.target === board) {
      return;
    }
    const toBoard = board.getScreenCTM().inverse();
    onHit(
      pointToHit(new DOMPoint(event.clientX, event.clientY).matrixTransform(toBoard)),
    );
  });
  return board;
}
