/** Plays one scene and compares what the recognition says with where the darts are. */
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { RADIUS, hitLabel, pointToHit, polarToPoint } from '../../js/board.js';
import { HEIGHT, Studio, WIDTH, aimPoint, createCamera } from './picture.js';
import { createRandom } from './random.js';
import { DEFAULTS, SCENES } from './scenes.js';

const DARTS_PER_VISIT = 3;
const FRAMES_TO_SETTLE = 5;
const HAND_FRAMES = 3;
/** Finding the board again takes one look, and the darts in it are compared in the next one. */
const FRAMES_AFTER_BUMP = 14;

const METALS = [
  [150, 150, 155],
  [60, 60, 64],
  [28, 28, 30],
  [190, 160, 80],
  [170, 45, 45],
  [50, 80, 170],
  [205, 190, 150],
];
const FLIGHTS = [
  [200, 30, 40],
  [30, 60, 190],
  [240, 240, 240],
  [20, 20, 22],
  [230, 170, 30],
  [210, 192, 150],
  [25, 110, 65],
  [230, 90, 170],
  [245, 120, 20],
];
const POINTS = [
  [170, 170, 175],
  [60, 60, 62],
  [24, 24, 26],
  [200, 175, 100],
];

/** Every folder is a version of the recognition; all of them watch the same pictures. */
async function simulate({ sceneName, visits, seed, jsFolders }) {
  // Different darts in every scene, so that one difficult dart does not count many times.
  const SEEDS_APART = 1000;
  const sceneIndex = Object.keys(SCENES).indexOf(sceneName);
  const random = createRandom(seed * SEEDS_APART + sceneIndex);
  const conditions = { ...DEFAULTS, ...SCENES[sceneName] };
  // Nobody places the camera exactly, so every seed has a slightly different view.
  const place = {
    ...conditions,
    yaw: conditions.yaw + random.normal(3),
    pitch: conditions.pitch + random.normal(3),
    roll: random.normal(2),
    aim: { x: random.normal(8), y: random.normal(8) },
  };
  const studio = new Studio(createCamera(place), conditions, random);
  const picture = studio.frame(studio.draw([]));
  const watchers = [];
  for (const jsFolder of jsFolders) {
    watchers.push(await createWatcher(jsFolder, studio, picture));
  }
  const show = (scene, frames) => {
    const pictures = Array.from({ length: frames }, () => studio.frame(scene));
    return watchers.map((watcher) => watcher.watch(pictures));
  };

  show(studio.draw([]), FRAMES_TO_SETTLE);
  for (let visit = 0; visit < visits; visit += 1) {
    const kit = randomKit(random);
    const aim = aimPoint(random);
    const darts = [];
    let offset = { x: 0, y: 0 };
    for (let order = 0; order < DARTS_PER_VISIT; order += 1) {
      if (conditions.bump.degrees > 0) {
        const bumpedPlace = bumped(place, conditions.bump, random);
        studio.moveCamera(createCamera(bumpedPlace));
        show(studio.draw(darts, { offset }), FRAMES_AFTER_BUMP);
      }
      darts.push({ ...kit, ...randomThrow(random, aim, conditions) });
      offset = {
        x: offset.x + random.normal(conditions.shake),
        y: offset.y + random.normal(conditions.shake),
      };
      show(studio.draw(darts, { offset }), FRAMES_TO_SETTLE).forEach((events, index) => {
        const seen = events.filter(({ type }) => type === 'dart');
        const { result } = watchers[index];
        result.extra += Math.max(0, seen.length - 1);
        result.darts.push(compare(darts[order], order, seen[0], studio));
      });
    }
    const withHand = show(studio.draw(darts, { offset, hasHand: true }), HAND_FRAMES);
    const empty = studio.draw([], { offset });
    show(empty, FRAMES_TO_SETTLE).forEach((events, index) => {
      const all = [...withHand[index], ...events];
      if (!all.some(({ type }) => type === 'takeout')) {
        watchers[index].result.failedTakeouts += 1;
        watchers[index].restart([studio.frame(empty)]);
      }
    });
  }
  return watchers.map(({ result }) => ({ sceneName, seed, ...result }));
}

