/** Finds the tip of a dart from the pixels that changed when it landed. */
import { estimateDart } from './camera-pose.js';
import { project } from './homography.js';
import { fitAxis, likelyLines } from './dart-line.js';
import {
  hasFlight,
  hiddenError,
  likelyPlaces,
  likelyTip,
  refineAxis,
  uncertainTip,
} from './dart-tip.js';
import {
  CENTRE_SHARE,
  DART_LENGTH_MM,
  largestLean,
  lengthInPicture,
  longestInPicture,
  pixelsPerMm,
  tipFromEnd,
  usualAngle,
} from './dart-size.js';
import { along, changeAt, mean, pointOn } from './line-geometry.js';

/** Changes further from the middle are mostly the rim of the board, when the camera has moved. */
const MAIN_PIECE_RADIUS_MM = 200;
/** A stronger change than this tells no more, so that a bright spot does not beat a dart. */
const STRONG_CHANGE = 60;
/**
 * Loose pieces further than this from the rest of the dart are not a part of it. A longer gap also
 * joins noise behind the tail, which makes the dart look too long, and a shorter one may lose the
 * tail when the middle does not show. So the dart is read with both, and the weights tell how likely
 * each is right.
 */
const GAPS = [
  { largestMm: 20, weight: 0.6 },
  { largestMm: 60, weight: 0.4 },
];
/** Readings nearer to each other than this are the same. */
const SAME_READING_PIXELS = 3;

/**
 * How many pixels the tip may be off along the dart and across it. In pixels and not millimetres,
 * because from the side one pixel is much more of the board than from the front.
 */
const CLEAR_ERROR = { along: 1.6, across: 0.9 };
const ODD_LENGTH_ERROR = { along: 4, across: 1.5 };
/** A whole dart is seen about as long as expected; otherwise a part is hidden or extra. */
const PLAUSIBLE_LENGTH = { min: 0.72, max: 1.5 };

/**
 * `groups` are the separate changed areas, largest first. `evidence` has the difference that they
 * come from and its threshold.
 *
 * Returns { tip, alternatives, places }: the best guess and the other places where the tip may be.
 * When the whole dart is seen, `places` has the likely ones as [{ x, y, weight }], else it is null.
 */
export function findTip(groups, evidence, view) {
  const pixels = nearbyPieces(mainPieceFirst(groups, evidence, view), view);
  const middle = mean(pixels);
  const { base, vector } = estimateDart(view, middle, DART_LENGTH_MM, CENTRE_SHARE);
  const length = Math.hypot(vector.x, vector.y);
  const scale = pixelsPerMm(view, base);
  const expected = {
    angle: usualAngle(view, base),
    maxLean: largestLean(length / (DART_LENGTH_MM * scale)),
    longest: longestInPicture(view, base),
  };
  const lines = likelyLines(pixels, expected, scale);
  if (lines.length === 0) {
    const tip = {
      x: middle.x - vector.x * CENTRE_SHARE,
      y: middle.y - vector.y * CENTRE_SHARE,
    };
    const direction = { x: vector.x / length, y: vector.y / length };
    return uncertainTip(tip, direction, hiddenError(scale));
  }
  const read = (line, { largestMm }) =>
    readDart(fitAxis(line, pixels, expected, scale, largestMm), pixels, evidence, view);
  const [first, second] =
    lines.length > 1
      ? lines.map(({ line, weight }) => ({ weight, reading: read(line, GAPS[0]) }))
      : GAPS.map((gap) => ({ weight: gap.weight, reading: read(lines[0].line, gap) }));
  return combine(first, second);
}

/** Finds the point on the axis of the dart. */
function readDart(axis, pixels, evidence, view) {
  const seenTip = likelyTip(axis, evidence, view);
  const refined = refineAxis(axis, seenTip, evidence, view);
  const tip = pointOn(refined, along(refined, seenTip));
  const places = hasFlight(pixels, axis)
    ? likelyPlaces(refined, tip, evidence, view)
    : null;
  if (places) {
    return { tip, alternatives: [], places };
  }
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

/** One result from two readings of the same dart; the first one is the likelier. */
function combine(first, second) {
  const { tip } = first.reading;
  const other = second.reading.tip;
  if (Math.hypot(tip.x - other.x, tip.y - other.y) < SAME_READING_PIXELS) {
    return first.reading;
  }
  const places = [first, second].flatMap(({ reading, weight }) =>
    placesOf(reading).map((place) => ({ ...place, weight: place.weight * weight })),
  );
  return { tip, alternatives: [], places };
}

function placesOf({ tip, alternatives, places }) {
  /** The best guess counts as much as all the others together. */
  const TIP_WEIGHT = 0.5;
  if (places) {
    return places;
  }
  const weight = (1 - TIP_WEIGHT) / alternatives.length;
  return [
    { ...tip, weight: TIP_WEIGHT },
    ...alternatives.map((alternative) => ({ ...alternative, weight })),
  ];
}

/** The piece with the most change on the playing area comes first: that is the dart. */
function mainPieceFirst(groups, { difference }, view) {
  const changeOnBoard = (group) =>
    group.reduce((sum, pixel) => {
      const { x, y } = project(view.frameToBoard, pixel);
      const isOnBoard = Math.hypot(x, y) < MAIN_PIECE_RADIUS_MM;
      const change = changeAt(difference, view, pixel);
      return isOnBoard ? sum + Math.min(STRONG_CHANGE, change) : sum;
    }, 0);
  return groups
    .map((group) => ({ group, change: changeOnBoard(group) }))
    .sort((a, b) => b.change - a.change)
    .map(({ group }) => group);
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
    .flatMap((group) => group.map(({ x, y }) => ({ x, y, isMain: group === groups[0] })));
}
