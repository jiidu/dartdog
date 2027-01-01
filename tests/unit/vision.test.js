import assert from 'node:assert/strict';
import test from 'node:test';
import { hitLabel, pointToHit, polarToPoint } from '../../js/board.js';
import {
  CALIBRATION_MARKS,
  defaultHandles,
  mappingFromHandles,
} from '../../js/vision/calibration.js';
import { createLift, isTooStraight } from '../../js/vision/camera-pose.js';
import { likelyPositions } from '../../js/vision/dart-model.js';
import { findTip } from '../../js/vision/dart-shape.js';
import { project } from '../../js/vision/homography.js';
import { levelAt } from '../../js/vision/steady.js';
import { DartTracker } from '../../js/vision/tracker.js';
import { fromView, lensOf, toView, viewAround } from '../../js/vision/zoom.js';

const WIDTH = 960;
const HEIGHT = 540;
const FRAMES_TO_SETTLE = 6;

/** The board as seen by a camera 45 degrees to the side, 600 mm away. */
const HANDLES = handlesFromSide(45);

function handlesFromSide(degrees) {
  const DISTANCE = 600;
  const FOCAL = 800;
  const radians = (degrees * Math.PI) / 180;
  return CALIBRATION_MARKS.map(({ board }) => {
    const depth = DISTANCE + board.x * Math.sin(radians);
    return {
      x: 0.5 + (FOCAL * board.x * Math.cos(radians)) / depth / WIDTH,
      y: 0.5 + (FOCAL * board.y) / depth / HEIGHT,
    };
  });
}

const mapping = mappingFromHandles(HANDLES, WIDTH, HEIGHT);
const lift = createLift(mapping.boardToFrame, lensOf(WIDTH, HEIGHT));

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

/** Alternating dark and light sectors, as the RGBA pixels of a camera frame. */
function emptyBoard() {
  const image = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const point = project(mapping.frameToBoard, { x, y });
      const sector = Math.floor((Math.atan2(point.y, point.x) / Math.PI) * 10 + 10.5);
      setPixel(image, x, y, (sector % 2 ? 60 : 180) + noise());
    }
  }
  return image;
}

function frame(darts = [], hasHand = false, brightness = 0) {
  frameNumber += 1;
  const empty = EMPTY_BOARDS[frameNumber % EMPTY_BOARDS.length];
  const image =
    brightness === 0 ? empty.slice() : empty.map((level) => level + brightness);
  darts.forEach((dart) => drawDart(image, dart));
  if (hasHand) {
    for (let y = 100; y < 400; y += 1) {
      image.fill(120, (y * WIDTH + 300) * 4, (y * WIDTH + 560) * 4);
    }
  }
  return image;
}

/** `lean` tells how far aside the dart goes for each millimetre out of the board. */
function leaned({ x, y, lean = { x: 0, y: 0 } }, height) {
  return { x: x + lean.x * height, y: y + lean.y * height };
}

/** Point, barrel and flight as the camera sees them. */
function drawDart(image, boardPoint) {
  const FLIGHT_START = 110;
  const length = boardPoint.hasLostFlight ? FLIGHT_START : 145;
  for (let height = 0; height < length; height += 0.5) {
    const { x, y } = lift(leaned(boardPoint, height), height);
    const radius = height < 30 ? 1 : height < FLIGHT_START ? 3 : 13;
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const column = Math.round(x + dx);
        const row = Math.round(y + dy);
        const isInside = column >= 0 && column < WIDTH && row >= 0 && row < HEIGHT;
        if (isInside && Math.hypot(dx, dy) <= radius) {
          setPixel(image, column, row, 245);
        }
      }
    }
  }
}

