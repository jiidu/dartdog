import { hitValue } from './board.js';

/** Trebles of the highest sectors and the bull. */
const GOOD_DART = 50;
const GOOD_VISIT = 100;
const GREAT_VISIT = 140;

export const APPLAUSE = { short: 'short', long: 'long' };

/** How much the latest dart deserves: one of APPLAUSE or null. `hit` is that dart. */
export function applauseFor({ visit, lastVisit }, hit) {
  const isVisitOver = visit.hits.length === 0;
  if (isVisitOver && lastVisit.isBust) {
    return null;
  }
  const total = isVisitOver ? lastVisit.hits.map(hitValue).reduce((a, b) => a + b, 0) : 0;
  if (total >= GREAT_VISIT || (isVisitOver && lastVisit.isWin)) {
    return APPLAUSE.long;
  }
  return total >= GOOD_VISIT || hitValue(hit) >= GOOD_DART ? APPLAUSE.short : null;
}
