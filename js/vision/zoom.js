/**
 * Zooms in on the board: only the part of the camera picture with the board and its darts is used,
 * so that a board seen from far away keeps all the detail that the camera has of it.
 *
 * A view is { x, y, width, height } as shares of the whole picture.
 */
import { RADIUS, polarToPoint } from '../board.js';
import { createLift } from './camera-pose.js';

export const WHOLE_PICTURE = Object.freeze({ x: 0, y: 0, width: 1, height: 1 });

/** Flights reach this far from the board, and are needed for finding the point. */
const DART_REACH_MM = 150;
/** Room for a camera that is bumped, as a share of the size of the view. */
const MARGIN_SHARE = 0.12;
const STEP_DEGREES = 15;

/** Where the lens points and how wide the whole picture is, in the pixels of a zoomed frame. */
export function lensOf(width, height, view = WHOLE_PICTURE) {
  return {
    centre: {
      x: ((0.5 - view.x) / view.width) * width,
      y: ((0.5 - view.y) / view.height) * height,
    },
    pictureWidth: width / view.width,
  };
}

/** The part of the whole picture where the board and the darts in it are seen. */
export function viewAround({ boardToFrame }, width, height) {
  const lift = createLift(boardToFrame, lensOf(width, height));
  const directions = Array.from(
    { length: 360 / STEP_DEGREES },
    (_, index) => index * STEP_DEGREES,
  );
  const points = directions.flatMap((degrees) => [
    lift(polarToPoint(RADIUS.board, degrees), 0),
    lift(polarToPoint(RADIUS.doubleOuter, degrees), DART_REACH_MM),
  ]);
  const x = rangeWithMargin(points.map((point) => point.x / width));
  const y = rangeWithMargin(points.map((point) => point.y / height));
  return { x: x.start, y: y.start, width: x.size, height: y.size };
}

function rangeWithMargin(shares) {
  const smallest = Math.min(...shares);
  const largest = Math.max(...shares);
  const margin = (largest - smallest) * MARGIN_SHARE;
  const start = Math.max(0, smallest - margin);
  const end = Math.min(1, largest + margin);
  return { start, size: end - start };
}

/** Points of the whole picture as shares of the view. */
export function toView(points, view) {
  return points.map(({ x, y }) => ({
    x: (x - view.x) / view.width,
    y: (y - view.y) / view.height,
  }));
}

/** Points of the view as shares of the whole picture. */
export function fromView(points, view) {
  return points.map(({ x, y }) => ({
    x: view.x + x * view.width,
    y: view.y + y * view.height,
  }));
}
