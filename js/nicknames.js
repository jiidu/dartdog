/** The names that players have given to well-known turns. */
import { BULL, hitLabel, hitValue } from './board.js';

const MAXIMUM = 180;
const TON = 100;
const NINE_DARTER = { startScore: 501, visits: 3 };

/** Finishes, by the darts in any order. */
const CHECKOUTS = {
  'Bull T20 T20': {
    name: 'Big Fish',
    meaning: 'The highest checkout: 170',
    isGrand: true,
  },
  'Bull Bull D16': {
    name: 'Champagne Shot',
    meaning: '132 with two bulls and double 16',
  },
  '20 Bull T20': { name: 'Baby Fish', meaning: '130 with treble 20, 20 and bull' },
};
const TURNS = {
  'T1 T20 T5': { name: 'Champagne Breakfast', meaning: 'Treble 20, treble 5, treble 1' },
  '1 20 5': { name: 'Bed and Breakfast', meaning: '26 with 20, 5 and 1' },
};
const TOTALS = {
  95: { name: 'Baby Ton', meaning: 'Five short of a hundred' },
  45: { name: 'Bag of Nuts', meaning: '45, once a prize at the fairground' },
  33: { name: 'Feathers', meaning: '33' },
};

/**
 * Name of the visit that was finished last: { name, meaning, isGrand }, or null when it has none.
 * The rarest one is chosen when several would fit.
 */
export function nicknameOfLastVisit(state) {
  const visit = state.lastVisit;
  if (!visit || visit.isBust) {
    return null;
  }
  const isX01 = state.game.id === 'x01';
  return (
    (isX01 && nicknameOfNineDarter(state)) ||
    nicknameOfMaximum(visit) ||
    (isX01 && visit.isWin && CHECKOUTS[keyOf(visit.hits)]) ||
    nicknameOfPattern(visit.hits) ||
    (isX01 && nicknameOfTotal(visit)) ||
    nicknameOfMadHouse(visit) ||
    null
  );
}

function nicknameOfNineDarter({ visits, lastVisit }) {
  const leg = visits
    .filter(({ player }) => player === lastVisit.player)
    .slice(-NINE_DARTER.visits);
  const isPerfect =
    lastVisit.isWin &&
    leg.length === NINE_DARTER.visits &&
    leg[0].before.score === NINE_DARTER.startScore &&
    leg.reduce((sum, { progress }) => sum + progress, 0) === NINE_DARTER.startScore;
  return isPerfect
    ? { name: 'Nine-Darter!', meaning: 'The perfect leg of 501', isGrand: true }
    : null;
}

function nicknameOfMaximum({ hits }) {
  const total = hits.reduce((sum, hit) => sum + hitValue(hit), 0);
  return total === MAXIMUM
    ? { name: '180!', meaning: 'One hundred and eighty, the maximum', isGrand: true }
    : null;
}

function nicknameOfPattern(hits) {
  if (hits.length < 3) {
    return null;
  }
  const [{ sector, multiplier }] = hits;
  const isSameSector = sector !== 0 && hits.every((hit) => hit.sector === sector);
  if (isSameSector && sector === BULL) {
    return { name: 'Hat-Trick', meaning: 'Three bulls' };
  }
  if (isSameSector && new Set(hits.map((hit) => hit.multiplier)).size === hits.length) {
    return { name: 'Shanghai', meaning: `Single, double and treble ${sector}` };
  }
  // Three singles of the same number are too common to celebrate.
  if (
    isSameSector &&
    multiplier > 1 &&
    hits.every((hit) => hit.multiplier === multiplier)
  ) {
    return { name: 'Three in a Bed', meaning: `Three times ${hitLabel(hits[0])}` };
  }
  return TURNS[keyOf(hits)] ?? null;
}

function nicknameOfTotal({ progress }) {
  if (progress > TON) {
    return { name: `Ton ${progress - TON}`, meaning: `${progress} points` };
  }
  return progress === TON
    ? { name: 'Ton', meaning: 'A hundred points' }
    : TOTALS[progress];
}

function nicknameOfMadHouse({ hits, isWin }) {
  const last = hits.at(-1);
  const isDoubleOne = ({ sector, multiplier }) => sector === 1 && multiplier === 2;
  if (isWin && isDoubleOne(last)) {
    return { name: 'Out of the Mad House', meaning: 'Finished on double 1' };
  }
  return hits.some(isDoubleOne) ? { name: 'Mad House', meaning: 'Double 1' } : null;
}

function keyOf(hits) {
  return hits.map(hitLabel).sort().join(' ');
}
