/**
 * Finds the board in a picture from its colours: the red and green rings give the outline, the
 * bull gives the perspective, and the order of the colours gives the rotation.
 */
import { RADIUS, SECTORS, SECTOR_ANGLE, polarToPoint } from '../board.js';
import { CALIBRATION_MARKS } from './calibration.js';
import { fitEllipse } from './ellipse.js';
import { homographyFromPoints, project } from './homography.js';
import { connectedGroups } from './image.js';

/** Red minus green as a share of brightness. Black, white and sisal stay below this. */
const COLOR_THRESHOLD = 0.16;
/** Warm light makes sisal reddish, while real red is far stronger than the green of any board. */
const RED_WEIGHT = 0.5;
/** Added to the brightness, so that noise in dark areas does not look like a colour. */
const DARK_OFFSET = 60;
const DIRECTIONS = 180;
/** The outline is searched again from its own centre, which leaves out things around the board. */
const OUTLINE_ROUNDS = 3;
const OUTLINE_MARGIN = 1.08;
/** The bull is inside this share of the outline, even when the board is seen from the side. */
const BULL_AREA = 0.7;
/** Coloured spots tried as the bull, largest first; the others are pieces of the treble ring. */
const MAX_BULL_CANDIDATES = 16;
const MIN_BULL_PIXELS = 4;
const MIN_COLORED_SHARE = 0.002;
/** Agreement with the colours of a real board, from 0 to 1. Other round things get close to 0. */
const MIN_SCORE = 0.45;
/** First and last step of the fine adjustment, in pixels. */
const COARSE_STEP = 4;
const FINE_STEP = 0.2;

/** Radii that hit the middle of the coloured rings, and radii just beside them. */
const RING_RADII = [100.5, 103, 105.5, 163.5, 166, 168.5];
const BESIDE_RADII = [94, 112, 157, 174];
/** Sectors reach 9 degrees to both sides; samples close to that fix the rotation accurately. */
const SAMPLE_OFFSETS = [-8, -4, 0, 4, 8];

/** How much stronger green and blue are made when the light is warm. */
const LIGHTS = [
  { green: 1, blue: 1 },
  { green: 1.18, blue: 1.6 },
];
/** A piece of a ring is at most this share of the picture height; a wall or a brick is more. */
const MAX_PIECE_SHARE = 0.26;
/** Red and green pieces of a ring are at most this far from each other, as the same share. */
const NEIGHBOUR_SHARES = [0.08, 0.05];

/** Returns handles in fractions of the picture size, or null when no board is seen. */
export function findBoard({ data, width, height }) {
  for (const light of LIGHTS) {
    const colors = blur(redness(data, light), width, height);
    const picture = { colors, width, height };
    const found = findInColors(picture, colors) ?? findAmongRingPieces(picture);
    if (found) {
      return found;
    }
  }
  return null;
}

/** The wall may have the colours of the board, so only pieces like those of a ring are used. */
function findAmongRingPieces(picture) {
  const { colors, width, height } = picture;
  const small = withoutLargePieces(colors, width, height, height * MAX_PIECE_SHARE);
  if (!medianOfColored(small, width)) {
    return null;
  }
  for (const share of NEIGHBOUR_SHARES) {
    const reach = Math.round(height * share);
    const found = findInColors(picture, onlyMixedColors(small, width, height, reach));
    if (found) {
      return found;
    }
  }
  return null;
}

