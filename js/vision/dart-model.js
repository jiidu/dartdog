/**
 * Where the point of a dart is likely to be, when the axis of the dart is known.
 *
 * Every place of the point along the axis, with every length of the point, is compared with the
 * picture: before the point there is only the board or a shadow, then a thin point of an even
 * colour, and then the thicker barrel. The point may be hidden when it has the colour of the field
 * behind it; then the barrel and the usual lengths of darts still tell about where it is.
 */
const CHANNELS = 4;
const COLORS = [0, 1, 2];

/** How many levels the board and the point differ from what is expected of them. */
const BOARD_NOISE = 3;
const POINT_NOISE = 7;
/** One odd pixel must not rule out a place, so it costs at most this much. */
const LARGEST_PIXEL_COST = 6;
/** Pixels next to each other see the same things, so this many of them count as one. */
const PIXELS_PER_CLUE = 3;
/** Shadows take away about this share of the light, and seldom more than the second number. */
const USUAL_SHADOW = 0.15;
const DARKEST_SHADOW = 0.55;

const POINT_LENGTHS_MM = { shortest: 20, longest: 42, usual: 30, spread: 3.5 };
const DART_LENGTH_MM = 145;
/** The seen length as a share of the usual one. */
const LENGTH_SHARES = { smallest: 0.6, largest: 1.6, usual: 1, spread: 0.1 };
/** From the end of the dart to the middle of the barrel of a short dart. */
const TAIL_TO_BARREL_MM = 62;
const SEARCH_BEFORE_MM = 48;

const POINT_WIDTH_MM = 2.2;
const BARREL_WIDTH_MM = 6.6;
const HALF_SEARCHED_WIDTH_MM = 5.5;
const BLUR_PIXELS = 2;
const WIDTH_COST = 4;
/** On a black field a part of the barrel may not show, so a thin one costs less there. */
const DARK_FIELD = { level: 60, costShare: 0.35 };
/** The width is measured from weaker changes than those that find the dart. */
const WIDTH_CHANGE = 0.6;

/** A point that would show on its field, but does not, costs this much. */
const HIDDEN_COST = 8;
const VISIBLE_CONTRAST = 30;
const BRIGHT_FIELD = { from: 40, range: 40 };
/** Shine and blur: how much of the field may still be seen through the point. */
const SMALLEST_COVER = 0.3;
const USUAL_COVER = 0.65;
const COVER_STIFFNESS = 3000;
const POINT_COLORS = { darkest: 15, brightest: 235 };
const TOO_SHORT_COST = 20;

const TIP_STEP = 0.5;
/** A guess this much worse than the best one has no weight worth counting. */
const HOPELESS_COST = 12;
/** The blurred picture makes the best place come this many pixels too early. */
const EARLY_PIXELS = 1.6;
/** When even the best place fits worse than this, the places are told apart less surely. */
const GOOD_FIT = 10;

const sum = (values) => values.reduce((total, value) => total + value, 0);
const limit = (value, low, high) => Math.min(high, Math.max(low, value));

/**
 * `line` is { pointAt(position, side), seen, last, scale, scaleAt(position) }: `seen` is the place
 * where the point seems to be and `last` the end of the flight, in pixels along the axis.
 *
 * Returns [{ position, weight }] with weights that add up to one, or null when it cannot tell.
 */
export function likelyPositions(line, evidence, view) {
  const strip = readStrip(line, evidence, view);
  if (!strip) {
    return null;
  }
  const costs = placeCosts(strip, line);
  if (costs.length === 0) {
    return null;
  }
  const bestFit = Math.min(...costs.flatMap(({ fits }) => fits));
  const doubt = Math.max(1, bestFit / GOOD_FIT);
  const totals = costs.map(({ priors, fits }) =>
    combined(fits.map((fit, index) => fit + priors[index])),
  );
  const lowest = Math.min(...totals);
  const weights = totals.map((total) => Math.exp((lowest - total) / doubt));
  const all = sum(weights);
  return costs.map(({ position }, index) => ({
    position: position + EARLY_PIXELS,
    weight: weights[index] / all,
  }));
}

/** The cost when any of these may be true: a little less than that of the best one. */
function combined(costs) {
  const best = Math.min(...costs);
  return best - Math.log(sum(costs.map((cost) => Math.exp(best - cost))));
}

