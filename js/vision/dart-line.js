/** Finds the line of a dart in the changed pixels: which way it points and where it ends. */

import { HALF_BARREL_MM } from './dart-size.js';
import { across, along, mean } from './line-geometry.js';

/** Loose pieces may be parts of the dart or noise, so they count less than the main piece. */
const LOOSE_PIECE_WEIGHT = 0.5;
/**
 * Another direction is read too when it is supported nearly as well as the best one. Its weight
 * grows from the smallest to a half when the support becomes equal.
 */
const OTHER_DIRECTION = {
  minTurn: (25 * Math.PI) / 180,
  minSupport: 0.9,
  weight: { min: 0.15, max: 0.5 },
};
/** How much it counts that the wide flight is at the far end of the line and not at the point. */
const FLIGHT_GAIN = 0.6;
/** How far from the line a flight is seen, in millimetres: wider than any barrel. */
const FLIGHT_SIDE_MM = { min: 6, max: 24 };
const MIN_HALF_BARREL_PIXELS = 1.5;
const LINE_TRIALS = 300;
const MAX_SAMPLES = 700;
/** A line at the largest allowed lean needs this much more support than a straight one. */
const LEAN_PENALTY = 0.5;

/**
 * The line with the most pixels close to it, among those that lean as a dart can, as
 * [{ line, weight }]. There are two when another direction is nearly as good.
 */
export function likelyLines(pixels, expected, scale) {
  const halfWidth = halfBarrel(scale);
  const random = createRandom();
  const every = Math.ceil(pixels.length / MAX_SAMPLES);
  const samples = pixels.filter((_, index) => index % every === 0);
  const candidates = [];
  for (let trial = 0; trial < LINE_TRIALS; trial += 1) {
    const a = samples[Math.floor(random() * samples.length)];
    const b = samples[Math.floor(random() * samples.length)];
    for (const line of linesThrough(a, b, expected)) {
      candidates.push({ line, support: lineSupport(line, samples, halfWidth, expected) });
    }
  }
  if (candidates.length === 0) {
    return [];
  }
  const best = mostSupported(candidates);
  const { minTurn, minSupport, weight } = OTHER_DIRECTION;
  const other = mostSupported(
    candidates.filter(({ line }) => turnBetween(line, best.line) > minTurn),
  );
  const share = other ? other.support / best.support : 0;
  if (share <= minSupport) {
    return [{ line: best.line, weight: 1 }];
  }
  const otherWeight = Math.min(
    weight.max,
    weight.min + (weight.max * (share - minSupport)) / (1 - minSupport),
  );
  return [
    { line: best.line, weight: 1 - otherWeight },
    { line: other.line, weight: otherWeight },
  ];
}

function mostSupported(candidates) {
  return candidates.reduce(
    (best, candidate) =>
      best === null || candidate.support > best.support ? candidate : best,
    null,
  );
}

function turnBetween({ direction: a }, { direction: b }) {
  return Math.acos(Math.min(1, Math.max(-1, a.x * b.x + a.y * b.y)));
}

function halfBarrel(scale) {
  return Math.max(MIN_HALF_BARREL_PIXELS, HALF_BARREL_MM * scale);
}

/** The axis of the dart near this line, and the ends of the dart on it. */
export function fitAxis(roughLine, pixels, expected, scale, largestGapMm) {
  const halfWidth = halfBarrel(scale);
  const inliers = pixels.filter(
    (pixel) => Math.abs(across(roughLine, pixel)) <= halfWidth,
  );
  const { x, y } = roughLine.direction;
  const found = { angle: Math.atan2(y, x), maxLean: expected.maxLean };
  const near = inOneDart(inliers, roughLine, expected.longest);
  const line = barrelLine(near, principalLine(near, found) ?? roughLine, found);
  const { first, last } = connectedEnds(
    inOneDart(inliers, line, expected.longest),
    line,
    largestGapMm * scale,
  );
  return {
    ...line,
    first,
    last,
    end: {
      x: line.origin.x + line.direction.x * last,
      y: line.origin.y + line.direction.y * last,
    },
    scale,
    longest: expected.longest,
  };
}

/** The pixels that fit in the length of one dart along the line, where there are most of them. */
function inOneDart(pixels, line, longest) {
  const positions = pixels.map((pixel) => Math.round(along(line, pixel)));
  const { first, last } = fullestStretch([...new Set(positions)], longest);
  return pixels.filter(
    (_, index) => positions[index] >= first && positions[index] <= last,
  );
}

/** The stretch of at most `longest` that has the most positions in it. */
function fullestStretch(positions, longest) {
  const sorted = [...positions].sort((a, b) => a - b);
  let best = { first: sorted[0], last: sorted[0], count: 0 };
  let start = 0;
  sorted.forEach((last, end) => {
    while (last - sorted[start] > longest) {
      start += 1;
    }
    const count = end - start + 1;
    if (count > best.count) {
      best = { first: sorted[start], last, count };
    }
  });
  return best;
}

