/** Where a dart points in the picture, worked out from how the board is seen. */
import { RADIUS } from '../board.js';
import { project } from './homography.js';

/** Focal length in picture widths: the range of ordinary cameras, and a typical one. */
const MIN_FOCAL = 0.5;
const MAX_FOCAL = 2.5;
const TYPICAL_FOCAL = 0.85;
/**
 * How much nearer one side of the board must be than the middle before the focal length can be
 * measured. Below this, half a pixel of error in the alignment would spoil the result.
 */
const MIN_PERSPECTIVE = 0.06;

/**
 * Returns a function that gives the picture position of a point `height` millimetres in front
 * of the board, straight out from the board point { x, y }.
 */
export function createLift(boardToFrame, width, height) {
  const centre = { x: width / 2, y: height / 2 };
  const focal = focalLength(boardToFrame, centre, width);
  const column = (index) => [
    (boardToFrame[index] - centre.x * boardToFrame[index + 6]) / focal,
    (boardToFrame[index + 3] - centre.y * boardToFrame[index + 6]) / focal,
    boardToFrame[index + 6],
  ];
  const [right, down, origin] = [0, 1, 2].map(column);
  const scale = (Math.hypot(...right) + Math.hypot(...down)) / 2;
  const normal = cross(right, down).map((value) => value / (scale * scale));
  // The third row of the mapping is positive in front of the camera, so smaller is closer.
  const outward = normal[2] < 0 ? 1 : -1;

  return (point, lift) => {
    const [x, y, z] = [0, 1, 2].map(
      (axis) =>
        right[axis] * point.x +
        down[axis] * point.y +
        origin[axis] +
        normal[axis] * outward * scale * lift,
    );
    return { x: centre.x + (focal * x) / z, y: centre.y + (focal * y) / z };
  };
}

/** The board's axes are perpendicular and equally long, which fixes the focal length. */
function focalLength(h, centre, width) {
  const [a, b] = [0, 1].map((i) => ({
    x: h[i] - centre.x * h[i + 6],
    y: h[i + 3] - centre.y * h[i + 6],
    z: h[i + 6],
  }));
  const perpendicular = { up: -(a.x * b.x + a.y * b.y), down: a.z * b.z };
  const equal = {
    up: a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y,
    down: b.z * b.z - a.z * a.z,
  };
  const best =
    Math.abs(perpendicular.down) > Math.abs(equal.down) ? perpendicular : equal;
  const focal = Math.sqrt(best.up / best.down);
  const perspective = Math.hypot(a.z, b.z) * RADIUS.doubleOuter;
  const isPlausible =
    perspective > MIN_PERSPECTIVE &&
    focal > width * MIN_FOCAL &&
    focal < width * MAX_FOCAL;
  // Seen straight from the front, the focal length does not show, and does not matter much.
  return isPlausible ? focal : width * TYPICAL_FOCAL;
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/**
 * The dart whose pixels are centred at `middle`: the board point where it is probably stuck, and
 * its direction and length in the picture. Found by repeated correction from the bull, because the
 * board point behind the flight can be far outside the board when seen from the side.
 */
export function estimateDart({ lift, frameToBoard }, middle, dartLength, centreShare) {
  const ROUNDS = 8;
  let base = { x: 0, y: 0 };
  let vector = null;
  for (let round = 0; round < ROUNDS; round += 1) {
    const tip = lift(base, 0);
    const tail = lift(base, dartLength);
    vector = { x: tail.x - tip.x, y: tail.y - tip.y };
    base = limitToBoard(
      project(frameToBoard, {
        x: middle.x - vector.x * centreShare,
        y: middle.y - vector.y * centreShare,
      }),
    );
  }
  return { base, vector };
}

/** A dart that is stuck cannot be outside the board, even if its flight is seen there. */
export function limitToBoard(point) {
  const radius = Math.hypot(point.x, point.y);
  const scale = Math.min(1, RADIUS.doubleOuter / radius);
  return radius === 0 ? point : { x: point.x * scale, y: point.y * scale };
}

/** Share of a dart's length that must show as seen from the side: about 17 degrees. */
const MIN_SIDE_VIEW = 0.3;

/** True when the camera is so straight in front that the flights hide the points. */
export function isTooStraight({ boardToFrame }, width, height) {
  const LENGTH_MM = 100;
  const lift = createLift(boardToFrame, width, height);
  const base = lift({ x: 0, y: 0 }, 0);
  const top = lift({ x: 0, y: 0 }, LENGTH_MM);
  const sizes = [lift({ x: LENGTH_MM, y: 0 }, 0), lift({ x: 0, y: LENGTH_MM }, 0)].map(
    ({ x, y }) => Math.hypot(x - base.x, y - base.y),
  );
  return Math.hypot(top.x - base.x, top.y - base.y) < Math.max(...sizes) * MIN_SIDE_VIEW;
}
