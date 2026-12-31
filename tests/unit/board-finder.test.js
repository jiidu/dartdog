import assert from 'node:assert/strict';
import test from 'node:test';
import { RADIUS, pointToHit, polarToPoint } from '../../js/board.js';
import { findBoard, rotateHandles } from '../../js/vision/board-finder.js';
import { CALIBRATION_MARKS, mappingFromHandles } from '../../js/vision/calibration.js';
import { homographyFromPoints, project } from '../../js/vision/homography.js';

const WIDTH = 960;
const HEIGHT = 540;
/** Less than half of the width of a double or treble. */
const MAX_ERROR_MM = 3;

const RED = [175, 40, 45];
const GREEN = [25, 105, 65];
const BLACK = [32, 30, 30];
const SISAL = [215, 195, 150];
const WALL = [150, 145, 138];

/** Bricks of 200 x 70 mm, with every other row moved by half a brick. */
function brick({ x, y }) {
  const remainder = (value, size) => ((value % size) + size) % size;
  const isShifted = remainder(y, 140) >= 70;
  const isMortar = remainder(y, 70) < 8 || remainder(x + (isShifted ? 100 : 0), 200) < 8;
  return isMortar ? WALL : [150, 70, 52];
}

function boardColor(point, wall) {
  const radius = Math.hypot(point.x, point.y);
  if (radius > RADIUS.board) return wall(point);
  if (radius > RADIUS.doubleOuter) return BLACK;
  if (radius < RADIUS.innerBull) return RED;
  if (radius < RADIUS.outerBull) return GREEN;
  const isEvenSector =
    Math.round((Math.atan2(point.x, -point.y) * 10) / Math.PI + 20) % 2 === 0;
  return pointToHit(point).multiplier === 1
    ? isEvenSector
      ? BLACK
      : SISAL
    : isEvenSector
      ? RED
      : GREEN;
}

/** Camera at `distance` mm, turned sideways and up or down, board turned by `roll`. */
function pose({
  yaw = 0,
  pitch = 0,
  roll = 0,
  distance = 700,
  focal = 800,
  x = 0,
  y = 0,
}) {
  const [a, b, c] = [yaw, pitch, roll].map((degrees) => (degrees * Math.PI) / 180);
  const corners = CALIBRATION_MARKS.map(({ board }) => {
    const rolled = {
      x: board.x * Math.cos(c) - board.y * Math.sin(c),
      y: board.x * Math.sin(c) + board.y * Math.cos(c),
    };
    const turned = { x: rolled.x * Math.cos(a), z: rolled.x * Math.sin(a) };
    const depth = distance + turned.z * Math.cos(b) + rolled.y * Math.sin(b);
    const tilted = rolled.y * Math.cos(b) - turned.z * Math.sin(b);
    return {
      x: WIDTH / 2 + x + (focal * turned.x) / depth,
      y: HEIGHT / 2 + y + (focal * tilted) / depth,
    };
  });
  return homographyFromPoints(
    corners,
    CALIBRATION_MARKS.map((mark) => mark.board),
  );
}

function render(
  frameToBoard,
  { light = 1, tint = [1, 1, 1], clutter = [], wall = () => WALL } = {},
) {
  let seed = 7;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647 - 0.5) * 16;
  };
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const object = clutter.find(
        (box) =>
          x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height,
      );
      const color =
        object?.color ??
        (frameToBoard ? boardColor(project(frameToBoard, { x, y }), wall) : WALL);
      for (let channel = 0; channel < 3; channel += 1) {
        data[(y * WIDTH + x) * 4 + channel] =
          color[channel] * light * tint[channel] + noise();
      }
    }
  }
  return { data, width: WIDTH, height: HEIGHT };
}

/** Largest error of the found mapping on the double and treble rings, in millimetres. */
function largestError(handles, truth) {
  const { boardToFrame } = mappingFromHandles(handles, WIDTH, HEIGHT);
  let largest = 0;
  for (let degrees = 0; degrees < 360; degrees += 9) {
    for (const radius of [0, 103, 166]) {
      const point = polarToPoint(radius, degrees);
      const found = project(truth, project(boardToFrame, point));
      largest = Math.max(largest, Math.hypot(found.x - point.x, found.y - point.y));
    }
  }
  return largest;
}

const SCENES = {
  'straight from the front': [{}],
  'from the side': [{ yaw: 45, distance: 600 }],
  'from above, close': [{ pitch: 40, distance: 520 }],
  'from below and the side': [{ yaw: -35, pitch: -30, x: 40, y: 10 }],
  'far away': [{ yaw: 30, distance: 1300, x: -150, y: 60 }],
  'camera slightly crooked': [{ yaw: 30, roll: 12 }],
  'dim light': [{ yaw: 30 }, { light: 0.45 }],
  'warm light': [{ yaw: 30 }, { tint: [1.1, 0.95, 0.7] }],
  'very warm light': [{ yaw: 50, distance: 600 }, { tint: [1.1, 0.82, 0.52] }],
  'red wall': [{ yaw: 45, distance: 600 }, { wall: () => RED }],
  'green wall': [{ yaw: -50, distance: 600 }, { wall: () => GREEN }],
  'brick wall': [{ yaw: 55, distance: 600 }, { wall: brick }],
  'red and green things beside the board': [
    { yaw: 30 },
    {
      clutter: [
        { x: 20, y: 60, width: 90, height: 160, color: RED },
        { x: 840, y: 330, width: 80, height: 120, color: GREEN },
      ],
    },
  ],
};

for (const [name, [camera, picture]] of Object.entries(SCENES)) {
  test(`finds the board: ${name}`, () => {
    const truth = pose(camera);
    const handles = findBoard(render(truth, picture));
    assert.ok(handles, 'board not found');
    const error = largestError(handles, truth);
    assert.ok(error < MAX_ERROR_MM, `error ${error.toFixed(1)} mm`);
  });
}

test('finds nothing without a whole board', () => {
  assert.equal(findBoard(render(null)), null);
  const redThing = { x: 300, y: 100, width: 300, height: 300, color: RED };
  assert.equal(findBoard(render(null, { clutter: [redThing] })), null);
  assert.equal(findBoard(render(pose({ x: 420 }))), null);
});

test('rotating moves 20 by two sectors', () => {
  const truth = pose({ yaw: 30, roll: 36 });
  const upright = findBoard(render(truth));
  assert.ok(largestError(rotateHandles(upright, WIDTH, HEIGHT), truth) < MAX_ERROR_MM);
});