/** `visible` has the colours that may belong to the board, `picture` has all of them. */
function findInColors(picture, visible) {
  const { width, height } = picture;
  const outline = findOutline(visible, width, height);
  if (!outline) {
    return null;
  }
  const candidates = bullCandidates(visible, width, height, outline).map((bull) =>
    bestRotation(picture, outline, bull),
  );
  if (candidates.length === 0) {
    return null;
  }
  const best = candidates.reduce((a, b) => (b.score > a.score ? b : a));
  const corners = refine(picture, best.corners);
  const isInside = corners.every(
    ({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height,
  );
  if (!isInside || score(picture, corners) < MIN_SCORE) {
    return null;
  }
  return corners.map(({ x, y }) => ({ x: x / width, y: y / height }));
}

/** Turns the handles by one pair of sectors, for a board whose 20 is not at the top. */
export function rotateHandles(handles, width, height) {
  const mapping = homographyFromPoints(
    CALIBRATION_MARKS.map((mark) => mark.board),
    handles.map(({ x, y }) => ({ x: x * width, y: y * height })),
  );
  if (!mapping) {
    return handles;
  }
  return cornersAt(mapping, 2 * SECTOR_ANGLE).map(({ x, y }) => ({
    x: x / width,
    y: y / height,
  }));
}

/** Positive for red, negative for green, near zero for everything else. */
function redness(data, light) {
  const colors = new Float32Array(data.length / 4);
  for (let i = 0; i < colors.length; i += 1) {
    const red = data[i * 4];
    const green = data[i * 4 + 1] * light.green;
    const blue = data[i * 4 + 2] * light.blue;
    // Yellow and skin have much red but also green, so compare with the second strongest.
    const difference =
      red > green ? red - Math.max(green, blue) : green - Math.max(red, blue * 0.8);
    const signed = red > green ? difference * RED_WEIGHT : -difference;
    colors[i] = (signed * 2) / (red + green + blue + DARK_OFFSET);
  }
  return colors;
}

/** Average of 3 x 3 pixels: in dim light the noise of one pixel looks like a colour. */
function blur(values, width, height) {
  const blurred = new Float32Array(values.length);
  const columnSum = (i) => values[i - width] + values[i] + values[i + width];
  for (let y = 1; y < height - 1; y += 1) {
    for (let i = y * width + 1; i < (y + 1) * width - 1; i += 1) {
      blurred[i] = (columnSum(i - 1) + columnSum(i) + columnSum(i + 1)) / 9;
    }
  }
  return blurred;
}

/** Keeps the colours that have the opposite one near them, as red and green on a ring do. */
function onlyMixedColors(small, width, height, reach) {
  const nearRed = spread(small, width, height, reach, (value) => value > COLOR_THRESHOLD);
  const nearGreen = spread(
    small,
    width,
    height,
    reach,
    (value) => value < -COLOR_THRESHOLD,
  );
  return small.map((value, i) => ((value > 0 ? nearGreen[i] : nearRed[i]) ? value : 0));
}

function withoutLargePieces(colors, width, height, maxSize) {
  const kept = colors.slice();
  const isSeen = new Uint8Array(colors.length);
  const piece = new Int32Array(colors.length);
  for (let start = 0; start < colors.length; start += 1) {
    if (isSeen[start] || !isColored(colors[start])) {
      continue;
    }
    const sign = Math.sign(colors[start]);
    const box = { left: width, right: 0, top: height, bottom: 0 };
    let count = 1;
    piece[0] = start;
    isSeen[start] = 1;
    for (let next = 0; next < count; next += 1) {
      const i = piece[next];
      const x = i % width;
      const y = Math.floor(i / width);
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
      // The blur leaves the edges of the picture without colour, so these stay inside it.
      for (const neighbour of [i - 1, i + 1, i - width, i + width]) {
        if (!isSeen[neighbour] && colors[neighbour] * sign > COLOR_THRESHOLD) {
          isSeen[neighbour] = 1;
          piece[count] = neighbour;
          count += 1;
        }
      }
    }
    if (Math.max(box.right - box.left, box.bottom - box.top) > maxSize) {
      piece.subarray(0, count).forEach((i) => {
        kept[i] = 0;
      });
    }
  }
  return kept;
}

/** Marks the pixels that have a matching pixel within `reach` in both directions. */
function spread(values, width, height, reach, isMatch) {
  const inRows = spreadLines(
    Uint8Array.from(values, isMatch),
    height,
    width,
    1,
    width,
    reach,
  );
  return spreadLines(inRows, width, height, width, 1, reach);
}

function spreadLines(marks, lineCount, length, step, lineStep, reach) {
  const result = new Uint8Array(marks.length);
  for (let line = 0; line < lineCount; line += 1) {
    const start = line * lineStep;
    let count = 0;
    for (let i = -reach; i < length; i += 1) {
      if (i + reach < length) {
        count += marks[start + (i + reach) * step];
      }
      if (i - reach - 1 >= 0) {
        count -= marks[start + (i - reach - 1) * step];
      }
      if (i >= 0 && count > 0) {
        result[start + i * step] = 1;
      }
    }
  }
  return result;
}

function isColored(value) {
  return Math.abs(value) > COLOR_THRESHOLD;
}

function findOutline(colors, width, height) {
  let origin = medianOfColored(colors, width);
  let outline = null;
  for (let round = 0; origin && round < OUTLINE_ROUNDS; round += 1) {
    const points = outermostColored(colors, width, height, origin, outline);
    const ellipse = points.length > DIRECTIONS / 2 ? fitEllipse(points) : null;
    if (!ellipse) {
      return null;
    }
    outline = { ...ellipse, x: ellipse.x + origin.x, y: ellipse.y + origin.y };
    origin = { x: outline.x, y: outline.y };
  }
  return outline;
}

/** The median is not moved much by a red object somewhere beside the board. */
function medianOfColored(colors, width) {
  const xs = [];
  const ys = [];
  colors.forEach((value, i) => {
    if (isColored(value)) {
      xs.push(i % width);
      ys.push(Math.floor(i / width));
    }
  });
  if (xs.length < colors.length * MIN_COLORED_SHARE) {
    return null;
  }
  const middle = Math.floor(xs.length / 2);
  return { x: xs.sort((a, b) => a - b)[middle], y: ys.sort((a, b) => a - b)[middle] };
}

/** Farthest coloured pixel in every direction; two in a row are needed to rule out noise. */
function outermostColored(colors, width, height, origin, outline) {
  const points = [];
  const longest = Math.hypot(width, height);
  for (let i = 0; i < DIRECTIONS; i += 1) {
    const angle = (i / DIRECTIONS) * Math.PI * 2;
    let radius = 0;
    let wasColored = false;
    for (let distance = 1; distance < longest; distance += 1) {
      const x = Math.round(origin.x + distance * Math.cos(angle));
      const y = Math.round(origin.y + distance * Math.sin(angle));
      const isOutside = x < 0 || y < 0 || x >= width || y >= height;
      if (isOutside || (outline && distanceInOutline(outline, x, y) > OUTLINE_MARGIN)) {
        break;
      }
      const isNowColored = isColored(colors[y * width + x]);
      if (isNowColored && wasColored) {
        radius = distance;
      }
      wasColored = isNowColored;
    }
    if (radius > 0) {
      points.push({ angle, radius });
    }
  }
  return points;
}

/** 0 at the centre of the outline, 1 on it. */
function distanceInOutline({ x, y, direction, first, second }, px, py) {
  const dx = px - x;
  const dy = py - y;
  const along = dx * Math.cos(direction) + dy * Math.sin(direction);
  const across = dy * Math.cos(direction) - dx * Math.sin(direction);
  return Math.hypot(along / first, across / second);
}

/** Middles of the separate coloured spots around the centre. One of them is the bull. */
function bullCandidates(colors, width, height, outline) {
  const reach = Math.max(outline.first, outline.second) * BULL_AREA;
  const top = Math.max(0, Math.floor(outline.y - reach));
  const bottom = Math.min(height - 1, outline.y + reach);
  const left = Math.max(0, Math.floor(outline.x - reach));
  const right = Math.min(width - 1, outline.x + reach);
  const pixels = [];
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const isNearCentre = distanceInOutline(outline, x, y) < BULL_AREA;
      if (isNearCentre && isColored(colors[y * width + x])) {
        pixels.push(y * width + x);
      }
    }
  }
  return connectedGroups(pixels, width, 1)
    .filter((group) => group.length >= MIN_BULL_PIXELS)
    .slice(0, MAX_BULL_CANDIDATES)
    .map((group) => ({
      x: group.reduce((sum, { x }) => sum + x, 0) / group.length,
      y: group.reduce((sum, { y }) => sum + y, 0) / group.length,
    }));
}

