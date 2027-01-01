import { BULL } from '../board.js';
import { CRICKET_TARGETS } from '../games/cricket.js';
import { averagePerVisit } from '../match.js';
import { h } from './dom.js';

/** With more players than this the cards are so narrow that the texts have to be short. */
const MAX_WIDE_CARDS = 3;
/** The marks of more players than this are shown in rows, as on a chalkboard. */
const MAX_CRICKET_CARDS = 2;
/** More cards than this are divided into two rows. */
const MAX_CARDS_IN_ROW = 4;

const CRICKET_SYMBOLS = ['·', '/', '✕', 'Ⓧ'];

export function renderScoreboard(state) {
  const count = state.players.length;
  const isCricket = state.game.id === 'cricket';
  const isTable = isCricket && count > MAX_CRICKET_CARDS;
  const isCrowded = count > MAX_CARDS_IN_ROW;
  const layout = isTable ? 'table' : isCrowded ? 'crowded' : '';
  const columns = isCrowded ? Math.ceil(count / 2) : count;
  const isShort = isTable || count > MAX_WIDE_CARDS;
  return h(
    'div',
    {
      class: `scoreboard ${state.game.id} ${layout}`,
      style: `--columns: ${isTable ? 1 : columns}`,
    },
    state.players.map((player, index) => playerCard(state, player, index, isShort)),
  );
}

function playerCard(state, player, index, isShort) {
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
        isPractice
          ? `Target ${player.game.target}`
          : roundsText(state.config, player, isShort),
      ),
      h('span', {}, `${state.game.statLabel} ${average}`),
    ),
  );
}

function roundsText({ legsToWin, setsToWin }, player, isShort) {
  if (isShort) {
    const shortLegs = `L ${player.legs}/${legsToWin}`;
    return setsToWin > 1 ? `S ${player.sets}/${setsToWin} ${shortLegs}` : shortLegs;
  }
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
