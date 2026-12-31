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

function multiplierAtRadius(radius) {
  if (radius >= RADIUS.doubleInner) {
    return 2;
  }
  if (radius >= RADIUS.trebleInner && radius <= RADIUS.trebleOuter) {
    return 3;
  }
  return 1;
}
