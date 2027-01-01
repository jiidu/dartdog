import { RADIUS, likelyHits, rankedHits } from '../board.js';
import { CALIBRATION_MARKS } from './calibration.js';
import { createLift } from './camera-pose.js';
import { findBoardAgain, findNudge, matchingShare, moveImage } from './camera-move.js';
import { findTip } from './dart-shape.js';
import { homographyFromPoints, project } from './homography.js';
import {
  ColorDifference,
  compareGray,
  connectedGroups,
  FrameAverage,
  toBlurredColor,
  toBlurredGray,
} from './image.js';
import { Steadier, edgeTolerance } from './steady.js';
import { lensOf } from './zoom.js';

/**
 * Limits as shares of the watched area. A dart seen from the side covers about one percent
 * of the board; a hand or a bumped camera changes far more.
 */
const MIN_DART_SHARE = 0.0008;
const MAX_DART_SHARE = 0.08;
const MOTION_SHARE = 0.0004;
/** The largest piece of a dart has at least this share of the smallest dart. */
const MAIN_PIECE_SHARE = 0.4;
/** Pieces of one dart are at most this far from each other, as a share of the board's radius. */
const DART_REACH_SHARE = 0.35;

/**
 * A pixel has changed when it differs by several times the noise of this camera in this light.
 * The limits cover a perfect picture and one that is too noisy for finding darts.
 */
const NOISE_FACTOR = 5;
const MIN_THRESHOLD = 14;
const MAX_THRESHOLD = 34;
/** Weight of the newest frame in the running estimate of the noise. */
const NOISE_LEARNING = 0.2;

/** Unchanged frames before the picture is trusted: a dart wobbles for a moment on landing. */
const STILL_FRAMES = 4;
/** A dart is gone when this share of the pixels that it changed looks like the empty board. */
const GONE_SHARE = 0.6;
/** Only this share of a dart, from the point on, tells if it is there: the flight may drop off. */
const LASTING_SHARE = 0.55;
/** Movement over this share of the board is a hand; a falling dart covers much less. */
const HAND_SHARE = 0.05;
/** A still picture is examined when it settles and then only now and then, to save power. */
const FRAMES_BETWEEN_LOOKS = 8;
/** Pieces this small are noise; the largest ones are the parts of the dart. */
const MIN_PIECE_PIXELS = 6;
/** Darts hide at most about a tenth of the edges; if more are missing the camera may have turned. */
const STEADY_SHARE = 0.9;
/** With fewer edges than this in place, the whole board is searched. It is slow, so not for long. */
const LOST_SHARE = 0.72;
const MAX_SEARCHES = 4;
/** Joins parts of a dart that are separated by a wire or a thin gap. */
const GROUP_REACH = 2;

/**
 * Follows the board frame by frame. `process` returns an event when something happened:
 * { type: 'dart', hit, options, tip, pieces }, { type: 'fallen', index } when a dart drops from the board by
 * itself, { type: 'takeout' } when the darts have been pulled out, or { type: 'moved', movement,
 * mapping } when the camera has been bumped and the board was found at its new place. `options` has more than one hit when
 * the point is so close to a wire, or so badly seen, that `hit` is only the best guess. `pieces` are
 * the pixels where the dart shows.
 */
export class DartTracker {
  constructor({
    width,
    height,
    boardToFrame,
    frameToBoard,
    lens = lensOf(width, height),
  }) {
    this.width = width;
    this.height = height;
    this.lens = lens;
    this.isWaitingTakeout = false;
    this.average = new FrameAverage(width * height);
    this.setView({ boardToFrame, frameToBoard });
    this.reset();
  }

  setView({ boardToFrame, frameToBoard }) {
    const { width, height } = this;
    this.boardToFrame = boardToFrame;
    this.frameToBoard = frameToBoard;
    this.view = {
      width,
      height,
      frameToBoard,
      lift: createLift(boardToFrame, this.lens),
    };
    this.region = boardRegion(width, height, frameToBoard, boardToFrame);
    this.isBoard = new Uint8Array(width * height);
    this.region.forEach((pixel) => {
      this.isBoard[pixel] = 1;
    });
    this.dartRegion = dartRegion(width, height, this.view);
    this.minDart = this.region.length * MIN_DART_SHARE;
    this.maxDart = this.region.length * MAX_DART_SHARE;
    this.dartReach = Math.sqrt(this.region.length / Math.PI) * DART_REACH_SHARE;
    this.steadier = new Steadier(width, height, this.region);
  }

  /** Forgets everything; the next still picture is taken as the empty board. */
  reset() {
    this.emptyBoard = null;
    this.reference = null;
    this.previous = null;
    this.stillFrames = 0;
    this.threshold = MAX_THRESHOLD;
    this.noise = null;
    this.darts = [];
    this.peakMotion = 0;
    this.searches = 0;
    this.isRemoving = false;
    this.status = 'preparing';
  }

  get hasDarts() {
    return this.darts.length > 0;
  }

  /** While waiting, changes are ignored until the board is empty again. */
  setWaitingTakeout(isWaiting) {
    this.isWaitingTakeout = isWaiting;
  }

