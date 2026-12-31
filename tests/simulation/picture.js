/** Draws the board and the darts as a camera would see them. */
import {
  RADIUS,
  SECTORS,
  SECTOR_ANGLE,
  pointToHit,
  polarToPoint,
} from '../../js/board.js';

export const WIDTH = 960;
export const HEIGHT = 540;
const CHANNELS = [0, 1, 2];
const NOISE_FRAMES = 4;
/** Radians between the frames, so that the flicker never looks the same in two frames. */
const FLICKER_STEP = 2.4;

const RED = [178, 38, 45];
const GREEN = [22, 108, 62];
const BLACK = [32, 31, 31];
const SISAL = [214, 196, 152];
const WIRE = [165, 165, 168];
const WIRE_MM = 1.1;
const NUMBER_COLOR = [215, 215, 215];
const RINGS = [
  RADIUS.innerBull,
  RADIUS.outerBull,
  RADIUS.trebleInner,
  RADIUS.trebleOuter,
  RADIUS.doubleInner,
  RADIUS.doubleOuter,
];

/** Lengths from the board, in millimetres. */
const FLIGHT_LENGTH = 36;
const STEP_MM = 0.4;

/** Pinhole camera with a slightly bent picture. `project` takes the height from the board. */
export function createCamera({ yaw, pitch, roll, distance, focal, distortion, aim }) {
  const [a, b, c] = [yaw, pitch, roll].map((degrees) => (degrees * Math.PI) / 180);
  const corner = Math.hypot(WIDTH, HEIGHT) / 2;
  const rotate = (x, y, z) => {
    const x1 = x * Math.cos(a) - z * Math.sin(a);
    const z1 = x * Math.sin(a) + z * Math.cos(a);
    const y2 = y * Math.cos(b) - z1 * Math.sin(b);
    const z2 = y * Math.sin(b) + z1 * Math.cos(b);
    return [x1 * Math.cos(c) - y2 * Math.sin(c), x1 * Math.sin(c) + y2 * Math.cos(c), z2];
  };
  const [right, down, inward] = [rotate(1, 0, 0), rotate(0, 1, 0), rotate(0, 0, 1)];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];

  const project = (x, y, height = 0) => {
    const [px, py, pz] = rotate(x - aim.x, y - aim.y, -height);
    const depth = distance + pz;
    const dx = (focal * px) / depth;
    const dy = (focal * py) / depth;
    const bend = 1 + distortion * ((dx * dx + dy * dy) / (corner * corner));
    return { x: WIDTH / 2 + dx * bend, y: HEIGHT / 2 + dy * bend, scale: focal / depth };
  };
  const toBoard = (x, y) => {
    const ROUNDS = 5;
    const bent = { x: x - WIDTH / 2, y: y - HEIGHT / 2 };
    let straight = bent;
    for (let round = 0; round < ROUNDS; round += 1) {
      const radius = (straight.x ** 2 + straight.y ** 2) / (corner * corner);
      const bend = 1 + distortion * radius;
      straight = { x: bent.x / bend, y: bent.y / bend };
    }
    const ray = [straight.x / focal, straight.y / focal, 1];
    // The point where the ray of the pixel meets the board.
    const reach = (distance * inward[2]) / dot(ray, inward);
    const hit = [ray[0] * reach, ray[1] * reach, reach - distance];
    return { x: dot(hit, right) + aim.x, y: dot(hit, down) + aim.y };
  };
  return { project, toBoard };
}

function boardColor(point, wall) {
  const radius = Math.hypot(point.x, point.y);
  if (radius > RADIUS.board) {
    return wall(point);
  }
  if (radius > RADIUS.doubleOuter + WIRE_MM) {
    return isNumber(point, radius) ? NUMBER_COLOR : BLACK;
  }
  if (isWire(point, radius)) {
    return WIRE;
  }
  if (radius < RADIUS.innerBull) {
    return RED;
  }
  if (radius < RADIUS.outerBull) {
    return GREEN;
  }
  const { sector, multiplier } = pointToHit(point);
  const isDark = SECTORS.indexOf(sector) % 2 === 0;
  if (multiplier === 1) {
    return isDark ? BLACK : SISAL;
  }
  return isDark ? RED : GREEN;
}

function isWire(point, radius) {
  if (RINGS.some((ring) => Math.abs(radius - ring) < WIRE_MM / 2)) {
    return true;
  }
  const degrees =
    (Math.atan2(point.x, -point.y) * 180) / Math.PI + 360 + SECTOR_ANGLE / 2;
  const fromWire = degrees % SECTOR_ANGLE;
  const nearest = Math.min(fromWire, SECTOR_ANGLE - fromWire);
  const sideways = (nearest * Math.PI * radius) / 180;
  return radius > RADIUS.outerBull && sideways < WIRE_MM / 2;
}

