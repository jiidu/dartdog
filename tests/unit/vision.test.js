import assert from 'node:assert/strict';
import test from 'node:test';
import { hitLabel, polarToPoint } from '../../js/board.js';
import { defaultHandles, mappingFromHandles } from '../../js/vision/calibration.js';
import { project } from '../../js/vision/homography.js';
import { DartTracker } from '../../js/vision/tracker.js';

const WIDTH = 960;
const HEIGHT = 540;
const FRAMES_TO_SETTLE = 6;

/** Handles as seen by a camera that looks at the board at an angle. */
const HANDLES = [
  { x: 0.55, y: 0.14 },
  { x: 0.7, y: 0.6 },
  { x: 0.46, y: 0.9 },
  { x: 0.29, y: 0.42 },
];
const mapping = mappingFromHandles(HANDLES, WIDTH, HEIGHT);

/** Repeatable noise, so a failure can be reproduced. */
function createNoise() {
  let seed = 1;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647 - 0.5) * 12;
  };
}
const noise = createNoise();

/** Empty boards with different noise, drawn once because that is slow. */
const EMPTY_BOARDS = Array.from({ length: 4 }, emptyBoard);
let frameNumber = 0;

/** Alternating dark and light sectors. */
function emptyBoard() {
  const image = new Uint8Array(WIDTH * HEIGHT);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const point = project(mapping.frameToBoard, { x, y });
      const sector = Math.floor((Math.atan2(point.y, point.x) / Math.PI) * 10 + 10.5);
      image[y * WIDTH + x] = (sector % 2 ? 60 : 180) + noise();
    }
  }
  return image;
}

function frame(darts = [], hasHand = false, brightness = 0) {
  frameNumber += 1;
  const empty = EMPTY_BOARDS[frameNumber % EMPTY_BOARDS.length];
  const image = empty.map((level) => level + brightness);
  darts.forEach((dart) => drawDart(image, dart));
  if (hasHand) {
    for (let y = 100; y < 400; y += 1) {
      image.fill(120, y * WIDTH + 300, y * WIDTH + 560);
    }
  }
  return image;
}

/** 110 pixels long towards the upper right: thin point and barrel, wide flight. */
function drawDart(image, boardPoint) {
  const tip = project(mapping.boardToFrame, boardPoint);
  for (let along = 0; along < 110; along += 0.5) {
    const halfWidth = along < 75 ? 2 + along / 40 : 11;
    for (let across = -halfWidth; across <= halfWidth; across += 0.5) {
      const x = Math.round(tip.x + along * 0.8 + across * 0.6);
      const y = Math.round(tip.y - along * 0.6 + across * 0.8);
      if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) {
        image[y * WIDTH + x] = 245;
      }
    }
  }
}

function settle(tracker, ...scene) {
  const events = [];
  for (let i = 0; i < FRAMES_TO_SETTLE; i += 1) {
    events.push(tracker.process(frame(...scene)));
  }
  return events
    .filter(Boolean)
    .map((event) => (event.hit ? hitLabel(event.hit) : event.type));
}

function readyTracker() {
  const tracker = new DartTracker({ width: WIDTH, height: HEIGHT, ...mapping });
  assert.deepEqual(settle(tracker), []);
  assert.equal(tracker.status, 'ready');
  return tracker;
}

const T20 = polarToPoint(103, 0);
const D6 = polarToPoint(166, 90);
const S3 = polarToPoint(130, 180);

test('mapping round trip', () => {
  const back = project(mapping.frameToBoard, project(mapping.boardToFrame, T20));
  assert.ok(Math.hypot(back.x - T20.x, back.y - T20.y) < 1e-6);
});

test('crossed handles are rejected, default handles are accepted', () => {
  const [a, b, c, d] = HANDLES;
  assert.equal(mappingFromHandles([b, a, c, d], WIDTH, HEIGHT), null);
  assert.ok(mappingFromHandles(defaultHandles(16 / 9), WIDTH, HEIGHT));
});

test('three darts are scored once each and then taken out', () => {
  const tracker = readyTracker();
  assert.deepEqual(settle(tracker, [T20]), ['T20']);
  assert.deepEqual(settle(tracker, [T20]), []);
  assert.deepEqual(settle(tracker, [T20, D6]), ['D6']);
  assert.deepEqual(settle(tracker, [T20, D6, S3]), ['3']);
  assert.deepEqual(settle(tracker, [T20, D6, S3], true), []);
  assert.deepEqual(settle(tracker, [T20]), [], 'pulling darts out must not score');
  assert.deepEqual(settle(tracker), ['takeout']);
  assert.deepEqual(settle(tracker, [S3]), ['3']);
});

test('a hand and a change of exposure do not score', () => {
  const tracker = readyTracker();
  assert.deepEqual(settle(tracker, [], true), []);
  assert.equal(tracker.status, 'blocked');
  assert.deepEqual(settle(tracker, [], false, 35), []);
  assert.deepEqual(settle(tracker, [D6], false, 35), ['D6']);
});

test('nothing scores while waiting for the darts to be taken out', () => {
  const tracker = readyTracker();
  settle(tracker, [T20]);
  tracker.setWaitingTakeout(true);
  assert.deepEqual(settle(tracker, [T20, D6]), []);
  assert.deepEqual(settle(tracker), ['takeout']);
});

test('accuracy over the whole board', () => {
  const tracker = readyTracker();
  const misses = [];
  for (let degrees = 0; degrees < 360; degrees += 18) {
    for (const [radius, prefix] of [
      [60, ''],
      [103, 'T'],
      [166, 'D'],
    ]) {
      const [label] = settle(tracker, [polarToPoint(radius, degrees)]);
      assert.deepEqual(settle(tracker), ['takeout']);
      const matches = prefix ? label?.startsWith(prefix) : /^\d+$/.test(label);
      if (!matches) {
        misses.push(`${degrees} deg ${radius} mm: ${label}`);
      }
    }
  }
  assert.deepEqual(misses, []);
});
