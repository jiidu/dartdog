/** Files that take the statistics out of the browser. */
import { gameTitle, getGame } from '../games/index.js';
import { averagePerVisit, replay } from '../match.js';
import { pack } from './history.js';

const FORMAT_VERSION = 1;
const CSV_COLUMNS = ['Date', 'Game', 'Player', 'Darts', 'Average per turn', 'Result'];

/** Everything, dart by dart, so that no figure is lost. */
export function toJson(history) {
  const content = {
    app: 'DartDog',
    formatVersion: FORMAT_VERSION,
    matches: history.map(pack),
  };
  return JSON.stringify(content, null, 2);
}

/** One row for each player of each match, for a spreadsheet. */
export function toCsv(history) {
  const rows = history.flatMap((match) => {
    const { players, winner } = replay(match);
    return players.map((player, index) => [
      match.startedAt,
      gameTitle(getGame(match.config.gameId), match.config.options),
      player.name,
      player.dartsThrown,
      averagePerVisit(player).toFixed(2),
      resultOf(winner, index),
    ]);
  });
  return [CSV_COLUMNS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

function resultOf(winner, index) {
  if (winner === null) {
    return 'Unfinished';
  }
  return winner === index ? 'Won' : 'Lost';
}

/** A name that starts like a formula would be run by a spreadsheet, so it is marked as text. */
function csvCell(value) {
  const text = `${value}`;
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