/** Bright strokes where the numbers are; their shapes do not matter. */
function isNumber(point, radius) {
  const degrees =
    (Math.atan2(point.x, -point.y) * 180) / Math.PI + 360 + SECTOR_ANGLE / 2;
  const sideways =
    ((degrees % SECTOR_ANGLE) - SECTOR_ANGLE / 2) * radius * (Math.PI / 180);
  const isStroke = Math.abs(Math.abs(sideways) - 7) < 1.5 || Math.abs(radius - 197) < 1.5;
  return radius > 186 && radius < 208 && Math.abs(sideways) < 8.5 && isStroke;
}

/** Turns scenes into camera frames. */
export class Studio {
  constructor(camera, conditions, random) {
    this.camera = camera;
    this.conditions = conditions;
    this.random = random;
    this.empty = this.drawBoard();
    this.noises = Array.from({ length: NOISE_FRAMES }, () =>
      Float32Array.from({ length: WIDTH * HEIGHT * 3 }, () =>
        random.normal(conditions.noise),
      ),
    );
    this.frameNumber = 0;
  }

  /** Somebody bumps the camera, and it stays in the new place. */
  moveCamera(camera) {
    this.camera = camera;
    this.empty = this.drawBoard();
  }

  drawBoard() {
    const TEXTURE = 5;
    const SUB_PIXELS = [
      [-0.25, -0.25],
      [0.25, -0.25],
      [-0.25, 0.25],
      [0.25, 0.25],
    ];
    const image = new Float32Array(WIDTH * HEIGHT * 3);
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const i = (y * WIDTH + x) * 3;
        const texture = this.random.normal(TEXTURE);
        for (const [dx, dy] of SUB_PIXELS) {
          const point = this.camera.toBoard(x + dx, y + dy);
          const color = boardColor(point, this.conditions.wall);
          CHANNELS.forEach((channel) => {
            image[i + channel] += (color[channel] + texture) / SUB_PIXELS.length;
          });
        }
      }
    }
    return image;
  }

  /** The scene without noise. `offset` is how far the picture has moved, in pixels. */
  draw(darts, { offset = { x: 0, y: 0 }, hasHand = false } = {}) {
    const image = this.empty.slice();
    darts.forEach((dart) => this.drawShadow(image, dart));
    darts.forEach((dart) => this.drawDart(image, dart));
    if (hasHand) {
      const { x, y, scale } = this.camera.project(-20, 10);
      drawDisc(image, x, y, 80 * scale, [200, 150, 125], 1);
    }
    const moved = move(image, offset);
    return this.expose(soften(moved, this.conditions.softness));
  }

  drawDart(image, dart) {
    const { length, pointLength, barrel, shaft, flight, point } = dart;
    const flightStart = length - FLIGHT_LENGTH;
    const barrelEnd = pointLength + (flightStart - pointLength) * 0.6;
    const parts = [
      { from: 0, to: pointLength, radius: () => 1.1, color: point },
      {
        from: pointLength,
        to: barrelEnd,
        radius: () => dart.barrelRadius,
        color: barrel,
      },
      { from: barrelEnd, to: flightStart, radius: () => 2.4, color: shaft },
      {
        from: flightStart,
        to: length,
        radius: (along) => dart.flightRadius * Math.min(1, 0.35 + along / 14),
        color: flight,
      },
    ];
    for (const { from, to, radius, color } of parts) {
      for (let along = from; along < to; along += STEP_MM) {
        const { x, y, scale } = this.project(dart, along);
        drawDisc(image, x, y, radius(along - from) * scale, color, 1);
        if (from === pointLength) {
          const shine = color.map((level) => Math.min(255, level * 1.35 + 20));
          drawDisc(image, x, y - 1.2 * scale, scale, shine, 1);
        }
      }
    }
  }

  drawShadow(image, dart) {
    const { shadow } = this.conditions;
    const FALL = { x: 0.35, y: 0.55 };
    const marked = new Uint8Array(WIDTH * HEIGHT);
    for (let along = 0; along < dart.length; along += 1) {
      const isFlight = along > dart.length - FLIGHT_LENGTH;
      const { x, y, scale } = this.camera.project(
        dart.x + (dart.lean.x + FALL.x) * along,
        dart.y + (dart.lean.y + FALL.y) * along,
      );
      const radius =
        (isFlight ? dart.flightRadius : along < dart.pointLength ? 1.2 : 3) * scale;
      eachPixel(x, y, radius, (pixel) => {
        if (!marked[pixel]) {
          marked[pixel] = 1;
          CHANNELS.forEach((channel) => {
            image[pixel * 3 + channel] *= 1 - shadow;
          });
        }
      });
    }
  }

  project({ x, y, lean }, along) {
    return this.camera.project(x + lean.x * along, y + lean.y * along, along);
  }

  expose(image) {
    const { light, tint, unevenness, lampFalloff } = this.conditions;
    for (let i = 0; i < WIDTH * HEIGHT; i += 1) {
      const row = Math.floor(i / WIDTH);
      const sideways = 1 - (unevenness * (i % WIDTH)) / WIDTH;
      const downwards = 1 - (lampFalloff * row) / HEIGHT;
      const level = light * sideways * downwards;
      CHANNELS.forEach((channel) => {
        image[i * 3 + channel] *= level * tint[channel];
      });
    }
    return image;
  }

  /** One frame of the drawn scene, as the RGBA pixels of a camera. */
  frame(drawn) {
    this.frameNumber += 1;
    const noise = this.noises[this.frameNumber % NOISE_FRAMES];
    const rgba = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
    const level = 1 + this.conditions.flicker * Math.sin(this.frameNumber * FLICKER_STEP);
    for (let i = 0, k = 0; k < drawn.length; i += 4, k += 3) {
      rgba[i] = drawn[k] * level + noise[k];
      rgba[i + 1] = drawn[k + 1] * level + noise[k + 1];
      rgba[i + 2] = drawn[k + 2] * level + noise[k + 2];
    }
    return rgba;
  }
}