  /** `rgba` are the pixels of one camera frame. */
  process(rgba) {
    const isStill = this.updateStillness(toBlurredGray(rgba, this.width, this.height));
    if (this.stillFrames === 0) {
      this.average.clear();
      this.searches = 0;
    }
    this.average.add(rgba);
    if (!isStill) {
      this.status = this.emptyBoard ? 'moving' : 'preparing';
      return null;
    }
    if ((this.stillFrames - STILL_FRAMES) % FRAMES_BETWEEN_LOOKS !== 0) {
      return null;
    }
    const image = toBlurredColor(this.average.take(), this.width, this.height);
    if (!this.emptyBoard) {
      this.acceptEmptyBoard(image);
      return null;
    }
    const steady = this.steadier.align(image);
    const movement = this.findMovement(image, steady);
    if (movement) {
      // The darts may have been pulled out as well, so the motion is remembered for the next look.
      return this.followCamera(image, movement);
    }
    const event = this.examine(steady);
    this.peakMotion = 0;
    return event;
  }

  /** Null when the camera has not moved, or when something hides the board. */
  findMovement(image, steady) {
    const share = matchingShare(this.steadier.residuals(steady));
    if (share >= STEADY_SHARE) {
      return null;
    }
    const { edges } = this.steadier;
    const nudge = findNudge(image, edges, this, share);
    if (nudge || share >= LOST_SHARE || this.searches >= MAX_SEARCHES) {
      return nudge;
    }
    this.searches += 1;
    return findBoardAgain(image, edges, this);
  }

  /**
   * Moves everything that is remembered to the new view. Darts stand out from the board, so they do
   * not move like it: the new picture is taken as such as the one where they are.
   */
  followCamera(image, movement) {
    const { width, height } = this;
    const marks = CALIBRATION_MARKS.map(({ board }) => board);
    const corners = marks.map((mark) =>
      project(movement, project(this.boardToFrame, mark)),
    );
    const mapping = {
      boardToFrame: homographyFromPoints(marks, corners),
      frameToBoard: homographyFromPoints(corners, marks),
    };
    this.setView(mapping);
    const empty = moveImage(
      this.emptyBoard.pixels,
      movement,
      image,
      this.isBoard,
      width,
      height,
    );
    this.emptyBoard = this.toReference(empty);
    this.reference = this.hasDarts ? this.toReference(image) : this.emptyBoard;
    this.steadier.setReference(empty);
    this.darts = this.darts.map((pixels) => this.movePixels(pixels, movement));
    this.status = 'ready';
    return { type: 'moved', movement, mapping };
  }

