import { BULL } from './board.js';
import { DARTS_PER_VISIT } from './match.js';

/** What to say about one dart. */
export function dartCall({ sector, multiplier }) {
  if (sector === 0) {
    return 'Miss';
  }
  if (sector === BULL) {
    return multiplier === 2 ? 'Bull' : '25';
  }
  return `${['', 'Double ', 'Treble '][multiplier - 1]}${sector}`;
}

/** What to say when a visit has just ended: its result, who is next and what that player needs. */
export function visitCall(state) {
  const { game, config, players, lastVisit, winner, visit } = state;
  const thrower = players[lastVisit.player];
  if (winner !== null) {
    return `Game shot. ${thrower.name} wins the match!`;
  }
  if (lastVisit.isWin) {
    return `Game shot. ${thrower.name} wins the leg.${nextCall(state)}`;
  }
  const result = game.visitCall(lastVisit.before, thrower.game);
  const need = game.needCall(players[visit.player].game, config.options, DARTS_PER_VISIT);
  return `${result}.${nextCall(state, need)}`;
}

/** Who throws next, and what that player needs if that is known. Alone there is no next player. */
function nextCall({ players, visit }, need = null) {
  const { name } = players[visit.player];
  const next = players.length > 1 ? `Next ${name}` : need && name;
  return next ? ` ${[next, need].filter(Boolean).join(', ')}.` : '';
}
