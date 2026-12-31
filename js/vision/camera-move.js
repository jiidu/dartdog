/**
 * Works out how the picture has changed when somebody has bumped the camera or its stand, so that
 * the game can go on without a new alignment.
 */
import { CALIBRATION_MARKS } from './calibration.js';
import { findBoard, rotateHandles } from './board-finder.js';
import { homographyFromPoints, project, solveLinear } from './homography.js';
import { GREEN, levelAt, median } from './steady.js';

const PARAMETERS = 8;
/**
 * Largest difference that is used at an edge, for each round of the fit. The first rounds start
 * with edges that are beside their place; later on large differences are only darts.
 */
const MAX_RESIDUALS = [120, 120, 90, 90, 60, 60, 40, 40, 40, 40];
/** An edge is in its place when it differs less than this. */
const MATCHING_RESIDUAL = 25;
/** The rest of the edges may be behind darts. */
const MIN_MATCHING_SHARE = 0.72;
/** The board may reach over the edge of the picture, but most of it has to be seen. */
const MIN_VISIBLE_SHARE = 0.6;
/** Turning the handles this many times by two sectors brings them back. */
const ROTATIONS = 10;

/** A small turn leaves most edges near their places, so it must clearly improve the match. */
const MIN_IMPROVEMENT = 0.04;

/**
 * Movement of a camera that turned a little, or null when that does not explain the differences.
 * `edges` are those of the steadier, seen before the movement. The result is the mapping from the
 * old picture to the new one as a homography.
 */
export function findNudge(image, edges, { width, height }, shareBefore) {
  const unmoved = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const movement = fitMovement(image, edges, unmoved, width, height);
  const isBetter =
    movement &&
    matchingShare(residualsAt(image, edges, movement, width, height)) >
      shareBefore + MIN_IMPROVEMENT;
  return isBetter ? movement : null;
}

/** Share of the edges that are where they were. Those outside the picture are not counted. */
export function matchingShare(allResiduals) {
  const residuals = allResiduals.filter(Number.isFinite);
  if (residuals.length < allResiduals.length * MIN_VISIBLE_SHARE) {
    return 0;
  }
  const shift = median(residuals);
  const matching = residuals.filter(
    (residual) => Math.abs(residual - shift) < MATCHING_RESIDUAL,
  );
  return matching.length / residuals.length;
}

/** Like findNudge, for a larger movement: looks for the whole board again. */
export function findBoardAgain(image, edges, { boardToFrame, width, height }) {
  const found = findBoard({ data: image, width, height });
  if (!found) {
    return null;
  }
  const before = CALIBRATION_MARKS.map(({ board }) => project(boardToFrame, board));
  const after = nearestRotation(found, before, width, height);
  const start = homographyFromPoints(before, after);
  return start && fitMovement(image, edges, start, width, height);
}

/** The colours repeat, and the 20 may have been turned by hand: the nearest one is right. */
function nearestRotation(handles, before, width, height) {
  let turned = handles;
  let best = null;
  for (let rotation = 0; rotation < ROTATIONS; rotation += 1) {
    const corners = turned.map(({ x, y }) => ({ x: x * width, y: y * height }));
    const distance = corners.reduce(
      (sum, { x, y }, index) =>
        sum + Math.hypot(x - before[index].x, y - before[index].y),
      0,
    );
    if (!best || distance < best.distance) {
      best = { corners, distance };
    }
    turned = rotateHandles(turned, width, height);
  }
  return best.corners;
}

/** Least squares fit of a homography to the differences at the edges, starting from `start`. */
function fitMovement(image, edges, start, width, height) {
  const toUnit = [2 / width, 0, -1, 0, 2 / width, -height / width, 0, 0, 1];
  const fromUnit = [width / 2, 0, width / 2, 0, width / 2, height / 2, 0, 0, 1];
  let movement = start;
  for (const maxResidual of MAX_RESIDUALS) {
    const residuals = residualsAt(image, edges, movement, width, height);
    const step = fitStep(edges, residuals, maxResidual, toUnit);
    if (!step) {
      return null;
    }
    const change = [1 - step[0], -step[1], -step[2], -step[3], 1 - step[4], -step[5]];
    change.push(-step[6], -step[7], 1);
    movement = multiply(movement, multiply(fromUnit, multiply(change, toUnit)));
  }
  const residuals = residualsAt(image, edges, movement, width, height);
  return matchingShare(residuals) >= MIN_MATCHING_SHARE ? movement : null;
}

/** Differences at the edges when they are looked for at their new places; NaN when not seen. */
function residualsAt(image, edges, movement, width, height) {
  return edges.map(({ pixel, level }) => {
    const place = project(movement, { x: pixel % width, y: Math.floor(pixel / width) });
    return isInside(place, width, height)
      ? levelAt(image, width, GREEN, place.x, place.y) - level
      : NaN;
  });
}

function fitStep(edges, residuals, maxResidual, toUnit) {
  const width = 2 / toUnit[0];
  const matrix = Array.from({ length: PARAMETERS }, () => new Array(PARAMETERS).fill(0));
  const right = new Array(PARAMETERS).fill(0);
  const shift = median(residuals.filter(Number.isFinite));
  edges.forEach(({ pixel, dx, dy }, index) => {
    const residual = residuals[index] - shift;
    if (!(Math.abs(residual) <= maxResidual)) {
      return;
    }
    const { x, y } = project(toUnit, { x: pixel % width, y: Math.floor(pixel / width) });
    const inward = dx * x + dy * y;
    const slopes = [dx * x, dx * y, dx, dy * x, dy * y, dy, -inward * x, -inward * y];
    for (let row = 0; row < PARAMETERS; row += 1) {
      right[row] += (slopes[row] * residual * 2) / width;
      for (let column = 0; column < PARAMETERS; column += 1) {
        matrix[row][column] += slopes[row] * slopes[column];
      }
    }
  });
  return solveLinear(matrix.map((row, index) => [...row, right[index]]));
}

/** The old picture as the moved camera would see it; `image` fills the places without `mask`. */
export function moveImage(old, movement, image, mask, width, height) {
  const CHANNELS = 4;
  const corners = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
  const toOld = homographyFromPoints(
    corners.map((corner) => project(movement, corner)),
    corners,
  );
  const moved = image.slice();
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    const place = mask[pixel]
      ? project(toOld, { x: pixel % width, y: Math.floor(pixel / width) })
      : null;
    if (place && isInside(place, width, height)) {
      for (let channel = 0; channel < CHANNELS; channel += 1) {
        moved[pixel * CHANNELS + channel] =
          levelAt(old, width, channel, place.x, place.y) + 0.5;
      }
    }
  }
  return moved;
}

function isInside({ x, y }, width, height) {
  return x >= 1 && y >= 1 && x < width - 2 && y < height - 2;
}

function multiply(a, b) {
  return Array.from({ length: 9 }, (_, index) => {
    const row = Math.floor(index / 3) * 3;
    const column = index % 3;
    return a[row] * b[column] + a[row + 1] * b[column + 3] + a[row + 2] * b[column + 6];
  });
}
