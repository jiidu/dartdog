/** Finds the tip of a dart from the pixels that changed when it landed. */
import { estimateDart, limitToBoard } from './camera-pose.js';
import { project } from './homography.js';

/** Typical length outside the board, and the part of it where the pixels are centred. */
const DART_LENGTH_MM = 145;
const CENTRE_SHARE = 0.72;
/** Seen shorter than this the dart points at the camera, and its axis cannot be measured. */
const MIN_VISIBLE_PIXELS = 28;
/** Darts lean a little, so the axis may differ this much from straight out of the board. */
const MAX_LEAN = (32 * Math.PI) / 180;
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
/** Along the axis a weaker change is enough, because the dart is known to be there. */
const WEAK_CHANGE = 0.5;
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
  const axis =
    length >= MIN_VISIBLE_PIXELS
      ? fitAxis(pixels, vector, pixelsPerMm(view, base))
      : null;
  if (!axis) {
    const tip = {
      x: middle.x - vector.x * CENTRE_SHARE,
      y: middle.y - vector.y * CENTRE_SHARE,
    };
    const direction = { x: vector.x / length, y: vector.y / length };
    return uncertainTip(tip, direction, hiddenError(pixelsPerMm(view, base)));
  }
  const seenTip = followToTip(axis, evidence, view);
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
function fitAxis(pixels, vector, scale) {
  const halfWidth = Math.max(MIN_HALF_BARREL_PIXELS, HALF_BARREL_MM * scale);
  const expected = Math.atan2(vector.y, vector.x);
  const random = createRandom();
  const every = Math.ceil(pixels.length / MAX_SAMPLES);
  const samples = pixels.filter((_, index) => index % every === 0);
  let best = null;
  for (let trial = 0; trial < LINE_TRIALS; trial += 1) {
    const a = samples[Math.floor(random() * samples.length)];
    const b = samples[Math.floor(random() * samples.length)];
    const line = lineThrough(a, b, expected);
    if (line) {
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
  const line = barrelLine(
    inliers,
    principalLine(inliers, expected) ?? best.line,
    expected,
  );
  const last = inliers.reduce(
    (max, pixel) => Math.max(max, along(line, pixel)),
    -Infinity,
  );
  return {
    ...line,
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
 * through the flight, which is far wider than the rest of the dart.
 */
function lineSupport(line, pixels, halfWidth, expected) {
  const BIN_PIXELS = 2;
  const bins = new Set();
  for (const pixel of pixels) {
    if (Math.abs(across(line, pixel)) <= halfWidth) {
      bins.add(Math.round(along(line, pixel) / BIN_PIXELS));
    }
  }
  const angle = Math.atan2(line.direction.y, line.direction.x) - expected;
  const lean = Math.acos(Math.cos(angle)) / MAX_LEAN;
  return bins.size * (1 - LEAN_PENALTY * lean * lean);
}

function lineThrough(a, b, expected) {
  if (a.x === b.x && a.y === b.y) {
    return null;
  }
  return leaningLine(a, Math.atan2(b.y - a.y, b.x - a.x), expected);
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
  const isForward = Math.cos(angle - expected) > 0;
  const directed = isForward ? angle : angle + Math.PI;
  if (Math.cos(directed - expected) < Math.cos(MAX_LEAN)) {
    return null;
  }
  return { origin, direction: { x: Math.cos(directed), y: Math.sin(directed) } };
}

/** The place nearest to the board along the axis where the dart still shows. */
function followToTip(axis, { difference, threshold }, view) {
  const STEP = 0.5;
  const limit = threshold * WEAK_CHANGE;
  const isDartAt = (position) =>
    [-2, -1, 0, 1, 2].some(
      (side) => changeAt(difference, view, pointOn(axis, position, side)) > limit,
    );
  const longest = lengthInPicture(view, tipFromEnd(axis, view)) * SEARCH_LENGTH;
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
