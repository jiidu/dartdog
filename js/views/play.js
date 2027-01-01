import { dartCall, visitCall } from '../announcer.js';
import { applauseFor } from '../applause.js';
import { MISS, hitLabel, hitValue } from '../board.js';
import {
  fallenDart,
  openQuestions,
  uncertainDart,
  unseenDarts,
} from '../camera-questions.js';
import { confirmEntry } from '../entry-feedback.js';
import {
  DARTS_PER_VISIT,
  addDart,
  correctDart,
  correctableVisit,
  endVisitWithMisses,
  replay,
  undoDart,
} from '../match.js';
import { nicknameOfLastVisit } from '../nicknames.js';
import { createCollector } from '../samples/collector.js';
import { CHECKED_BY } from '../samples/labels.js';
import {
  playApplause,
  playBounce,
  playHit,
  playMiss,
  playNotRecognised,
  say,
} from '../sound.js';
import { keepScreenOn } from '../wake-lock.js';
import { createCelebration } from './celebration.js';
import { createCameraPanel } from './camera-panel.js';
import { h, setChildren } from './dom.js';
import { createHeader } from './header.js';
import { createInputArea } from './input-area.js';
import { createSettingsIcon } from './settings-icon.js';
import { createBoardInput, createNumberPad } from './score-input.js';
import { renderScoreboard } from './scoreboard.js';
import { createSettingsDialog } from './settings-dialog.js';

export function createPlayView({ initialMatch, records, onChange, onRematch, onExit }) {
  let match = initialMatch;
  let correctedDart = null;
  /** The player is entering a dart that the camera did not see. */
  let isAddingDart = false;
  let isCameraOn = false;
  let questions = [];
  /** Indexes in the match of the darts that the camera sees in the board, in its own order. */
  let seenDarts = [];

  const collector = createCollector();
  const celebration = createCelebration();
  const summary = h('div', { class: 'summary' });
  const camera = createCameraPanel({
    onDart(hit, options, sighting) {
      const isMatchOver = replay(match).winner !== null;
      if (isMatchOver) {
        return;
      }
      const position = match.darts.length;
      const question = uncertainDart(position, options);
      seenDarts.push(position);
      questions.push(...(question ? [question] : []));
      collector.add(position, options, sighting);
      update(addDart(match, hit));
      announceDart(hit, question);
    },
    onFallen(index) {
      const [position] = seenDarts.splice(index, 1);
      const visit = correctableVisit(replay(match));
      const hit = visit?.hits[position - visit.firstDart];
      if (!hit) {
        return;
      }
      // A dart must stay in the board until it is pulled out, or it scores nothing.
      questions = questions.filter((question) => question.position !== position);
      questions.push(fallenDart(position, hit));
      collector.settle(position);
      update(correctDart(match, position - visit.firstDart, MISS));
      playBounce();
      say(`${dartCall(hit)} fell out`);
    },
    onTakeout() {
      seenDarts = [];
      // Darts that never reached the board are not seen, so the rest of the visit is misses.
      if (replay(match).visit.hits.length > 0) {
        const seenCount = match.darts.length;
        const ended = endVisitWithMisses(match);
        const unseen = ended.darts.map((_, position) => position).slice(seenCount);
        questions.push(...unseenDarts(unseen));
        update(ended);
        playMiss();
        say(visitCall(replay(match)));
      }
    },
    onBlocked: playNotRecognised,
    onActiveChange(isOn) {
      isCameraOn = isOn;
      inputArea.tabButton('camera').classList.toggle('live', isOn);
    },
    onAddDart: selectForAdding,
    onAligningChange(isAligning) {
      // The alignment fills the screen, so nothing behind it may be reached with a keyboard.
      [header, summary, actions, inputArea.tabs].forEach((element) => {
        element.inert = isAligning;
      });
      // The phone may have been turned while something else was shown.
      if (isAligning) {
        inputArea.force('camera');
      } else {
        render();
      }
    },
  });
  const inputArea = createInputArea([
    { key: 'numbers', label: 'Numbers', element: createNumberPad(enterHit) },
    { key: 'board', label: 'Board', element: createBoardInput(enterHit) },
    { key: 'camera', label: 'Camera', element: camera.element },
  ]);

  /**
   * Only darts seen by the camera make a sound: the players look at the board and not at the
   * screen. An entry by hand gives only a small tick or vibration.
   */
  function announceDart(hit, question) {
    if (hit.sector === 0) {
      playMiss();
    } else {
      playHit();
    }
    const state = replay(match);
    const isVisitOver = state.visit.hits.length === 0;
    const call = question
      ? `${question.options.map(dartCall).join(', or ')}?`
      : dartCall(hit);
    const nickname = isVisitOver && !question ? nicknameOfLastVisit(state) : null;
    const parts = [call, isVisitOver && visitCall(state), nickname?.name];
    say(parts.filter(Boolean).join('. '));
    if (!question) {
      applaud(state, hit);
    }
  }

  function applaud(state, hit) {
    const applause = applauseFor(state, hit);
    if (applause) {
      playApplause(applause);
    }
  }

  const undoButton = actionButton('Undo', () => enter(undoDart(match)));
  const endVisitButton = actionButton('End turn', () => enter(endVisitWithMisses(match)));
  const exitButton = actionButton('End game', () => {
    const isUnfinished = match.darts.length > 0 && replay(match).winner === null;
    if (!isUnfinished || window.confirm('End the unfinished game?')) {
      onExit();
    }
  });
  const actions = h('div', { class: 'actions' }, undoButton, endVisitButton);
  const settings = createSettingsDialog();
  const header = createHeader(
    h(
      'button',
      {
        type: 'button',
        class: 'icon-button',
        'aria-label': 'Settings',
        onclick: settings.open,
      },
      createSettingsIcon(),
    ),
    exitButton,
  );

  function answer(question, hit) {
    questions = questions.filter((other) => other !== question);
    const visit = correctableVisit(replay(match));
    collector.confirm(question.position, CHECKED_BY.question);
    enter(correctDart(match, question.position - visit.firstDart, hit));
  }

  function enterHit(hit) {
    if (correctedDart !== null) {
      const { firstDart } = correctableVisit(replay(match));
      const corrected = firstDart + correctedDart;
      questions = questions.filter(({ position }) => position !== corrected);
      collector.confirm(corrected, CHECKED_BY.correction);
    }
    enter(
      correctedDart === null
        ? addDart(match, hit)
        : correctDart(match, correctedDart, hit),
    );
  }

  /** A change made by hand. */
  function enter(nextMatch) {
    const isForward = nextMatch.darts.length > match.darts.length;
    update(nextMatch);
    confirmEntry();
    const state = replay(match);
    // With the camera the players are at the board, and have to hear that the turn changed.
    if (isCameraOn && isForward && state.visit.hits.length === 0) {
      say(visitCall(state));
      applaud(state, match.darts.at(-1));
    }
  }

  function update(nextMatch) {
    const hasDartsLeft = replay(nextMatch).visit.hits.length > 0;
    const isUndone = nextMatch.darts.length < match.darts.length;
    match = nextMatch;
    collector.follow(match.darts, correctableVisit(replay(match))?.firstDart ?? 0);
    correctedDart = null;
    isAddingDart = false;
    onChange(match);
    render();
    if (hasDartsLeft || isUndone) {
      celebration.clear();
    } else {
      celebration.show(nicknameOfLastVisit(replay(match)), records.brokenBy(match));
    }
  }

  function selectForCorrection(index) {
    correctedDart = correctedDart === index ? null : index;
    isAddingDart = false;
    render();
  }

  function selectForAdding() {
    isAddingDart = !isAddingDart;
    correctedDart = null;
    render();
  }

  function render() {
    const state = replay(match);
    const visit = correctableVisit(state);
    questions = openQuestions(questions, visit);
    setChildren(summary, [
      renderScoreboard(state),
      state.winner === null &&
        renderVisit(state, {
          correctedDart,
          isAddingDart,
          onSelect: selectForCorrection,
          onAdd: selectForAdding,
        }),
    ]);
    inputArea.setNotice(renderNotice(state, visit));
    // The right score cannot be entered with the camera.
    const isEntering = correctedDart !== null || isAddingDart;
    const needsNumbers = isEntering && inputArea.isShown('camera');
    if (needsNumbers || !isEntering) {
      inputArea.force(needsNumbers ? 'numbers' : null);
    }
    inputArea.tabs.hidden = state.winner !== null;
    undoButton.disabled = match.darts.length === 0;
    endVisitButton.disabled = state.winner !== null;
    camera.setVisitOpen(state.visit.hits.length > 0);
  }

  /** The winner or a question of the camera, in the place of the buttons. */
  function renderNotice(state, visit) {
    if (state.winner !== null) {
      return renderWinner(state, onRematch);
    }
    const [question] = questions;
    if (!question || correctedDart !== null || isAddingDart) {
      return null;
    }
    return renderQuestion(question, answer, () =>
      selectForCorrection(question.position - visit.firstDart),
    );
  }

  const letScreenSleep = keepScreenOn();
  render();
  return {
    element: h(
      'main',
      { class: 'view play' },
      header,
      celebration.element,
      summary,
      inputArea.element,
      actions,
      inputArea.tabs,
      settings.element,
    ),
    destroy() {
      camera.stop();
      celebration.clear();
      letScreenSleep();
    },
  };
}