  movePixels(pixels, movement) {
    const { width, height } = this;
    return pixels
      .map((pixel) =>
        project(movement, { x: pixel % width, y: Math.floor(pixel / width) }),
      )
      .map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }))
      .filter(({ x, y }) => x >= 0 && y >= 0 && x < width && y < height)
      .map(({ x, y }) => y * width + x);
  }

  examine(image) {
    const fromEmpty = new ColorDifference(image, this.emptyBoard, this.region);
    const isGone = this.darts.map((pixels) => this.isDartGone(pixels, fromEmpty));
    const goneCount = isGone.filter(Boolean).length;
    // Darts fall one at a time, so several gone at once were pulled out between two looks.
    const arePulled = this.peakMotion > HAND_SHARE || goneCount > 1 || this.isRemoving;
    if (goneCount > 0 && arePulled) {
      this.isRemoving = true;
      if (isGone.includes(false)) {
        this.status = 'takeout';
        return null;
      }
      this.acceptEmptyBoard(image);
      return { type: 'takeout' };
    }
    if (goneCount > 0) {
      return this.forgetFallenDart(image, isGone.lastIndexOf(true));
    }
    return this.lookForDart(image, fromEmpty);
  }

  isDartGone(pixels, fromEmpty) {
    const same = pixels.filter((pixel) => fromEmpty.at(pixel) <= this.threshold).length;
    return same > pixels.length * GONE_SHARE;
  }

  forgetFallenDart(image, index) {
    this.darts.splice(index, 1);
    this.reference = this.toReference(image);
    if (!this.hasDarts) {
      this.acceptEmptyBoard(image);
    }
    this.status = 'ready';
    return { type: 'fallen', index };
  }

  updateStillness(gray) {
    const { previous } = this;
    this.previous = gray;
    if (!previous) {
      return false;
    }
    const { changedShare, noise } = compareGray(
      gray,
      previous,
      this.region,
      this.threshold,
    );
    const isMoving = changedShare > MOTION_SHARE;
    this.stillFrames = isMoving ? 0 : this.stillFrames + 1;
    this.peakMotion = Math.max(this.peakMotion, changedShare);
    if (!isMoving) {
      this.learnNoise(noise);
    }
    return this.stillFrames >= STILL_FRAMES;
  }

  learnNoise(noise) {
    this.noise =
      this.noise === null ? noise : this.noise + (noise - this.noise) * NOISE_LEARNING;
    this.threshold = Math.min(
      MAX_THRESHOLD,
      Math.max(MIN_THRESHOLD, this.noise * NOISE_FACTOR),
    );
  }

  compare(image, reference) {
    const difference = new ColorDifference(image, reference, this.region);
    return { difference, pixels: difference.changedPixels(this.region, this.threshold) };
  }

  acceptEmptyBoard(image) {
    this.emptyBoard = this.toReference(image);
    this.reference = this.emptyBoard;
    this.steadier.setReference(image);
    this.darts = [];
    this.isRemoving = false;
    this.status = 'ready';
  }

  lookForDart(image, fromEmpty) {
    if (this.isRemoving || (this.isWaitingTakeout && this.hasDarts)) {
      this.status = 'takeout';
      return null;
    }
    const { difference, pixels: changed } = this.compare(image, this.reference);
    if (changed.length > this.maxDart) {
      this.status = 'blocked';
      return null;
    }
    this.status = 'ready';
    const groups = this.dartGroups(difference, fromEmpty);
    const nearby = this.piecesOfDart(groups);
    if (nearby.length < this.minDart) {
      if (!this.hasDarts) {
        // Follow slow changes in the light.
        this.acceptEmptyBoard(image);
      }
      return null;
    }
    const pieces = groups.filter((group) => group.length >= MIN_PIECE_PIXELS);
    const evidence = { difference, threshold: this.threshold };
    const { tip, options } = this.scoreTip(findTip(pieces, evidence, this.view));
    this.reference = this.toReference(image);
    this.darts.push(this.lastingPixels(pieces.flat(), tip));
    return { type: 'dart', tip, hit: options[0], options, pieces: nearby };
  }

  scoreTip({ tip, alternatives, places }) {
    const toBoard = (point) => project(this.frameToBoard, point);
    if (!places) {
      return { tip, options: rankedHits([tip, ...alternatives].map(toBoard)) };
    }
    const hits = likelyHits(
      places.map((place) => ({
        ...toBoard(place),
        weight: place.weight,
        inFrame: place,
      })),
    );
    return { tip: hits[0].point.inFrame, options: hits.map(({ hit }) => hit) };
  }

  lastingPixels(pixels, tip) {
    const distances = pixels.map(({ x, y }) => Math.hypot(x - tip.x, y - tip.y));
    const farthest = distances.reduce((a, b) => Math.max(a, b), 0);
    return pixels
      .filter((_, index) => distances[index] < farthest * LASTING_SHARE)
      .map(({ x, y }) => y * this.width + x);
  }

  toReference(pixels) {
    return { pixels, tolerance: edgeTolerance(pixels, this.width, this.height) };
  }

  /**
   * A dart over fields of its own colour shows only in pieces, so the ones around the largest are
   * counted with it. Noise is spread over the board and has no large piece, so it gives nothing.
   */
  piecesOfDart(groups) {
    if (groups.length === 0 || groups[0].length < this.minDart * MAIN_PIECE_SHARE) {
      return [];
    }
    const middle = middleOf(groups[0]);
    const pieces = groups.filter((group) => {
      const { x, y } = middleOf(group);
      const isPiece = group.length >= MIN_PIECE_PIXELS;
      return isPiece && Math.hypot(x - middle.x, y - middle.y) < this.dartReach;
    });
    return pieces.flat();
  }

  /** Changed areas, starting from the largest one that touches the board. */
  dartGroups(difference, fromEmpty) {
    const changed = difference
      .changedPixels(this.dartRegion, this.threshold)
      // Where the empty board shows again, an earlier dart has lost its flight or moved.
      .filter((pixel) => fromEmpty.at(pixel) > this.threshold);
    const groups = connectedGroups(changed, this.width, GROUP_REACH);
    const main = groups.findIndex((group) =>
      group.some(({ x, y }) => this.isBoard[y * this.width + x] === 1),
    );
    return main === -1
      ? []
      : [groups[main], ...groups.filter((_, index) => index !== main)];
  }
}

/**
 * Pixels where a dart in the scoring area can be seen. From the side the flights show far outside
 * the board. People may move there too, so only the board itself is watched for movement.
 */
function dartRegion(width, height, { lift }) {
  const HEIGHTS_MM = [0, 30, 60, 90, 120, 150];
  const marks = CALIBRATION_MARKS.map((mark) => mark.board);
  const isInRegion = new Uint8Array(width * height);
  for (const heightMm of HEIGHTS_MM) {
    const lifted = marks.map((mark) => lift(mark, heightMm));
    const toPlane = homographyFromPoints(lifted, marks);
    const fromPlane = homographyFromPoints(marks, lifted);
    if (toPlane && fromPlane) {
      boardRegion(width, height, toPlane, fromPlane).forEach((pixel) => {
        isInRegion[pixel] = 1;
      });
    }
  }
  return Uint32Array.from(isInRegion.keys()).filter((pixel) => isInRegion[pixel] === 1);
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

function middleOf(group) {
  const sum = (key) => group.reduce((total, pixel) => total + pixel[key], 0);
  return { x: sum('x') / group.length, y: sum('y') / group.length };
}
