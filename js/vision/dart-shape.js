/** Finds the tip of a dart from the pixels that changed when it landed. */
import { estimateDart, limitToBoard } from './camera-pose.js';
import { project } from './homography.js';

/** Typical length outside the board, and the part of it where the pixels are centred. */
const DART_LENGTH_MM = 145;
const CENTRE_SHARE = 0.72;
/**
 * Darts are seldom straight in the board; some almost hang. Their tail may be this far aside, as a
 * share of the length. The nearer to the front the camera is, the more that turns the dart in the
 * picture, so the allowed angle grows between these limits.
 */
const MAX_SIDEWAYS = 0.8;
const LEAN_LIMITS = { min: (32 * Math.PI) / 180, max: (100 * Math.PI) / 180 };
/** How much it counts that the wide flight is at the far end of the line and not at the point. */
const FLIGHT_GAIN = 0.6;
/** How far from the line a flight is seen, in millimetres: wider than any barrel. */
const FLIGHT_SIDE_MM = { min: 6, max: 24 };
/** Half of the width of a barrel; pixels this close to a line support it. */
const HALF_BARREL_MM = 3.5;
const MIN_HALF_BARREL_PIXELS = 1.5;
const LINE_TRIALS = 300;
const MAX_SAMPLES = 700;
/** A line at the largest allowed lean needs this much more support than a straight one. */
const LEAN_PENALTY = 0.35;
/** The point must show in this share of the stretch next to it; a lone change is noise. */
const SUPPORT_MM = 10;
const MIN_SUPPORT = 0.55;
/** How far from the end of the flight the point is looked for, in dart lengths. */
const SEARCH_LENGTH = 1.65;
/**
 * Along the axis a weaker change is enough, because the dart is known to be there. Noise may show as
 * well, so the point is looked for with the normal limit too. When the places are further apart
 * than some pixels, the one is chosen that makes the length of the dart more likely.
 */
const WEAK_CHANGE = 0.5;
const CLEAR_CHANGE = 1;
const SAME_PLACE_PIXELS = 4;
/** Blurring makes the dart look longer by about this many pixels. */
const BLUR_PIXELS = 2.5;

/**
 * How many pixels the tip may be off along the dart and across it. In pixels and not millimetres,
 * because from the side one pixel is much more of the board than from the front.
 */
const CLEAR_ERROR = { along: 1.6, across: 0.9 };
const ODD_LENGTH_ERROR = { along: 4, across: 1.5 };
const HIDDEN_ERROR_MM = { along: 22, across: 2 };
/** A whole dart is seen about as long as expected; otherwise a part is hidden or extra. */
const PLAUSIBLE_LENGTH = { min: 0.72, max: 1.5 };

/**
 * `groups` are the separate changed areas, largest first. `evidence` has the difference that they
 * come from and its threshold.
 *
 * Returns { tip, alternatives }: the best guess and the other places where the tip may be.
 */
export function findTip(groups, evidence, view) {
  const pixels = nearbyPieces(groups, view);
  const middle = mean(pixels);
  const { base, vector } = estimateDart(view, middle, DART_LENGTH_MM, CENTRE_SHARE);
  const length = Math.hypot(vector.x, vector.y);
  const scale = pixelsPerMm(view, base);
  const expected = {
    angle: Math.atan2(vector.y, vector.x),
    maxLean: largestLean(length / (DART_LENGTH_MM * scale)),
  };
  const axis = fitAxis(pixels, expected, scale);
  if (!axis) {
    const tip = {
      x: middle.x - vector.x * CENTRE_SHARE,
      y: middle.y - vector.y * CENTRE_SHARE,
    };
    const direction = { x: vector.x / length, y: vector.y / length };
    return uncertainTip(tip, direction, hiddenError(scale));
  }
  const seenTip = likelyTip(axis, evidence, view);
  const refined = refineAxis(axis, seenTip, evidence, view);
  const tip = pointOn(refined, along(refined, seenTip));
  const share =
    Math.hypot(axis.end.x - tip.x, axis.end.y - tip.y) / lengthInPicture(view, tip);
  if (share < PLAUSIBLE_LENGTH.min && hasFlight(pixels, axis)) {
    const hiddenTip = tipFromEnd({ ...refined, end: axis.end }, view);
    return uncertainTip(hiddenTip, refined.direction, hiddenError(axis.scale));
  }
  const isPlausible = share > PLAUSIBLE_LENGTH.min && share < PLAUSIBLE_LENGTH.max;
  const error = isPlausible ? CLEAR_ERROR : ODD_LENGTH_ERROR;
  return uncertainTip(tip, refined.direction, error);
}

