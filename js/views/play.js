import { hitLabel, hitValue } from '../board.js';
import {
  DARTS_PER_VISIT,
  addDart,
  correctDart,
  correctableVisit,
  endVisitWithMisses,
  replay,
  undoDart,
} from '../match.js';
import { keepScreenOn } from '../wake-lock.js';
import { createCameraPanel } from './camera-panel.js';
import { h } from './dom.js';
import { createHeader } from './header.js';
import { createBoardInput, createNumberPad } from './score-input.js';
import { renderScoreboard } from './scoreboard.js';

export function createPlayView({ initialMatch, onChange, onRematch, onExit }) {
  let match = initialMatch;
  let correctedDart = null;

  const summary = h('div', { class: 'summary' });
  const camera = createCameraPanel({
    onDart: (hit) => update(addDart(match, hit)),
    onTakeout: () => {
      // Darts that never reached the board are not seen, so the rest of the visit is misses.
      if (replay(match).visit.hits.length > 0) {
        update(endVisitWithMisses(match));
      }
    },
  });

  const undoButton = actionButton('Undo', () => update(undoDart(match)));
  const endVisitButton = actionButton('End turn', () =>
    update(endVisitWithMisses(match)),
  );
  const exitButton = actionButton('End game', () => {
    const isUnfinished = match.darts.length > 0 && replay(match).winner === null;
    if (!isUnfinished || window.confirm('End the unfinished game?')) {
      onExit();
    }
  });

  function enterHit(hit) {
    update(
      correctedDart === null
        ? addDart(match, hit)
        : correctDart(match, correctedDart, hit),
    );
  }

  function update(nextMatch) {
    match = nextMatch;
    correctedDart = null;
    onChange(match);
    render();
  }

  function selectForCorrection(index) {
    correctedDart = correctedDart === index ? null : index;
    render();
  }

  function render() {
    const state = replay(match);
    summary.replaceChildren(
      renderScoreboard(state),
      state.winner === null
        ? renderVisit(state, correctedDart, selectForCorrection)
        : renderWinner(state, onRematch),
    );
    undoButton.disabled = match.darts.length === 0;
    endVisitButton.disabled = state.winner !== null;
    camera.setVisitOpen(state.visit.hits.length > 0);
  }

  const letScreenSleep = keepScreenOn();
  render();
  return {
    element: h(
      'main',
      { class: 'play' },
      createHeader(exitButton),
      summary,
      h(
        'div',
        { class: 'controls' },
        createNumberPad(enterHit),
        h('div', { class: 'pad-row actions' }, undoButton, endVisitButton),
        h(
          'details',
          {},
          h('summary', {}, 'Score on the board'),
          createBoardInput(enterHit),
        ),
        camera.element,
      ),
    ),
    destroy() {
      camera.stop();
      letScreenSleep();
    },
  };
}

function actionButton(label, onclick) {
  return h('button', { type: 'button', onclick }, label);
}

function renderVisit(state, correctedDart, onSelect) {
  const { visit, lastVisit, players, config } = state;
  const player = players[visit.player];
  const dartsLeft = DARTS_PER_VISIT - visit.hits.length;
  const isCurrentCorrectable = correctableVisit(state) === visit;
  const slots = Array.from({ length: DARTS_PER_VISIT }, (_, index) =>
    visit.hits[index]
      ? dartButton(
          visit.hits[index],
          index,
          isCurrentCorrectable && correctedDart,
          onSelect,
        )
      : h('span', { class: 'dart empty' }, '–'),
  );
  const hint =
    correctedDart === null
      ? state.game.hint(player.game, config.options, dartsLeft)
      : 'Enter the right score';
  return h(
    'section',
    { class: 'visit' },
    h(
      'div',
      { class: 'visit-header' },
      h('h3', {}, `${player.name} to throw`),
      h('p', { class: 'hint', role: 'status' }, hint),
    ),
    h(
      'div',
      { class: 'darts' },
      slots,
      h('span', { class: 'total' }, `${visitTotal(visit)}`),
    ),
    lastVisit && !isCurrentCorrectable
      ? renderLastVisit(lastVisit, players, correctedDart, onSelect)
      : h('div', { class: 'last-visit' }),
  );
}

function renderLastVisit(visit, players, correctedDart, onSelect) {
  const result = visit.isBust ? 'bust' : `total ${visitTotal(visit)}`;
  return h(
    'div',
    { class: 'last-visit' },
    h('span', {}, `${players[visit.player].name}, ${result}:`),
    visit.hits.map((hit, index) => dartButton(hit, index, correctedDart, onSelect)),
  );
}

function dartButton(hit, index, correctedDart, onSelect) {
  return h(
    'button',
    {
      type: 'button',
      class: 'dart',
      'aria-label': `Correct ${hitLabel(hit)}`,
      'aria-pressed': `${index === correctedDart}`,
      onclick: () => onSelect(index),
    },
    hitLabel(hit),
  );
}

function visitTotal(visit) {
  return visit.hits.reduce((sum, hit) => sum + hitValue(hit), 0);
}

function renderWinner(state, onRematch) {
  return h(
    'section',
    { class: 'visit winner', role: 'status' },
    h('img', { src: 'icons/logo.svg', alt: '' }),
    h('h3', {}, `${state.players[state.winner].name} wins!`),
    h('button', { type: 'button', class: 'primary', onclick: onRematch }, 'Play again'),
  );
}