/** One version of the recognition, after it has found the empty board. */
async function createWatcher(jsFolder, studio, picture) {
  const load = (file) => import(new URL(file, pathToFileURL(`${jsFolder}/`)));
  const { findBoard } = await load('vision/board-finder.js');
  const { mappingFromHandles } = await load('vision/calibration.js');
  const { DartTracker } = await load('vision/tracker.js');
  const { project } = await load('vision/homography.js');
  const result = { isFound: false, darts: [], failedTakeouts: 0, extra: 0 };
  const handles = findBoard({
    data: picture,
    width: WIDTH,
    height: HEIGHT,
  });
  if (!handles) {
    return { result, watch: () => [], restart: () => {} };
  }
  result.isFound = true;
  const mapping = mappingFromHandles(handles, WIDTH, HEIGHT);
  result.alignmentErrors = alignmentErrors(studio.camera, mapping.frameToBoard, project);
  const tracker = new DartTracker({ width: WIDTH, height: HEIGHT, ...mapping });
  const watch = (pictures) =>
    pictures.map((picture) => tracker.process(picture)).filter(Boolean);
  const restart = ([picture]) => {
    tracker.reset();
    watch(Array.from({ length: FRAMES_TO_SETTLE }, () => picture));
  };
  return { result, watch, restart };
}

/** The picture after a bump. The bumps start from the first place, so that they do not add up. */
function bumped(place, { degrees, mm }, random) {
  return {
    ...place,
    yaw: place.yaw + random.normal(degrees),
    pitch: place.pitch + random.normal(degrees),
    roll: place.roll + random.normal(degrees),
    distance: place.distance + random.normal(mm),
    aim: { x: place.aim.x + random.normal(mm), y: place.aim.y + random.normal(mm) },
  };
}

function randomKit(random) {
  return {
    length: random.between(118, 162),
    pointLength: random.between(26, 35),
    barrelRadius: random.between(2.9, 4),
    flightRadius: random.between(10, 19),
    barrel: random.pick(METALS),
    shaft: random.pick(METALS),
    flight: random.pick(FLIGHTS),
    point: random.pick(POINTS),
  };
}

function randomThrow(random, aim, { spread, lean }) {
  let x;
  let y;
  do {
    x = aim.x + random.normal(spread);
    y = aim.y + random.normal(spread);
  } while (Math.hypot(x, y) > RADIUS.doubleOuter);
  return {
    x,
    y,
    lean: { x: random.normal(lean.spread), y: lean.up + random.normal(lean.spread) },
  };
}

function compare(dart, order, event, studio) {
  const right = hitLabel(pointToHit(dart));
  if (!event) {
    return { order, right, isSeen: false };
  }
  const tip = studio.project(dart, 0);
  const tail = studio.project(dart, dart.length);
  const length = Math.hypot(tail.x - tip.x, tail.y - tip.y);
  const direction = { x: (tail.x - tip.x) / length, y: (tail.y - tip.y) / length };
  const error = { x: event.tip.x - tip.x, y: event.tip.y - tip.y };
  const onBoard = studio.camera.toBoard(event.tip.x, event.tip.y);
  return {
    order,
    right,
    isSeen: true,
    options: event.options.map(hitLabel),
    errorMm: Math.hypot(onBoard.x - dart.x, onBoard.y - dart.y),
    along: error.x * direction.x + error.y * direction.y,
    across: error.y * direction.x - error.x * direction.y,
    colors: { barrel: dart.barrel, flight: dart.flight, point: dart.point },
  };
}

/** Millimetres between the real and the found place, all around the double ring. */
function alignmentErrors(camera, frameToBoard, project) {
  const STEP = 15;
  return Array.from({ length: 360 / STEP }, (_, index) => {
    const point = polarToPoint(RADIUS.doubleOuter, index * STEP);
    const found = project(frameToBoard, camera.project(point.x, point.y));
    return Math.hypot(found.x - point.x, found.y - point.y);
  });
}

parentPort.postMessage(await simulate(workerData));
