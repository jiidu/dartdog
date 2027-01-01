import { RADIUS, SECTOR_ANGLE, polarToPoint } from '../board.js';
import { homographyFromPoints } from './homography.js';

/**
 * Wire crossings on the outer edge of the double ring. They are easy to see in the picture
 * and far apart, which keeps the mapping accurate over the whole board.
 */
export const CALIBRATION_MARKS = [
  { label: '20 | 1', quarter: 0 },
  { label: '6 | 10', quarter: 90 },
  { label: '3 | 19', quarter: 180 },
  { label: '11 | 14', quarter: 270 },
].map(({ label, quarter }) => ({
  label,
  board: polarToPoint(RADIUS.doubleOuter, quarter + SECTOR_ANGLE / 2),
}));

/** Handle positions are fractions of the picture size, so any resolution can reuse them. */
export function defaultHandles(aspectRatio) {
  const RADIUS_OF_SHORTER_SIDE = 0.38;
  const radius = RADIUS_OF_SHORTER_SIDE * Math.min(1, aspectRatio);
  return CALIBRATION_MARKS.map(({ board }) => ({
    x: 0.5 + ((board.x / RADIUS.doubleOuter) * radius) / aspectRatio,
    y: 0.5 + (board.y / RADIUS.doubleOuter) * radius,
  }));
}

export function isValidHandles(handles) {
  return (
    Array.isArray(handles) &&
    handles.length === CALIBRATION_MARKS.length &&
    handles.every((handle) => Number.isFinite(handle?.x) && Number.isFinite(handle?.y))
  );
}

/** Null when the handles do not form a proper quadrilateral. */
export function mappingFromHandles(handles, width, height) {
  if (!isConvex(handles)) {
    return null;
  }
  const board = CALIBRATION_MARKS.map((mark) => mark.board);
  const frame = handles.map(({ x, y }) => ({ x: x * width, y: y * height }));
  const boardToFrame = homographyFromPoints(board, frame);
  const frameToBoard = homographyFromPoints(frame, board);
  return boardToFrame && frameToBoard && { boardToFrame, frameToBoard };
}

/** The marks run clockwise, so every corner has to turn the same way. */
function isConvex(points) {
  const MIN_TURN = 1e-4;
  return points.every((point, index) => {
    const next = points[(index + 1) % points.length];
    const afterNext = points[(index + 2) % points.length];
    const turn =
      (next.x - point.x) * (afterNext.y - next.y) -
      (next.y - point.y) * (afterNext.x - next.x);
    return turn > MIN_TURN;
  });
}