/** Tries every rotation; of the equally good ones takes the one with 20 at the top. */
function bestRotation(picture, outline, bull) {
  const PERIOD = 2 * SECTOR_ANGLE;
  const mapping = mappingFromOutline(outline, bull);
  let best = { score: -Infinity };
  for (let degrees = 0; degrees < PERIOD; degrees += 1) {
    const corners = cornersAt(mapping, degrees);
    const candidate = { degrees, score: score(picture, corners) };
    if (candidate.score > best.score) {
      best = candidate;
    }
  }
  // The board hangs upright, so seen from the bull, 20 is almost straight up in the picture.
  const uprightness = (degrees) => {
    const { x, y } = project(
      mapping,
      rotate(polarToPoint(RADIUS.doubleOuter, 0), (degrees * Math.PI) / 180),
    );
    return (bull.y - y) / Math.hypot(x - bull.x, y - bull.y);
  };
  let top = best.degrees;
  for (let degrees = best.degrees; degrees < 360; degrees += PERIOD) {
    if (uprightness(degrees) > uprightness(top)) {
      top = degrees;
    }
  }
  return { corners: cornersAt(mapping, top), score: best.score };
}

/**
 * Board to picture, up to rotation. A circle seen in perspective is an ellipse whose centre is
 * not the centre of the circle; the distance to the real centre tells how much the board tilts.
 */