/** The ends of the main piece, with the loose pieces that go on from it without a large gap. */
function connectedEnds(pixels, line, largestGap) {
  const sorted = pixels
    .map((pixel) => ({ position: along(line, pixel), isMain: pixel.isMain }))
    .sort((a, b) => a.position - b.position);
  const main = sorted.filter(({ isMain }) => isMain);
  const known = main.length > 0 ? main : sorted;
  let first = known[0].position;
  let last = known.at(-1).position;
  for (const { position } of sorted) {
    last = position > last && position - last <= largestGap ? position : last;
  }
  for (const { position } of sorted.reverse()) {
    first = position < first && first - position <= largestGap ? position : first;
  }
  return { first, last };
}

/**
 * The flight is wide and seldom symmetrical in the picture, so it turns the line a little. That
 * would miss the thin point at the other end, so the line is fitted again without the flight.
 */
function barrelLine(pixels, line, expected) {
  const FLIGHT_SHARE = 0.4;
  const MIN_PIXELS = 20;
  const MAX_TURN = (7 * Math.PI) / 180;
  const positions = pixels.map((pixel) => along(line, pixel));
  const first = positions.reduce((a, b) => Math.min(a, b), Infinity);
  const last = positions.reduce((a, b) => Math.max(a, b), -Infinity);
  const flightStart = last - (last - first) * FLIGHT_SHARE;
  const barrel = pixels.filter((_, index) => positions[index] < flightStart);
  const refined = barrel.length >= MIN_PIXELS ? principalLine(barrel, expected) : null;
  const isSimilar =
    refined &&
    refined.direction.x * line.direction.x + refined.direction.y * line.direction.y >
      Math.cos(MAX_TURN);
  return isSimilar ? refined : line;
}

/**
 * Length of the line that has changed pixels on it. Counting pixels instead would favour any line
 * through the flight, which is far wider than the rest of the dart. The wide flight also tells
 * which end is the tail.
 */
function lineSupport(line, pixels, halfWidth, expected) {
  const BIN_PIXELS = 2;
  /** Position of each bin on the line, and how much it counts. */
  const bins = new Map();
  for (const pixel of pixels) {
    if (Math.abs(across(line, pixel)) <= halfWidth) {
      const position = Math.round(along(line, pixel) / BIN_PIXELS) * BIN_PIXELS;
      const weight = pixel.isMain ? 1 : LOOSE_PIECE_WEIGHT;
      bins.set(position, Math.max(weight, bins.get(position) ?? 0));
    }
  }
  const angle = Math.atan2(line.direction.y, line.direction.x) - expected.angle;
  const lean = Math.acos(Math.cos(angle)) / expected.maxLean;
  const { first, last } = fullestStretch([...bins.keys()], expected.longest);
  const inDart = [...bins].filter(([position]) => position >= first && position <= last);
  const ends = inDart.map(([position]) => position);
  const weight = inDart.reduce((sum, [, binWeight]) => sum + binWeight, 0);
  const flight = flightPlace(line, pixels, halfWidth / HALF_BARREL_MM, ends);
  return weight * (1 - LEAN_PENALTY * lean * lean) * (1 + FLIGHT_GAIN * flight);
}

/** Where the wide part is on the line: 1 at its far end, -1 at the point, 0 when not seen. */
function flightPlace(line, pixels, scale, positions) {
  const MIN_PIXELS = 6;
  const MARGIN = 4;
  const first = Math.min(...positions);
  const last = Math.max(...positions);
  const half = Math.max(1, (last - first) / 2);
  let count = 0;
  let sum = 0;
  for (const pixel of pixels) {
    const side = Math.abs(across(line, pixel)) / scale;
    const position = along(line, pixel);
    const isOnLine = position > first - MARGIN && position < last + MARGIN;
    if (isOnLine && side > FLIGHT_SIDE_MM.min && side < FLIGHT_SIDE_MM.max) {
      count += 1;
      sum += (position - first - half) / half;
    }
  }
  return count < MIN_PIXELS ? 0 : Math.max(-1, Math.min(1, sum / count));
}

/** Both directions of the line, when a dart may lean so much that either could be right. */
function linesThrough(a, b, expected) {
  if (a.x === b.x && a.y === b.y) {
    return [];
  }
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  return [angle, angle + Math.PI]
    .filter((candidate) => isPossible(candidate, expected))
    .map((candidate) => directedLine(a, candidate));
}

function principalLine(pixels, expected) {
  const centre = mean(pixels);
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const { x, y } of pixels) {
    xx += (x - centre.x) ** 2;
    xy += (x - centre.x) * (y - centre.y);
    yy += (y - centre.y) ** 2;
  }
  return leaningLine(centre, Math.atan2(2 * xy, xx - yy) / 2, expected);
}

/** Directs the line from the tip to the flight; null when no dart can lean so much. */
function leaningLine(origin, angle, expected) {
  const isForward = Math.cos(angle - expected.angle) > 0;
  const directed = isForward ? angle : angle + Math.PI;
  return isPossible(directed, expected) ? directedLine(origin, directed) : null;
}

function isPossible(angle, expected) {
  return Math.cos(angle - expected.angle) >= Math.cos(expected.maxLean);
}

function directedLine(origin, angle) {
  return { origin, direction: { x: Math.cos(angle), y: Math.sin(angle) } };
}

/** Repeatable, so that the same pictures always give the same score. */
function createRandom() {
  const MODULUS = 2147483647;
  let seed = 1;
  return () => {
    seed = (seed * 16807) % MODULUS;
    return seed / MODULUS;
  };
}