/** `seenShare` is how much of its length a straight dart shows: 0 from the front, 1 from the side. */
function largestLean(seenShare) {
  const angle = Math.atan2(MAX_SIDEWAYS, Math.min(1, seenShare));
  return Math.min(LEAN_LIMITS.max, Math.max(LEAN_LIMITS.min, angle));
}

function likelyTip(axis, evidence, view) {
  const weak = followToTip(axis, evidence, view, WEAK_CHANGE);
  const clear = followToTip(axis, evidence, view, CLEAR_CHANGE);
  const oddness = (tip) => {
    const length = Math.hypot(axis.end.x - tip.x, axis.end.y - tip.y);
    return Math.abs(Math.log(length / lengthInPicture(view, tip)));
  };
  const isSamePlace = Math.hypot(clear.x - weak.x, clear.y - weak.y) <= SAME_PLACE_PIXELS;
  return isSamePlace || oddness(weak) <= oddness(clear) ? weak : clear;
}

function hiddenError(scale) {
  return { along: HIDDEN_ERROR_MM.along * scale, across: HIDDEN_ERROR_MM.across * scale };
}

/** The tip with other places where it might be, spread along and across the dart. */
function uncertainTip(tip, direction, error) {
  const STEPS = [-1, -0.5, 0, 0.5, 1];
  const alternatives = STEPS.flatMap((alongStep) =>
    STEPS.map((acrossStep) => {
      const forward = alongStep * error.along;
      const sideways = acrossStep * error.across;
      return {
        x: tip.x + direction.x * forward - direction.y * sideways,
        y: tip.y + direction.y * forward + direction.x * sideways,
      };
    }),
  );
  return { tip, alternatives };
}

/** How long a dart looks when its tip is at this place of the picture. */
function lengthInPicture({ lift, frameToBoard }, tip) {
  const base = limitToBoard(project(frameToBoard, tip));
  const start = lift(base, 0);
  const tail = lift(base, DART_LENGTH_MM);
  return Math.hypot(tail.x - start.x, tail.y - start.y);
}

/** The point is hidden or has the colour of the board: measure back from the flight. */
function tipFromEnd({ end, direction }, view) {
  const ROUNDS = 8;
  let tip = view.lift({ x: 0, y: 0 }, 0);
  for (let round = 0; round < ROUNDS; round += 1) {
    const length = lengthInPicture(view, tip);
    tip = { x: end.x - direction.x * length, y: end.y - direction.y * length };
  }
  return tip;
}

/**
 * Fits the axis again to the middle of the dart at each place between the tip and the flight. A
 * line through all the pixels would follow the wide parts, and miss the thin point by a pixel.
 */