function mappingFromOutline({ x, y, direction, first, second }, bull) {
  const dx = bull.x - x;
  const dy = bull.y - y;
  const bullX = (dx * Math.cos(direction) + dy * Math.sin(direction)) / first;
  const bullY = (dy * Math.cos(direction) - dx * Math.sin(direction)) / second;
  const shift = Math.hypot(bullX, bullY);
  const tilt = Math.atan2(bullY, bullX);
  const shrink = Math.sqrt(1 - shift * shift);

  const toPicture = (point) => {
    const turned = rotate(
      { x: point.x / RADIUS.doubleOuter, y: point.y / RADIUS.doubleOuter },
      -tilt,
    );
    const w = 1 + shift * turned.x;
    const onCircle = rotate(
      { x: (turned.x + shift) / w, y: (shrink * turned.y) / w },
      tilt,
    );
    const onEllipse = rotate(
      { x: onCircle.x * first, y: onCircle.y * second },
      direction,
    );
    return { x: onEllipse.x + x, y: onEllipse.y + y };
  };
  const marks = CALIBRATION_MARKS.map((mark) => mark.board);
  return homographyFromPoints(marks, marks.map(toPicture));
}

function rotate({ x, y }, radians) {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** Places of the calibration marks in the picture when the board is turned by `degrees`. */
function cornersAt(mapping, degrees) {
  const radians = (degrees * Math.PI) / 180;
  return CALIBRATION_MARKS.map((mark) => project(mapping, rotate(mark.board, radians)));
}

/** Moves one corner at a time for as long as that improves the match. */
function refine(picture, corners) {
  let best = corners;
  let bestScore = score(picture, best);
  for (let step = COARSE_STEP; step >= FINE_STEP; step /= 2) {
    let hasImproved = true;
    while (hasImproved) {
      hasImproved = false;
      for (let index = 0; index < best.length; index += 1) {
        for (const [dx, dy] of [
          [step, 0],
          [-step, 0],
          [0, step],
          [0, -step],
        ]) {
          const moved = best.map((corner, i) =>
            i === index ? { x: corner.x + dx, y: corner.y + dy } : corner,
          );
          const movedScore = score(picture, moved);
          if (movedScore > bestScore) {
            best = moved;
            bestScore = movedScore;
            hasImproved = true;
          }
        }
      }
    }
  }
  return best;
}

const SAMPLES = createSamples();

/** Board points with the sign of the expected colour, and points where no colour is expected. */
function createSamples() {
  const rings = [];
  const beside = [];
  SECTORS.forEach((_, index) => {
    const expected = index % 2 === 0 ? 1 : -1;
    for (const offset of SAMPLE_OFFSETS) {
      const degrees = index * SECTOR_ANGLE + offset;
      RING_RADII.forEach((radius) =>
        rings.push({ ...polarToPoint(radius, degrees), expected }),
      );
      BESIDE_RADII.forEach((radius) => beside.push(polarToPoint(radius, degrees)));
    }
  });
  return { rings, beside };
}

function score({ colors, width, height }, corners) {
  const mapping = homographyFromPoints(
    CALIBRATION_MARKS.map((mark) => mark.board),
    corners,
  );
  if (!mapping) {
    return -Infinity;
  }
  const colorAt = (point) => {
    const { x, y } = project(mapping, point);
    const isInside = x >= 0 && y >= 0 && x < width - 0.5 && y < height - 0.5;
    const value = isInside ? colors[Math.round(y) * width + Math.round(x)] : 0;
    // Only the presence of the colour matters, not how strong the light makes it.
    return Math.max(-1, Math.min(1, value / COLOR_THRESHOLD));
  };
  const ringSum = SAMPLES.rings.reduce(
    (sum, point) => sum + point.expected * colorAt(point),
    0,
  );
  const besideSum = SAMPLES.beside.reduce(
    (sum, point) => sum + Math.abs(colorAt(point)),
    0,
  );
  return ringSum / SAMPLES.rings.length - besideSum / SAMPLES.beside.length;
}
