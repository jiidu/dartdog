import { RADIUS, pointToHit } from '../board.js';
import { findTip } from './dart-shape.js';
import { project } from './homography.js';
import { changedPixels, connectedGroups } from './image.js';

/**
 * Limits as shares of the watched area. A dart seen from the side covers about one percent
 * of the board; a hand or a bumped camera changes far more.
 */
const MIN_DART_SHARE = 0.0008;
const MAX_DART_SHARE = 0.08;
const MOTION_SHARE = 0.0004;

/** Unchanged frames before the picture is trusted: a dart wobbles for a moment on landing. */
const STILL_FRAMES = 4;
/** The picture has clearly less dart in it than before, so darts are being pulled out. */
const REMOVED_SHARE = 0.9;
/** Joins parts of a dart that are separated by a wire or a thin gap. */
const GROUP_REACH = 2;

/**
 * Follows the board frame by frame. `process` returns an event when something happened:
 * { type: 'dart', hit, tip } or { type: 'takeout' }.
 */
export class DartTracker {
  constructor({ width, height, boardToFrame, frameToBoard }) {
    this.width = width;
    this.frameToBoard = frameToBoard;
    this.region = boardRegion(width, height, frameToBoard, boardToFrame);
    this.minDart = this.region.length * MIN_DART_SHARE;
    this.maxDart = this.region.length * MAX_DART_SHARE;
    this.isWaitingTakeout = false;
    this.reset();
  }

  /** Forgets everything; the next still picture is taken as the empty board. */
  reset() {
    this.emptyBoard = null;
    this.reference = null;
    this.previous = null;
    this.stillFrames = 0;
    this.dartCount = 0;
    this.dartPixels = 0;
    this.isRemoving = false;
    this.status = 'preparing';
  }

  get hasDarts() {
    return this.dartCount > 0;
  }

  /** While waiting, changes are ignored until the board is empty again. */
  setWaitingTakeout(isWaiting) {
    this.isWaitingTakeout = isWaiting;
  }

  process(image) {
    const isStill = this.updateStillness(image);
    if (!isStill) {
      this.status = this.emptyBoard ? 'moving' : 'preparing';
      return null;
    }
    if (!this.emptyBoard) {
      this.acceptEmptyBoard(image);
      return null;
    }
    const dartPixels = changedPixels(image, this.emptyBoard, this.region).length;
    if (this.hasDarts && dartPixels < this.minDart / 2) {
      this.acceptEmptyBoard(image);
      return { type: 'takeout' };
    }
    return this.lookForDart(image, dartPixels);
  }

  updateStillness(image) {
    const { previous } = this;
    this.previous = image;
    if (!previous) {
      return false;
    }
    const moved = changedPixels(image, previous, this.region).length;
    this.stillFrames =
      moved > this.region.length * MOTION_SHARE ? 0 : this.stillFrames + 1;
    return this.stillFrames >= STILL_FRAMES;
  }

  acceptEmptyBoard(image) {
    this.emptyBoard = image;
    this.reference = image;
    this.dartCount = 0;
    this.dartPixels = 0;
    this.isRemoving = false;
    this.status = 'ready';
  }

  lookForDart(image, dartPixels) {
    if (this.hasDarts && dartPixels < this.dartPixels * REMOVED_SHARE) {
      this.isRemoving = true;
    }
    if (this.isRemoving || (this.isWaitingTakeout && this.hasDarts)) {
      this.status = 'takeout';
      return null;
    }
    const changed = changedPixels(image, this.reference, this.region);
    if (changed.length > this.maxDart) {
      this.status = 'blocked';
      return null;
    }
    this.status = 'ready';
    const groups = connectedGroups(changed, this.width, GROUP_REACH);
    if (groups.length === 0 || groups[0].length < this.minDart) {
      if (!this.hasDarts) {
        // Follow slow changes in the light.
        this.acceptEmptyBoard(image);
      }
      return null;
    }
    this.reference = image;
    this.dartCount += 1;
    this.dartPixels = dartPixels;
    const tip = findTip(groups);
    return { type: 'dart', tip, hit: pointToHit(project(this.frameToBoard, tip)) };
  }
}

/** Pixel indices inside the physical board, so that movement around it is ignored. */
function boardRegion(width, height, frameToBoard, boardToFrame) {
  const centre = project(boardToFrame, { x: 0, y: 0 });
  const horizonSide = (x, y) =>
    frameToBoard[6] * x + frameToBoard[7] * y + frameToBoard[8];
  const centreSide = Math.sign(horizonSide(centre.x, centre.y));
  const indices = [];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const point = project(frameToBoard, { x, y });
      // Beyond the horizon of the board plane the projection folds back onto the board.
      const isInFront = Math.sign(horizonSide(x, y)) === centreSide;
      if (isInFront && Math.hypot(point.x, point.y) <= RADIUS.board) {
        indices.push(y * width + x);
      }
    }
  }
  return Uint32Array.from(indices);
}