function setPixel(image, x, y, level) {
  const i = (y * WIDTH + x) * 4;
  image[i] = level;
  image[i + 1] = level;
  image[i + 2] = level;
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

/** The picture of a camera that has turned around its axis and moved `shift` pixels aside. */
function turned(image, degrees, shift) {
  const MARGIN = 2;
  const cos = Math.cos((degrees * Math.PI) / 180);
  const sin = Math.sin((degrees * Math.PI) / 180);
  const result = image.slice();
  for (let row = 0; row < HEIGHT; row += 1) {
    for (let column = 0; column < WIDTH; column += 1) {
      const x = column - WIDTH / 2 - shift;
      const y = row - HEIGHT / 2;
      const fromX = WIDTH / 2 + x * cos + y * sin;
      const fromY = HEIGHT / 2 - x * sin + y * cos;
      const isInside =
        Math.min(fromX, fromY) >= MARGIN &&
        fromX < WIDTH - MARGIN &&
        fromY < HEIGHT - MARGIN;
      if (isInside) {
        setPixel(result, column, row, levelAt(image, WIDTH, 0, fromX, fromY));
      }
    }
  }
  return result;
}

/** Long enough for two looks, because the first one only finds the new place of the board. */
function settleTurned(tracker, { degrees, shift }, darts) {
  const FRAMES = 14;
  const events = [];
  for (let i = 0; i < FRAMES; i += 1) {
    events.push(tracker.process(turned(frame(darts), degrees, shift)));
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

test('the default handles are round and inside the picture, also when it is upright', () => {
  for (const aspectRatio of [16 / 9, 1, 9 / 16]) {
    const handles = defaultHandles(aspectRatio);
    const xs = handles.map(({ x }) => x);
    const ys = handles.map(({ y }) => y);
    const width = (Math.max(...xs) - Math.min(...xs)) * aspectRatio;
    const height = Math.max(...ys) - Math.min(...ys);
    assert.ok(Math.abs(width - height) < 1e-9);
    assert.ok([...xs, ...ys].every((share) => share > 0 && share < 1));
  }
});

test('warns only when the camera is straight in front', () => {
  const isStraight = (degrees) =>
    isTooStraight(
      mappingFromHandles(handlesFromSide(degrees), WIDTH, HEIGHT),
      lensOf(WIDTH, HEIGHT),
    );
  assert.equal(isStraight(0), true);
  assert.equal(isStraight(30), false);
  assert.equal(isStraight(70), false);
});

test('a zoomed view has the whole board, and points keep their places', () => {
  const view = viewAround(mapping, WIDTH, HEIGHT);
  const edge = project(mapping.boardToFrame, polarToPoint(225, 90));
  const [inView] = toView([{ x: edge.x / WIDTH, y: edge.y / HEIGHT }], view);
  assert.ok(view.width < 0.9 && view.x >= 0 && view.x + view.width <= 1);
  assert.ok(inView.x > 0 && inView.x < 1);
  const [back] = fromView([inView], view);
  assert.ok(Math.hypot(back.x - edge.x / WIDTH, back.y - edge.y / HEIGHT) < 1e-9);
});

test('a dart points to the same place when the picture is zoomed', () => {
  const view = { x: 0.2, y: 0.1, width: 0.5, height: 0.8 };
  const SCALE = 1.5;
  const size = {
    width: WIDTH * view.width * SCALE,
    height: HEIGHT * view.height * SCALE,
  };
  const zoomed = mappingFromHandles(toView(HANDLES, view), size.width, size.height);
  const zoomedLift = createLift(
    zoomed.boardToFrame,
    lensOf(size.width, size.height, view),
  );
  const whole = lift(T20, 100);
  const part = zoomedLift(T20, 100);
  assert.ok(Math.abs(part.x / SCALE + view.x * WIDTH - whole.x) < 0.01);
  assert.ok(Math.abs(part.y / SCALE + view.y * HEIGHT - whole.y) < 0.01);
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
  settle(tracker, [T20, D6], true);
  assert.deepEqual(settle(tracker), ['takeout']);
});

test('a dart that falls by itself is reported, and the others stay', () => {
  const tracker = readyTracker();
  settle(tracker, [T20]);
  settle(tracker, [T20, D6]);
  assert.deepEqual(settle(tracker, [D6]), ['fallen']);
  assert.deepEqual(settle(tracker, [D6]), []);
  assert.deepEqual(settle(tracker, [D6, S3]), ['3']);
});

test('a flight that drops off changes nothing, and a dart without one is scored', () => {
  const tracker = readyTracker();
  settle(tracker, [T20]);
  assert.deepEqual(settle(tracker, [{ ...T20, hasLostFlight: true }]), []);
  assert.deepEqual(
    settle(tracker, [
      { ...T20, hasLostFlight: true },
      { ...S3, hasLostFlight: true },
    ]),
    ['3'],
  );
});

test('a dart next to a wire has both sides as options', () => {
  const optionsAt = (degrees) => {
    const tracker = readyTracker();
    const scene = [polarToPoint(130, degrees)];
    const events = Array.from({ length: FRAMES_TO_SETTLE }, () =>
      tracker.process(frame(scene)),
    );
    return events.find(Boolean).options.map(hitLabel).sort();
  };
  assert.deepEqual(optionsAt(0), ['20']);
  assert.deepEqual(optionsAt(9), ['1', '20']);
});

test('darts that lean or hang are scored where their point is', () => {
  const HANGING = { x: 0, y: 0.6 };
  const UP = { x: 0, y: -0.6 };
  assert.deepEqual(settle(readyTracker(), [{ ...T20, lean: HANGING }]), ['T20']);
  assert.deepEqual(settle(readyTracker(), [{ ...T20, lean: UP }]), ['T20']);
  assert.deepEqual(settle(readyTracker(), [{ ...S3, lean: UP }]), ['3']);
});

/** Changes that are marked by hand, for `findTip`. */
function markedChanges() {
  const GRAY = 60;
  const changes = new Map();
  const reference = new Uint8ClampedArray(WIDTH * HEIGHT * 4).fill(GRAY);
  const image = reference.slice();
  return {
    mark({ x, y }, radius, change) {
      const pixels = [];
      for (let row = Math.round(y) - radius; row <= y + radius; row += 1) {
        for (let column = Math.round(x) - radius; column <= x + radius; column += 1) {
          const pixel = row * WIDTH + column;
          changes.set(pixel, change);
          image.fill(GRAY + change, pixel * 4, pixel * 4 + 3);
          pixels.push({ x: column, y: row });
        }
      }
      return pixels;
    },
    find(groups) {
      const difference = {
        image,
        reference,
        tolerance: new Uint8Array(WIDTH * HEIGHT),
        redShift: 0,
        greenShift: 0,
        blueShift: 0,
        at: (pixel) => changes.get(pixel) ?? 0,
        isShadow: () => false,
      };
      const { frameToBoard } = mapping;
      const view = { width: WIDTH, height: HEIGHT, frameToBoard, lift };
      return findTip(groups, { difference, threshold: 14 }, view);
    },
  };
}

const labelAt = (point) => hitLabel(pointToHit(project(mapping.frameToBoard, point)));

test('a larger but weaker change at the rim is not taken for the dart', () => {
  const RIM_PIXELS = 40;
  const { mark, find } = markedChanges();
  const rim = mark(project(mapping.boardToFrame, { x: 0, y: 235 }), RIM_PIXELS, 25);
  const dart = Array.from({ length: 145 }, (_, height) =>
    mark(lift(T20, height), height < 110 ? 2 : 9, 90),
  ).flat();
  assert.equal(labelAt(find([rim, dart]).tip), 'T20');
});

test('when two directions explain the changes equally well, both points are possible', () => {
  const ARM = 40;
  const { mark, find } = markedChanges();
  const start = lift(T20, 0);
  // The tail is usually higher than the point.
  const end = lift({ x: T20.x, y: T20.y - 22 }, 110);
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const arm = (turn) =>
    Array.from({ length: 2 * ARM }, (_, index) =>
      mark(
        {
          x: end.x + Math.cos(angle + turn) * (index - ARM),
          y: end.y + Math.sin(angle + turn) * (index - ARM),
        },
        1,
        90,
      ),
    ).flat();
  const TURN = 0.4;
  const { places } = find([[...arm(-TURN), ...arm(TURN)]]);
  const sideOf = ({ x, y }) =>
    Math.sign((y - end.y) * Math.cos(angle) - (x - end.x) * Math.sin(angle));
  assert.deepEqual([...new Set(places.map(sideOf))].sort(), [-1, 1]);
});

test('a dart that shows only in pieces is large enough, but scattered noise is not', () => {
  const tracker = readyTracker();
  const isDart = (groups) => tracker.piecesOfDart(groups).length >= tracker.minDart;
  const half = Math.ceil(tracker.minDart * 0.5);
  const pieceAt = (x, y, size = half) =>
    Array.from({ length: size }, (_, index) => ({ x: x + (index % 10), y }));
  assert.equal(isDart([pieceAt(400, 200)]), false);
  assert.equal(isDart([pieceAt(400, 200), pieceAt(420, 210), pieceAt(440, 220)]), true);
  assert.equal(isDart([pieceAt(400, 60), pieceAt(300, 400), pieceAt(600, 400)]), false);
  const specks = Array.from({ length: 40 }, (_, index) => pieceAt(400 + index, 200, 10));
  assert.equal(isDart(specks), false);
});

test('a point that does not show on its field is placed by the rest of the dart', () => {
  const TIP = 100;
  const END = 245;
  const POINT_MM = 30;
  const PIXEL_ROWS = 40;
  const levels = (levelAt) =>
    Uint8ClampedArray.from({ length: END * PIXEL_ROWS * 4 }, (_, i) =>
      levelAt(Math.floor(i / 4) % END, Math.floor(i / 4 / END) - PIXEL_ROWS / 2),
    );
  const reference = levels(() => 30);
  // The barrel is bright, and the point is as black as the field.
  const image = levels((x, side) =>
    x >= TIP + POINT_MM && Math.abs(side) <= 3 ? 180 : 30,
  );
  const difference = {
    image,
    reference,
    tolerance: new Uint8Array(END * PIXEL_ROWS),
    redShift: 0,
    greenShift: 0,
    blueShift: 0,
    at: (pixel) => Math.abs(image[pixel * 4] - reference[pixel * 4]),
    isShadow: () => false,
  };
  const line = {
    pointAt: (position, side) => ({ x: position, y: PIXEL_ROWS / 2 + side }),
    seen: TIP + POINT_MM,
    last: END,
    scale: 1,
    scaleAt: () => 1,
  };
  const view = { width: END, height: PIXEL_ROWS };
  const positions = likelyPositions(line, { difference, threshold: 14 }, view);
  const best = positions.reduce((a, b) => (b.weight > a.weight ? b : a));
  assert.ok(Math.abs(best.position - TIP) < 5, `found at ${best.position}`);
  const total = positions.reduce((sum, { weight }) => sum + weight, 0);
  assert.ok(Math.abs(total - 1) < 1e-6);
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
      assert.deepEqual(settle(tracker), ['fallen']);
      const matches = prefix ? label?.startsWith(prefix) : /^\d+$/.test(label);
      if (!matches) {
        misses.push(`${degrees} deg ${radius} mm: ${label}`);
      }
    }
  }
  assert.deepEqual(misses, []);
});

test('a trembling stand does not score or spoil the next dart', () => {
  const tracker = readyTracker();
  const trembled = { degrees: 0, shift: 0.6 };
  assert.deepEqual(settleTurned(tracker, trembled, []), []);
  assert.deepEqual(settleTurned(tracker, trembled, [T20]), ['T20']);
});

test('the game goes on after the camera has been bumped', () => {
  const tracker = readyTracker();
  assert.deepEqual(settle(tracker, [T20]), ['T20']);
  const bumped = { degrees: 1.2, shift: 5 };
  assert.deepEqual(settleTurned(tracker, bumped, [T20]), ['moved']);
  assert.deepEqual(settleTurned(tracker, bumped, [T20, D6]), ['D6']);
  assert.deepEqual(settleTurned(tracker, bumped, []), ['takeout']);
  assert.deepEqual(settleTurned(tracker, bumped, [S3]), ['3']);
});
