/** Finds the point of a dart along its line, and how sure the place is. */

import { likelyPositions } from './dart-model.js';
import {
  DART_LENGTH_MM,
  HALF_BARREL_MM,
  lengthInPicture,
  tipFromEnd,
} from './dart-size.js';
import { across, along, changeAt, mean, pixelAt, pointOn } from './line-geometry.js';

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
/**
 * The shadow may go on in line with the dart. A place that is found without the shadow is used when
 * it makes the length this much more likely, as a logarithm. It needs a camera that sees at least
 * this share of the length: nearer to the front the length is a poor guess, and a dark barrel
 * looks like a shadow.
 */
const CLEARLY_LIKELIER = 0.25;
const MIN_SHARE_FOR_SHADOW = 0.5;
/** Blurring makes the dart look longer by about this many pixels. */
const BLUR_PIXELS = 2.5;
const HIDDEN_ERROR_MM = { along: 22, across: 2 };
/** How much the place where the point is seen counts next to the model of the whole dart. */
const SEEN_SHARE = 0.6;
const SPREAD = [
  { step: -1, weight: 0.27 },
  { step: 0, weight: 0.46 },
  { step: 1, weight: 0.27 },
];
const SIDE_ERROR_PIXELS = 0.8;
const SMALLEST_WEIGHT = 0.001;

/** The places of the model and the place where the point is seen, spread a little to the sides. */
export function likelyPlaces(axis, tip, evidence, view) {
  const seen = along(axis, tip);
  const scaleAt = (position) =>
    lengthInPicture(view, pointOn(axis, position)) / DART_LENGTH_MM;
  const line = {
    pointAt: (position, side) => pointOn(axis, position, side),
    seen,
    last: along(axis, axis.end),
    scale: axis.scale,
    scaleAt,
  };
  const modelled = likelyPositions(line, evidence, view);
  if (!modelled) {
    return null;
  }
  const positions = [
    ...modelled.map(({ position, weight }) => ({
      position,
      weight: weight * (1 - SEEN_SHARE),
    })),
    ...SPREAD.map(({ step, weight }) => ({
      position: seen + step,
      weight: weight * SEEN_SHARE,
    })),
  ];
  return positions
    .filter(({ weight }) => weight > SMALLEST_WEIGHT)
    .flatMap(({ position, weight }) =>
      SPREAD.map(({ step, weight: sideWeight }) => ({
        ...pointOn(axis, position, step * SIDE_ERROR_PIXELS),
        weight: weight * sideWeight,
      })),
    );
}

export function likelyTip(axis, evidence, view) {
  const weak = followToTip(axis, evidence, view, WEAK_CHANGE);
  const clear = followToTip(axis, evidence, view, CLEAR_CHANGE);
  const oddness = (tip) => {
    const length = Math.hypot(axis.end.x - tip.x, axis.end.y - tip.y);
    return Math.abs(Math.log(length / lengthInPicture(view, tip)));
  };
  const isSamePlace = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= SAME_PLACE_PIXELS;
  const isWeakLikelier = isSamePlace(clear, weak) || oddness(weak) <= oddness(clear);
  const found = isWeakLikelier ? weak : clear;
  if (lengthInPicture(view, found) < MIN_SHARE_FOR_SHADOW * DART_LENGTH_MM * axis.scale) {
    return found;
  }
  const [unshaded] = [CLEAR_CHANGE, WEAK_CHANGE]
    .map((share) => followToTip(axis, evidence, view, share, { skipsShadow: true }))
    .sort((a, b) => oddness(a) - oddness(b));
  const isLikelier = oddness(found) - oddness(unshaded) > CLEARLY_LIKELIER;
  return isLikelier && !isSamePlace(found, unshaded) ? unshaded : found;
}

export function hiddenError(scale) {
  return { along: HIDDEN_ERROR_MM.along * scale, across: HIDDEN_ERROR_MM.across * scale };
}

/** The tip with other places where it might be, spread along and across the dart. */
export function uncertainTip(tip, direction, error) {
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
  return { tip, alternatives, places: null };
}

/**
 * Fits the axis again to the middle of the dart at each place between the tip and the flight. A
 * line through all the pixels would follow the wide parts, and miss the thin point by a pixel.
 */
export function refineAxis(axis, tip, { difference, threshold }, view) {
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

/** A dart may have lost its flight, and then its short look does not mean a hidden point. */
export function hasFlight(pixels, axis) {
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

/**
 * The place nearest to the board along the axis where the dart still shows. `share` of the normal
 * limit is enough for a change.
 */
function followToTip(
  axis,
  { difference, threshold },
  view,
  share,
  { skipsShadow = false } = {},
) {
  const STEP = 0.5;
  const limit = threshold * share;
  const isDartAt = (position) =>
    [-2, -1, 0, 1, 2].some((side) => {
      const point = pointOn(axis, position, side);
      const isShadow = skipsShadow && difference.isShadow(pixelAt(view, point));
      return changeAt(difference, view, point) > limit && !isShadow;
    });
  /** The expected length is a poor guess from the front, so the seen one counts too. */
  const SEEN_MARGIN = 1.3;
  const likely = Math.max(
    lengthInPicture(view, tipFromEnd(axis, view)) * SEARCH_LENGTH,
    (axis.last - axis.first) * SEEN_MARGIN,
  );
  const longest = Math.min(likely, axis.longest);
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
