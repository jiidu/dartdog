/** Notices when a player beats their own best in X01. */
import { replay } from '../match.js';
import { playerStats } from './player-stats.js';

/** In the first turns of a new player almost everything would be a record. */
const MIN_VISITS = 10;
const NO_RECORDS = { visits: 0, turn: 0, checkout: 0, leg: Infinity };

/** `history` has the earlier matches. The figures are kept, because they are slow to calculate. */
export function createRecordKeeper(history) {
  const known = new Map();

  function earlierRecords(name, startScore) {
    const key = `${startScore} ${name}`;
    if (!known.has(key)) {
      known.set(key, recordsIn(history, name, startScore));
    }
    return known.get(key);
  }

  return {
    /** Texts about the records that the last finished visit of the match broke. */
    brokenBy(match) {
      const { lastVisit, players } = replay(match);
      if (match.config.gameId !== 'x01' || !lastVisit) {
        return [];
      }
      const { name } = players[lastVisit.player];
      const { startScore } = match.config.options;
      const matchBefore = { ...match, darts: match.darts.slice(0, lastVisit.firstDart) };
      const before = combine(
        earlierRecords(name, startScore),
        recordsIn([matchBefore], name, startScore),
      );
      return before.visits < MIN_VISITS
        ? []
        : describe(before, recordsIn([match], name, startScore));
    },
  };
}

function recordsIn(matches, name, startScore) {
  const stats = playerStats(matches, name).find(({ game }) => game.id === 'x01');
  if (!stats) {
    return NO_RECORDS;
  }
  const { visits, highestVisit, highestCheckout, bestLegs } = stats.x01;
  return {
    visits,
    turn: highestVisit,
    checkout: highestCheckout,
    leg: bestLegs.get(startScore) ?? Infinity,
  };
}

function combine(a, b) {
  return {
    visits: a.visits + b.visits,
    turn: Math.max(a.turn, b.turn),
    checkout: Math.max(a.checkout, b.checkout),
    leg: Math.min(a.leg, b.leg),
  };
}

/** The first checkout and the first won leg are not records, because there is nothing to beat. */
function describe(before, now) {
  const broken = [];
  if (now.leg < before.leg && before.leg !== Infinity) {
    broken.push(`Best leg: ${now.leg} darts, before ${before.leg}`);
  }
  if (now.checkout > before.checkout && before.checkout > 0) {
    broken.push(`Best checkout: ${now.checkout}, before ${before.checkout}`);
  }
  if (now.turn > before.turn) {
    broken.push(`Best turn: ${now.turn}, before ${before.turn}`);
  }
  return broken;
}
