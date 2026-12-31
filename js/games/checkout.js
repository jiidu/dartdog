import { BULL, SECTORS, hitValue } from '../board.js';

const HIGH_TO_LOW = [...SECTORS].sort((a, b) => b - a);

const ALL_HITS = [
  ...[1, 3, 2].flatMap((multiplier) =>
    HIGH_TO_LOW.map((sector) => ({ sector, multiplier })),
  ),
  { sector: BULL, multiplier: 1 },
  { sector: BULL, multiplier: 2 },
];

/** Relative difficulty, chosen so that routes match what players usually aim for. */
const SETUP_COST = { single: 1, treble: 3, outerBull: 4, double: 5, bull: 6 };

/** Doubles that leave another double when missed on the inside are the easiest to live with. */
const FAVOURITE_DOUBLES = [20, 16, 8, 18, 12, 10, 4];

const FINISHERS = {
  straight: () => true,
  double: (hit) => hit.multiplier === 2,
  master: (hit) => hit.multiplier >= 2,
};

export function canFinishWith(hit, outRule) {
  return FINISHERS[outRule](hit);
}

/** Easiest route to exactly zero with as few darts as possible, or null. */
export function findCheckout(score, dartsLeft, outRule) {
  for (let darts = 1; darts <= dartsLeft; darts += 1) {
    const route = cheapestRoute(score, darts, outRule);
    if (route) {
      return route.hits;
    }
  }
  return null;
}

function cheapestRoute(score, darts, outRule) {
  let best = null;
  for (const hit of ALL_HITS) {
    const route = routeStartingWith(hit, score, darts, outRule);
    if (route && (!best || route.cost < best.cost)) {
      best = route;
    }
  }
  return best;
}

function routeStartingWith(hit, score, darts, outRule) {
  const remaining = score - hitValue(hit);
  if (darts === 1) {
    const finishes = remaining === 0 && canFinishWith(hit, outRule);
    return finishes ? { hits: [hit], cost: finishCost(hit) } : null;
  }
  if (remaining <= 0) {
    return null;
  }
  const rest = cheapestRoute(remaining, darts - 1, outRule);
  return rest && { hits: [hit, ...rest.hits], cost: setupCost(hit) + rest.cost };
}

function setupCost({ sector, multiplier }) {
  if (sector === BULL) {
    return multiplier === 2 ? SETUP_COST.bull : SETUP_COST.outerBull;
  }
  return [SETUP_COST.single, SETUP_COST.double, SETUP_COST.treble][multiplier - 1];
}

function finishCost(hit) {
  if (hit.multiplier !== 2 || hit.sector === BULL) {
    return setupCost(hit);
  }
  const rank = FAVOURITE_DOUBLES.indexOf(hit.sector);
  return (rank === -1 ? FAVOURITE_DOUBLES.length : rank) / FAVOURITE_DOUBLES.length;
}
