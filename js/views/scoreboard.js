import { BULL } from '../board.js';
import { CRICKET_TARGETS } from '../games/cricket.js';
import { averagePerVisit } from '../match.js';
import { h } from './dom.js';

const CRICKET_SYMBOLS = ['·', '/', '✕', 'Ⓧ'];

export function renderScoreboard(state) {
  return h(
    'div',
    { class: `scoreboard ${state.game.id}` },
    state.players.map((player, index) => playerCard(state, player, index)),
  );
}

function playerCard(state, player, index) {
  const isCurrent = state.winner === null && index === state.current;
  const { isPractice } = state.game;
  const average = averagePerVisit(player).toFixed(1);
  return h(
    'article',
    {
      class: isCurrent ? 'player current' : 'player',
      'aria-current': isCurrent && 'true',
    },
    h('h2', {}, player.name),
    h('p', { class: 'figure' }, state.game.mainFigure(player.game)),
    state.game.id === 'cricket' && cricketMarks(player.game.marks),
    h(
      'p',
      { class: 'details' },
      h(
        'span',
        {},
        isPractice ? `Target ${player.game.target}` : roundsText(state.config, player),
      ),
      h('span', {}, `${state.game.statLabel} ${average}`),
    ),
  );
}

function roundsText({ legsToWin, setsToWin }, player) {
  const legs = `Legs ${player.legs}/${legsToWin}`;
  return setsToWin > 1 ? `Sets ${player.sets}/${setsToWin}, ${legs.toLowerCase()}` : legs;
}

function cricketMarks(marks) {
  return h(
    'dl',
    { class: 'marks' },
    CRICKET_TARGETS.map((target) =>
      h(
        'div',
        {},
        h('dt', {}, target === BULL ? 'B' : `${target}`),
        h(
          'dd',
          { 'aria-label': `${marks[target]} hits` },
          CRICKET_SYMBOLS[marks[target]],
        ),
      ),
    ),
  );
}