function refineAxis(axis, tip, { difference, threshold }, view) {
  const FLIGHT_SHARE = 0.4;
  const MIN_PLACES = 12;
  /** A strong contrast on one side must not pull the middle. */
  const MAX_WEIGHT = 50;
  const ROUNDS = 3;
  const MAX_DEVIATION = 2;
  const reach = Math.ceil(HALF_BARREL_MM * axis.scale) + 2;
  const start = along(axis, tip);
  const end = start + (axis.last - start) * (1 - FLIGHT_SHARE);
  let places = [];
  for (let position = start; position < end; position += 1) {
    let sum = 0;
    let total = 0;
    for (let side = -reach; side <= reach; side += 0.5) {
      const change = changeAt(difference, view, pointOn(axis, position, side));
      const weight = Math.min(MAX_WEIGHT, change - threshold * WEAK_CHANGE);
      if (weight > 0) {
        sum += weight * side;
        total += weight;
      }
    }
    if (total > 0) {
      places.push({ x: position - start, y: sum / total });
    }
  }
  let line = { slope: 0, height: 0 };
  for (let round = 0; round < ROUNDS && places.length >= MIN_PLACES; round += 1) {
    line = fitLine(places);
    const { slope, height } = line;
    places = places.filter(
      ({ x, y }) => Math.abs(y - height - slope * x) < MAX_DEVIATION,
    );
  }
  const angle = Math.atan2(axis.direction.y, axis.direction.x) + Math.atan(line.slope);
  return {
    ...axis,
    origin: pointOn(axis, start, line.height),
    direction: { x: Math.cos(angle), y: Math.sin(angle) },
  };
}

function fitLine(points) {
  const { x: meanX, y: meanY } = mean(points);
  let xx = 0;
  let xy = 0;
  for (const { x, y } of points) {
    xx += (x - meanX) ** 2;
    xy += (x - meanX) * (y - meanY);
  }
  const slope = xx === 0 ? 0 : xy / xx;
  return { slope, height: meanY - slope * meanX };
}

function pointOn({ origin, direction }, position, side = 0) {
  return {
    x: origin.x + direction.x * position - direction.y * side,
    y: origin.y + direction.y * position + direction.x * side,
  };
}

/** The nearest pixel; places outside the picture are moved to its edge. */
function pixelAt({ width, height }, { x, y }) {
  const column = Math.min(width - 1, Math.max(0, Math.round(x)));
  const row = Math.min(height - 1, Math.max(0, Math.round(y)));
  return row * width + column;
}

function changeAt(difference, view, point) {
  return difference.at(pixelAt(view, point));
}

/** A dart may have lost its flight, and then its short look does not mean a hidden point. */
function hasFlight(pixels, axis) {
  const FLIGHT_MM = 35;
  /** Wider than any barrel, and narrower than would reach another dart. */
  const SIDE_MM = { min: 6.5, max: 22 };
  const MIN_SHARE = 0.12;
  const sides = pixels
    .filter((pixel) => along(axis, pixel) > axis.last - FLIGHT_MM * axis.scale)
    .map((pixel) => Math.abs(across(axis, pixel)) / axis.scale)
    .filter((side) => side < SIDE_MM.max);
  const wide = sides.filter((side) => side > SIDE_MM.min);
  return wide.length > sides.length * MIN_SHARE;
}

/** Drops the changes that are too far from the largest one to be parts of the same dart. */
function nearbyPieces(groups, view) {
  const middle = mean(groups[0]);
  const { base } = estimateDart(view, middle, DART_LENGTH_MM, CENTRE_SHARE);
  const reach = DART_LENGTH_MM * pixelsPerMm(view, base);
  return groups
    .filter((group) => {
      const { x, y } = mean(group);
      return Math.hypot(x - middle.x, y - middle.y) <= reach;
    })
    .flat();
}

function pixelsPerMm({ lift }, base) {
  const STEP_MM = 10;
  const here = lift(base, 0);
  const right = lift({ x: base.x + STEP_MM, y: base.y }, 0);
  const down = lift({ x: base.x, y: base.y + STEP_MM }, 0);
  const across = Math.hypot(right.x - here.x, right.y - here.y);
  const along = Math.hypot(down.x - here.x, down.y - here.y);
  return Math.max(across, along) / STEP_MM;
}

