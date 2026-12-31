import { dartCall, visitCall } from '../announcer.js';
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
import {
  areSoundsMuted,
  muteSounds,
  playHit,
  playMiss,
  playNotRecognised,
  say,
} from '../sound.js';
import { keepScreenOn } from '../wake-lock.js';
import { createCameraPanel } from './camera-panel.js';
import { h, setChildren, withIcon } from './dom.js';
import { createHeader } from './header.js';
import { createBoardInput, createNumberPad } from './score-input.js';
import { renderScoreboard } from './scoreboard.js';

export function createPlayView({ initialMatch, onChange, onRematch, onExit }) {
  let match = initialMatch;
  let correctedDart = null;

  const summary = h('div', { class: 'summary' });
  const camera = createCameraPanel({
    onDart(hit) {
      throwDart(hit);
      // The players look at the board, not at the screen, so tell what the camera saw.
      if (replay(match).visit.hits.length > 0) {
        say(dartCall(hit));
      }
    },
    onTakeout() {
      // Darts that never reached the board are not seen, so the rest of the visit is misses.
      if (replay(match).visit.hits.length > 0) {
        playNotRecognised();
        endVisit();
      }
    },
    onBlocked: playNotRecognised,
  });

  const undoButton = actionButton(withIcon('↩️', 'Undo'), () => update(undoDart(match)));
  const endVisitButton = actionButton(withIcon('⏭️', 'End turn'), endVisit);
  const soundButton = actionButton('', () => {
    muteSounds(!areSoundsMuted());
    renderSoundButton();
  });
  const exitButton = actionButton('End game', () => {
    const isUnfinished = match.darts.length > 0 && replay(match).winner === null;
    if (!isUnfinished || window.confirm('End the unfinished game?')) {
      onExit();
    }
  });

  function enterHit(hit) {
    if (correctedDart === null) {
      throwDart(hit);
    } else {
      update(correctDart(match, correctedDart, hit));
    }
  }

  function throwDart(hit) {
    if (replay(match).winner !== null) {
      return;
    }
    if (hit.sector === 0) {
      playMiss();
    } else {
      playHit(hit);
    }
    update(addDart(match, hit));
    announceFinishedVisit();
  }

  function endVisit() {
    update(endVisitWithMisses(match));
    announceFinishedVisit();
  }

  function announceFinishedVisit() {
    const state = replay(match);
    if (state.visit.hits.length === 0) {
      say(visitCall(state));
    }
  }

  function renderSoundButton() {
    const label = areSoundsMuted()
      ? withIcon('🔇', 'Sound off')
      : withIcon('🔊', 'Sound on');
    setChildren(soundButton, label);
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
  renderSoundButton();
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
        h('div', { class: 'pad-row actions' }, undoButton, endVisitButton, soundButton),
        h(
          'details',
          {},
          h('summary', {}, withIcon('👆', 'Score on the board')),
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
    h('h3', {}, withIcon('🏆', `${state.players[state.winner].name} wins!`)),
    h('button', { type: 'button', class: 'primary', onclick: onRematch }, 'Play again'),
  );
}
