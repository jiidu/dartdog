/** Dartboard geometry and hits. Board coordinates are millimetres from the bull, y down. */

export const SECTORS = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
];
export const SECTOR_ANGLE = 360 / SECTORS.length;
export const BULL = 25;

/** Standard steel-tip board (WDF rules), outer edge of each area in millimetres. */
export const RADIUS = {
  innerBull: 6.35,
  outerBull: 15.9,
  trebleInner: 99,
  trebleOuter: 107,
  doubleInner: 162,
  doubleOuter: 170,
  board: 225.5,
};

/** A hit is { sector, multiplier }. Sector 0 means the dart did not score. */
export const MISS = Object.freeze({ sector: 0, multiplier: 1 });

export function hitValue(hit) {
  return hit.sector * hit.multiplier;
}

export function hitLabel(hit) {
  if (hit.sector === 0) {
    return 'Miss';
  }
  if (hit.sector === BULL) {
    return hit.multiplier === 2 ? 'Bull' : '25';
  }
  const prefix = { 1: '', 2: 'D', 3: 'T' }[hit.multiplier];
  return `${prefix}${hit.sector}`;
}

/** The opposite of hitLabel; null for anything else. */
export function parseHitLabel(label) {
  if (label === 'Miss') {
    return MISS;
  }
  if (label === 'Bull') {
    return { sector: BULL, multiplier: 2 };
  }
  const match = /^([DT]?)(\d+)$/.exec(label);
  const multiplier = { '': 1, D: 2, T: 3 }[match?.[1]];
  const hit = match && { sector: Number(match[2]), multiplier };
  return hit && hitLabel(hit) === label && isValidHit(hit) ? hit : null;
}

export function isValidHit(hit) {
  if (!hit || ![1, 2, 3].includes(hit.multiplier)) {
    return false;
  }
  if (hit.sector === 0) {
    return hit.multiplier === 1;
  }
  if (hit.sector === BULL) {
    return hit.multiplier <= 2;
  }
  return SECTORS.includes(hit.sector);
}

/** Point at the given radius, angle in degrees clockwise from the middle of sector 20. */
export function polarToPoint(radius, degrees) {
  const radians = (degrees * Math.PI) / 180;
  return { x: radius * Math.sin(radians), y: -radius * Math.cos(radians) };
}

export function pointToHit({ x, y }) {
  const radius = Math.hypot(x, y);
  if (radius <= RADIUS.innerBull) {
    return { sector: BULL, multiplier: 2 };
  }
  if (radius <= RADIUS.outerBull) {
    return { sector: BULL, multiplier: 1 };
  }
  if (radius > RADIUS.doubleOuter) {
    return MISS;
  }
  const degrees = (Math.atan2(x, -y) * 180) / Math.PI + 360;
  const sector = SECTORS[Math.round(degrees / SECTOR_ANGLE) % SECTORS.length];
  return { sector, multiplier: multiplierAtRadius(radius) };
}

/** The board is aligned to about this many millimetres, so the wires may be a little aside. */
const ALIGNMENT_MM = 0.6;
const BOARD_ERRORS = [
  { x: 0, y: 0, share: 0.4 },
  { x: ALIGNMENT_MM, y: 0, share: 0.15 },
  { x: -ALIGNMENT_MM, y: 0, share: 0.15 },
  { x: 0, y: ALIGNMENT_MM, share: 0.15 },
  { x: 0, y: -ALIGNMENT_MM, share: 0.15 },
];
/**
 * Less likely hits than this are not asked about. In simulations 0.15 asked about 26% of the darts
 * and 0.3 left many wrong ones without asking.
 */
const LIKELY_SHARE = 0.22;

/** The different hits of the points: that of the first point, then the most common ones. */
export function rankedHits(points) {
  const counts = new Map();
  for (const point of points) {
    const hit = pointToHit(point);
    const key = `${hit.sector}x${hit.multiplier}`;
    counts.set(key, { hit, count: (counts.get(key)?.count ?? 0) + 1 });
  }
  const [best, ...others] = [...counts.values()];
  others.sort((a, b) => b.count - a.count);
  return [best, ...others].map(({ hit }) => hit);
}

/**
 * The hits that are likely enough, the likeliest first, as [{ hit, point }]. The places have
 * weights, and `point` is the heaviest of them in that hit.
 */
export function likelyHits(places) {
  const byHit = new Map();
  let all = 0;
  for (const place of places) {
    for (const { x, y, share } of BOARD_ERRORS) {
      const hit = pointToHit({ x: place.x + x, y: place.y + y });
      const key = `${hit.sector}x${hit.multiplier}`;
      const found = byHit.get(key) ?? { hit, point: place, weight: 0 };
      const point = place.weight > found.point.weight ? place : found.point;
      byHit.set(key, { hit, point, weight: found.weight + place.weight * share });
      all += place.weight * share;
    }
  }
  return [...byHit.values()]
    .sort((a, b) => b.weight - a.weight)
    .filter(({ weight }, index) => index === 0 || weight / all > LIKELY_SHARE)
    .map(({ hit, point }) => ({ hit, point }));
}

function multiplierAtRadius(radius) {
  if (radius >= RADIUS.doubleInner) {
    return 2;
  }
  if (radius >= RADIUS.trebleInner && radius <= RADIUS.trebleOuter) {
    return 3;
  }
  return 1;
}
