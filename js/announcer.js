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

/** What to say when a visit has just ended: its result, and what the next player needs. */
export function visitCall(state) {
  const { game, config, players, lastVisit, winner, visit } = state;
  const thrower = players[lastVisit.player];
  if (winner !== null) {
    return `Game shot. ${thrower.name} wins the match!`;
  }
  if (lastVisit.isWin) {
    return `Game shot. ${thrower.name} wins the leg.`;
  }
  const result = game.visitCall(lastVisit.before, thrower.game);
  const next = players[visit.player];
  const need = game.needCall(next.game, config.options, DARTS_PER_VISIT);
  return need ? `${result}. ${next.name}, ${need}.` : result;
}