/** The colours, their changes and the width of the change at each pixel along the axis. */
function readStrip(line, { difference, threshold }, { width, height }) {
  const SHORTEST = 20;
  const first = Math.floor(line.seen - SEARCH_BEFORE_MM * line.scaleAt(line.seen)) - 6;
  const count = Math.ceil(line.last) - first;
  if (count < SHORTEST) {
    return null;
  }
  const pixelAt = (position, side) => {
    const { x, y } = line.pointAt(position, side);
    const column = limit(Math.round(x), 0, width - 1);
    const row = limit(Math.round(y), 0, height - 1);
    return row * width + column;
  };
  const reach = Math.ceil(HALF_SEARCHED_WIDTH_MM * line.scale) + BLUR_PIXELS;
  const sides = Array.from({ length: 2 * reach + 1 }, (_, index) => index - reach);
  const shifts = [difference.redShift, difference.greenShift, difference.blueShift];
  const places = Array.from({ length: count }, (_, index) => {
    const pixels = sides.map((side) => pixelAt(first + index, side));
    const middle = pixels.slice(reach - 1, reach + 2);
    const average = (valueOf) => sum(middle.map(valueOf)) / middle.length;
    const field = COLORS.map((color) =>
      average((pixel) => difference.reference[pixel * CHANNELS + color]),
    );
    const seen = COLORS.map((color) =>
      average((pixel) => difference.image[pixel * CHANNELS + color]),
    );
    return {
      field,
      change: COLORS.map((color) => seen[color] - field[color] - shifts[color]),
      tolerance: average((pixel) => difference.tolerance[pixel]),
      width: pixels.filter(
        (pixel) =>
          difference.at(pixel) > threshold * WIDTH_CHANGE && !difference.isShadow(pixel),
      ).length,
    };
  });
  return { first, places };
}

/** For each place of the point: how badly each length of it fits, and how unusual it is. */
function placeCosts({ first, places }, line) {
  const FIRST_TIP = 4;
  const LAST_TIP = places.length - 12;
  const END_MARGIN = 4;
  const boardUntil = runningSums(places.map(boardCost));
  const thinUntil = runningSums(places.map((place) => widthCosts(place, line).thin));
  const thickUntil = runningSums(places.map((place) => widthCosts(place, line).thick));
  // Every place must explain the same pixels, up to the middle of the barrel.
  const barrelMiddle = limit(
    Math.round(places.length - TAIL_TO_BARREL_MM * line.scaleAt(line.seen)),
    20,
    places.length - 1,
  );
  const guesses = [];
  for (let tip = FIRST_TIP; tip < LAST_TIP; tip += TIP_STEP) {
    const scale = line.scaleAt(first + tip);
    const share = (line.last - first - tip) / (scale * DART_LENGTH_MM);
    if (!(share >= LENGTH_SHARES.smallest && share <= LENGTH_SHARES.largest)) {
      continue;
    }
    const start = Math.round(tip);
    const { shortest, longest } = POINT_LENGTHS_MM;
    for (let length = shortest; length <= longest; length += 1) {
      const barrel = Math.round(tip + length * scale);
      if (barrel >= places.length - END_MARGIN) {
        break;
      }
      const before = boardUntil[start - 1];
      const point = thinUntil[barrel] - thinUntil[start];
      const thick =
        thickUntil[Math.max(barrel + 1, barrelMiddle)] - thickUntil[barrel + 1];
      const prior = unusual(length, POINT_LENGTHS_MM) + unusual(share, LENGTH_SHARES);
      guesses.push({
        tip,
        start,
        barrel,
        prior,
        fit: (before + point + thick) / PIXELS_PER_CLUE,
      });
    }
  }
  return withColors(guesses, places).map(({ tip, fits, priors }) => ({
    position: first + tip,
    fits,
    priors,
  }));
}

/**
 * Adds the cost of the colours, which is slow to count, and groups the guesses by the place of the
 * point. The best guesses come first, and those that cannot come near them any more are left out.
 */
function withColors(guesses, places) {
  const sorted = guesses
    .map((guess) => ({ ...guess, least: guess.fit + guess.prior }))
    .sort((a, b) => a.least - b.least);
  const byTip = new Map();
  let best = Infinity;
  for (const { tip, start, barrel, prior, fit, least } of sorted) {
    if (least > best + HOPELESS_COST) {
      break;
    }
    const color = pointCost(places, start - 1, barrel - 1, tip) / PIXELS_PER_CLUE;
    best = Math.min(best, least + color);
    const found = byTip.get(tip) ?? { tip, fits: [], priors: [] };
    found.fits.push(fit + color);
    found.priors.push(prior);
    byTip.set(tip, found);
  }
  return [...byTip.values()];
}

