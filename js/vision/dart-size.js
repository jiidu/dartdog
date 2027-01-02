/** How big a dart should look in the picture, and which way it may lean. */

import { limitToBoard } from './camera-pose.js';
import { project } from './homography.js';

/** Typical length outside the board, and the part of it where the pixels are centred. */
export const DART_LENGTH_MM = 145;
export const CENTRE_SHARE = 0.72;
/**
 * Darts are seldom straight in the board; some almost hang. Their tail may be this far aside, as a
 * share of the length. The nearer to the front the camera is, the more that turns the dart in the
 * picture, so the allowed angle grows between these limits.
 */
const MAX_SIDEWAYS = 0.8;
const LEAN_MARGIN = 1.5;
const LEAN_LIMITS = { min: (32 * Math.PI) / 180, max: (130 * Math.PI) / 180 };
/**
 * A dart comes down in an arc, so its tail stays higher than its point: about this much for every
 * millimetre out of the board, measured from real photos of several days.
 */
const TAIL_RISE = 0.2;
/** A dart cannot look longer than its whole length, at this lean to the side that shows it best. */
const LONGEST_DART_MM = 150;
const LONGEST_LEAN = (25 * Math.PI) / 180;
/** Room for a poor guess of where the dart is: nearer to the camera it looks bigger. */
const LONGEST_MARGIN = 1.35;
/** Half of the width of a barrel; pixels this close to a line support it. */
export const HALF_BARREL_MM = 3.5;

/** The direction from the point to the tail in the picture, for a dart that landed as usual. */
export function usualAngle({ lift }, base) {
  const start = lift(base, 0);
  const tail = lift(
    { x: base.x, y: base.y - TAIL_RISE * DART_LENGTH_MM },
    DART_LENGTH_MM,
  );
  return Math.atan2(tail.y - start.y, tail.x - start.x);
}

/** The most pixels that a dart can cover here, whatever way it leans. */
export function longestInPicture({ lift }, base) {
  const DIRECTIONS = 12;
  const start = lift(base, 0);
  const height = LONGEST_DART_MM * Math.cos(LONGEST_LEAN);
  const sideways = LONGEST_DART_MM * Math.sin(LONGEST_LEAN);
  const lengths = Array.from({ length: DIRECTIONS }, (_, index) => {
    const angle = (index * 2 * Math.PI) / DIRECTIONS;
    const x = base.x + Math.cos(angle) * sideways;
    const y = base.y + Math.sin(angle) * sideways;
    const tail = lift({ x, y }, height);
    return Math.hypot(tail.x - start.x, tail.y - start.y);
  });
  return Math.max(...lengths) * LONGEST_MARGIN;
}

/** `seenShare` is how much of its length a straight dart shows: 0 from the front, 1 from the side. */
export function largestLean(seenShare) {
  const angle = Math.atan2(MAX_SIDEWAYS, Math.min(1, seenShare));
  return Math.min(LEAN_LIMITS.max, Math.max(LEAN_LIMITS.min, angle * LEAN_MARGIN));
}

/** How long a dart looks when its tip is at this place of the picture. */
export function lengthInPicture({ lift, frameToBoard }, tip) {
  const base = limitToBoard(project(frameToBoard, tip));
  const start = lift(base, 0);
  const tail = lift(base, DART_LENGTH_MM);
  return Math.hypot(tail.x - start.x, tail.y - start.y);
}

/** The point is hidden or has the colour of the board: measure back from the flight. */
export function tipFromEnd({ end, direction }, view) {
  const ROUNDS = 8;
  let tip = view.lift({ x: 0, y: 0 }, 0);
  for (let round = 0; round < ROUNDS; round += 1) {
    const length = lengthInPicture(view, tip);
    tip = { x: end.x - direction.x * length, y: end.y - direction.y * length };
  }
  return tip;
}

export function pixelsPerMm({ lift }, base) {
  const STEP_MM = 10;
  const here = lift(base, 0);
  const right = lift({ x: base.x + STEP_MM, y: base.y }, 0);
  const down = lift({ x: base.x, y: base.y + STEP_MM }, 0);
  const across = Math.hypot(right.x - here.x, right.y - here.y);
  const along = Math.hypot(down.x - here.x, down.y - here.y);
  return Math.max(across, along) / STEP_MM;
}