function actionButton(label, onclick) {
  return h('button', { type: 'button', onclick }, label);
}

function renderVisit(state, { correctedDart, isAddingDart, onSelect, onAdd }) {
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
      : h(
          'button',
          {
            type: 'button',
            class: 'dart empty',
            'aria-label': `Add dart ${index + 1}`,
            'aria-pressed': `${isAddingDart && index === visit.hits.length}`,
            onclick: onAdd,
          },
          '+',
        ),
  );
  const gameHint = state.game.hint(player.game, config.options, dartsLeft);
  const addingHint = isAddingDart ? 'Enter the missing dart' : gameHint;
  const hint = correctedDart === null ? addingHint : 'Enter the right score';
  return h(
    'section',
    { class: lastVisit && !isCurrentCorrectable ? 'visit has-last-visit' : 'visit' },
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

function renderQuestion(question, onAnswer, onOther) {
  return h(
    'section',
    { class: 'question', role: 'status' },
    h('p', {}, question.text),
    h(
      'div',
      { class: 'button-row' },
      question.options.map((hit) =>
        h(
          'button',
          { type: 'button', onclick: () => onAnswer(question, hit) },
          hitLabel(hit),
        ),
      ),
      h('button', { type: 'button', onclick: onOther }, 'Other'),
    ),
  );
}

function renderLastVisit(visit, players, correctedDart, onSelect) {
  return h(
    'div',
    { class: 'last-visit' },
    h('span', { class: 'thrower' }, players[visit.player].name),
    h('strong', { class: 'total' }, visit.isBust ? 'Bust' : `${visitTotal(visit)}`),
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
    { class: 'winner', role: 'status' },
    h('img', { src: 'icons/logo.svg', alt: '' }),
    h('h3', {}, `${state.players[state.winner].name} wins!`),
    h('button', { type: 'button', class: 'primary', onclick: onRematch }, 'Play again'),
  );
}