function unusual(value, { usual, spread }) {
  return ((value - usual) / spread) ** 2 / 2;
}

/** `result[n]` is the sum of the first n values. */
function runningSums(values) {
  const sums = [0];
  values.forEach((value, index) => sums.push(sums[index] + value));
  return sums;
}

/** How badly the place fits the empty board, with or without a shadow. */
function boardCost({ field, change, tolerance }) {
  const variance = BOARD_NOISE ** 2 + tolerance ** 2;
  const darkening = -sum(COLORS.map((color) => change[color] * field[color]));
  const brightness = sum(field.map((level) => level ** 2));
  const shadow = limit(
    darkening / (brightness + variance / USUAL_SHADOW ** 2),
    0,
    DARKEST_SHADOW,
  );
  const error = sum(COLORS.map((color) => (change[color] + shadow * field[color]) ** 2));
  const cost = error / (2 * variance) + (shadow / USUAL_SHADOW) ** 2 / 2;
  return Math.min(LARGEST_PIXEL_COST, cost);
}

/** How badly the width fits the thin point and the thick barrel. */
function widthCosts({ width, field }, { scale }) {
  const point = POINT_WIDTH_MM * scale + BLUR_PIXELS;
  const barrel = BARREL_WIDTH_MM * scale + BLUR_PIXELS;
  const thickness = limit((2 * (width - (point + barrel) / 2)) / (barrel - point), -1, 1);
  const isDark = Math.max(...field) < DARK_FIELD.level;
  return {
    thin: Math.max(0, thickness) * WIDTH_COST,
    thick: Math.max(0, -thickness) * WIDTH_COST * (isDark ? DARK_FIELD.costShare : 1),
  };
}

/**
 * How badly the pixels from `start` to `end` fit a point of one colour that begins at `tip`. Plain
 * loops, because this is done thousands of times for each dart.
 */
function pointCost(places, start, end, tip) {
  const EDGE = 3;
  const inside = end - start - EDGE;
  if (inside < 2) {
    return TOO_SHORT_COST;
  }
  const change = [0, 0, 0];
  const field = [0, 0, 0];
  for (let index = start + EDGE; index < end; index += 1) {
    for (const color of COLORS) {
      change[color] += places[index].change[color] / inside;
      field[color] += places[index].field[color] / inside;
    }
  }
  const { cover, pointColor } = pointLook(places, start + EDGE, end, change, field);
  const contrast = Math.max(
    Math.abs(pointColor[0] - field[0]),
    Math.abs(pointColor[1] - field[1]),
    Math.abs(pointColor[2] - field[2]),
  );
  const shouldShow = limit(
    (Math.max(...field) - BRIGHT_FIELD.from) / BRIGHT_FIELD.range,
    0,
    1,
  );
  let cost =
    HIDDEN_COST *
    PIXELS_PER_CLUE *
    Math.max(0, 1 - contrast / VISIBLE_CONTRAST) *
    shouldShow;
  for (let index = start; index < end; index += 1) {
    const place = places[index];
    const strength = limit((index - tip) / EDGE + 0.5, 0, 1) * cover;
    let error = 0;
    for (const color of COLORS) {
      const expected = strength * (pointColor[color] - place.field[color]);
      error += (place.change[color] - expected) ** 2;
    }
    const variance = POINT_NOISE ** 2 + place.tolerance ** 2;
    cost += Math.min(LARGEST_PIXEL_COST, error / (2 * variance));
  }
  return cost;
}

/** The colour of the point, and how much of the field it covers, from the averages. */
function pointLook(places, start, end, change, field) {
  let fieldVariance = 0;
  let covariance = 0;
  for (let index = start; index < end; index += 1) {
    for (const color of COLORS) {
      const fieldPart = places[index].field[color] - field[color];
      fieldVariance += fieldPart ** 2;
      covariance -= fieldPart * (places[index].change[color] - change[color]);
    }
  }
  const cover = limit(
    (covariance + USUAL_COVER * COVER_STIFFNESS) / (fieldVariance + COVER_STIFFNESS),
    SMALLEST_COVER,
    1,
  );
  const pointColor = COLORS.map((color) =>
    limit(
      change[color] / cover + field[color],
      POINT_COLORS.darkest,
      POINT_COLORS.brightest,
    ),
  );
  return { cover, pointColor };
}