/** Line with the most pixels close to it, among those that lean as a dart can. */
function fitAxis(pixels, expected, scale) {
  const halfWidth = Math.max(MIN_HALF_BARREL_PIXELS, HALF_BARREL_MM * scale);
  const random = createRandom();
  const every = Math.ceil(pixels.length / MAX_SAMPLES);
  const samples = pixels.filter((_, index) => index % every === 0);
  let best = null;
  for (let trial = 0; trial < LINE_TRIALS; trial += 1) {
    const a = samples[Math.floor(random() * samples.length)];
    const b = samples[Math.floor(random() * samples.length)];
    for (const line of linesThrough(a, b, expected)) {
      const support = lineSupport(line, samples, halfWidth, expected);
      if (!best || support > best.support) {
        best = { line, support };
      }
    }
  }
  if (!best) {
    return null;
  }
  const inliers = pixels.filter(
    (pixel) => Math.abs(across(best.line, pixel)) <= halfWidth,
  );
  const { x, y } = best.line.direction;
  const found = { angle: Math.atan2(y, x), maxLean: expected.maxLean };
  const line = barrelLine(inliers, principalLine(inliers, found) ?? best.line, found);
  const positions = inliers.map((pixel) => along(line, pixel));
  const first = positions.reduce((a, b) => Math.min(a, b), Infinity);
  const last = positions.reduce((a, b) => Math.max(a, b), -Infinity);
  return {
    ...line,
    first,
    last,
    end: {
      x: line.origin.x + line.direction.x * last,
      y: line.origin.y + line.direction.y * last,
    },
    scale,
  };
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
  const bins = new Set();
  for (const pixel of pixels) {
    if (Math.abs(across(line, pixel)) <= halfWidth) {
      bins.add(Math.round(along(line, pixel) / BIN_PIXELS));
    }
  }
  const angle = Math.atan2(line.direction.y, line.direction.x) - expected.angle;
  const lean = Math.acos(Math.cos(angle)) / expected.maxLean;
  const ends = [...bins].map((bin) => bin * BIN_PIXELS);
  const flight = flightPlace(line, pixels, halfWidth / HALF_BARREL_MM, ends);
  return bins.size * (1 - LEAN_PENALTY * lean * lean) * (1 + FLIGHT_GAIN * flight);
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

/**
 * The place nearest to the board along the axis where the dart still shows. `share` of the normal
 * limit is enough for a change.
 */
function followToTip(axis, { difference, threshold }, view, share) {
  const STEP = 0.5;
  const limit = threshold * share;
  const isDartAt = (position) =>
    [-2, -1, 0, 1, 2].some(
      (side) => changeAt(difference, view, pointOn(axis, position, side)) > limit,
    );
  /** The expected length is a poor guess from the front, so the seen one counts too. */
  const SEEN_MARGIN = 1.3;
  const longest = Math.max(
    lengthInPicture(view, tipFromEnd(axis, view)) * SEARCH_LENGTH,
    (axis.last - axis.first) * SEEN_MARGIN,
  );
  const shows = [];
  for (let distance = 0; distance <= longest; distance += STEP) {
    shows.push(isDartAt(axis.last - distance));
  }
  const stretch = Math.max(4, Math.round((SUPPORT_MM * axis.scale) / STEP));
  let tipIndex = 0;
  for (let index = stretch; index < shows.length; index += 1) {
    const support = shows.slice(index - stretch, index + 1).filter(Boolean).length;
    if (shows[index] && support >= stretch * MIN_SUPPORT) {
      tipIndex = index;
    }
  }
  return pointOn(axis, axis.last - tipIndex * STEP + BLUR_PIXELS);
}

function along({ origin, direction }, { x, y }) {
  return (x - origin.x) * direction.x + (y - origin.y) * direction.y;
}

function across({ origin, direction }, { x, y }) {
  return (y - origin.y) * direction.x - (x - origin.x) * direction.y;
}

function mean(points) {
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  return { x: x / points.length, y: y / points.length };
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