function eachPixel(x, y, radius, visit) {
  const reach = Math.max(radius, 0.5) + 0.5;
  for (let row = Math.ceil(y - reach); row <= y + reach; row += 1) {
    for (let column = Math.ceil(x - reach); column <= x + reach; column += 1) {
      const isInside = row >= 0 && column >= 0 && row < HEIGHT && column < WIDTH;
      const covered = radius + 0.5 - Math.hypot(column - x, row - y);
      if (isInside && covered > 0) {
        visit(row * WIDTH + column, Math.min(1, covered));
      }
    }
  }
}

function drawDisc(image, x, y, radius, color) {
  eachPixel(x, y, radius, (pixel, covered) => {
    CHANNELS.forEach((channel) => {
      const i = pixel * 3 + channel;
      image[i] += (color[channel] - image[i]) * covered;
    });
  });
}

/** Moves the picture by a part of a pixel, as a slightly turned stand does. */
function move(image, { x, y }) {
  if (x === 0 && y === 0) {
    return image;
  }
  const left = Math.floor(x);
  const top = Math.floor(y);
  const [fx, fy] = [x - left, y - top];
  const moved = image.slice();
  const MARGIN = 6;
  for (let row = MARGIN; row < HEIGHT - MARGIN; row += 1) {
    for (let column = MARGIN; column < WIDTH - MARGIN; column += 1) {
      const target = (row * WIDTH + column) * 3;
      const source = ((row - top) * WIDTH + column - left) * 3;
      for (let k = 0; k < 3; k += 1) {
        const i = source + k;
        const upper = image[i] * (1 - fx) + image[i - 3] * fx;
        const lower = image[i - WIDTH * 3] * (1 - fx) + image[i - WIDTH * 3 - 3] * fx;
        moved[target + k] = upper * (1 - fy) + lower * fy;
      }
    }
  }
  return moved;
}

function soften(image, softness) {
  const reach = Math.ceil(softness * 2.5);
  const weights = Array.from({ length: reach * 2 + 1 }, (_, i) =>
    Math.exp(-((i - reach) ** 2) / (2 * softness ** 2)),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const pass = (source, step) => {
    const target = source.slice();
    const edge = reach * step;
    for (let i = edge; i < source.length - edge; i += 1) {
      let sum = 0;
      for (let k = -reach; k <= reach; k += 1) {
        sum += source[i + k * step] * weights[k + reach];
      }
      target[i] = sum / total;
    }
    return target;
  };
  return pass(pass(image, 3), WIDTH * 3);
}

export function aimPoint(random) {
  const TARGETS = [
    polarToPoint(103, 0),
    polarToPoint(103, 0),
    polarToPoint(103, 198),
    polarToPoint(166, 0),
    polarToPoint(166, 144),
    { x: 0, y: 0 },
    polarToPoint(103, random.between(0, 360)),
  ];
  return random.pick(TARGETS);
}
