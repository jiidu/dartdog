/**
 * Keeps the picture in place. A stand turns a little when a dart hits the board, and moving by
 * even a tenth of a pixel makes every wire look like a change.
 */
const CHANNELS = 4;
export const GREEN = 1;
/** Enough edges for an accuracy of some hundredths of a pixel, without using all the pixels. */
const MAX_EDGE_PIXELS = 8000;
const MIN_EDGE = 12;
const ROUNDS = 6;
const CLOSE_ENOUGH = 0.01;
/** Larger differences come from darts and hands, which must not pull the picture. */
const MAX_RESIDUAL = 40;
/** Farther than this the camera has been moved, and the board must be aligned again. */
const MAX_SHIFT = 6;

export class Steadier {
  constructor(width, height, region) {
    this.width = width;
    this.height = height;
    this.region = region;
    this.offset = { x: 0, y: 0 };
  }

  /** `image` is the empty board that the later pictures are compared with. */
  setReference(image) {
    const green = (pixel) => image[pixel * CHANNELS + 1];
    const edges = [];
    for (const pixel of this.region) {
      const dx = (green(pixel + 1) - green(pixel - 1)) / 2;
      const dy = (green(pixel + this.width) - green(pixel - this.width)) / 2;
      if (Math.hypot(dx, dy) > MIN_EDGE) {
        edges.push({ pixel, dx, dy, level: green(pixel) });
      }
    }
    const every = Math.ceil(edges.length / MAX_EDGE_PIXELS);
    this.edges = edges.filter((_, index) => index % every === 0);
  }

  /** Returns the picture moved to the place of the reference. */
  align(image) {
    const offset =
      this.measure(image, this.offset) ?? this.measure(image, { x: 0, y: 0 });
    this.offset = offset ?? { x: 0, y: 0 };
    return shiftImage(image, this.offset, this.width, this.height);
  }

  /** What is left of the differences at the edges in a picture that has been moved. */
  residuals(image) {
    return this.edges.map(({ pixel, level }) => image[pixel * CHANNELS + GREEN] - level);
  }

  /** Least squares fit of the movement to the differences at the edges, or null. */
  measure(image, start) {
    let { x, y } = start;
    for (let round = 0; round < ROUNDS; round += 1) {
      const step = this.fitStep(image, x, y);
      if (!step) {
        return null;
      }
      x += step.x;
      y += step.y;
      if (Math.hypot(x, y) > MAX_SHIFT) {
        return null;
      }
      if (Math.hypot(step.x, step.y) < CLOSE_ENOUGH) {
        break;
      }
    }
    return { x, y };
  }

  fitStep(image, x, y) {
    const residuals = this.edges.map(
      ({ pixel, level }) =>
        levelAt(image, this.width, pixel * CHANNELS + GREEN, x, y) - level,
    );
    // The exposure may have changed too. The median is not moved by darts.
    const shift = median(residuals);
    let [xx, xy, yy, xr, yr] = [0, 0, 0, 0, 0];
    this.edges.forEach(({ dx, dy }, index) => {
      const residual = residuals[index] - shift;
      if (Math.abs(residual) < MAX_RESIDUAL) {
        xx += dx * dx;
        xy += dx * dy;
        yy += dy * dy;
        xr += dx * residual;
        yr += dy * residual;
      }
    });
    const determinant = xx * yy - xy * xy;
    if (determinant <= 0) {
      return null;
    }
    return {
      x: -(yy * xr - xy * yr) / determinant,
      y: -(xx * yr - xy * xr) / determinant,
    };
  }
}

/** Level between the pixels, `x` and `y` pixels away from the byte `start` of the image. */
export function levelAt(image, width, start, x, y) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const fx = x - left;
  const fy = y - top;
  const i = start + (top * width + left) * CHANNELS;
  const below = i + width * CHANNELS;
  return (
    (image[i] * (1 - fx) + image[i + CHANNELS] * fx) * (1 - fy) +
    (image[below] * (1 - fx) + image[below + CHANNELS] * fx) * fy
  );
}

export function median(values) {
  const sorted = Float32Array.from(values).sort();
  return sorted.length === 0 ? 0 : sorted[Math.floor(sorted.length / 2)];
}

function shiftImage(image, { x, y }, width, height) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const fx = x - left;
  const fy = y - top;
  const weights = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
  const stride = width * CHANNELS;
  const start = (top * width + left) * CHANNELS;
  const margin = MAX_SHIFT + 2;
  const shifted = image.slice();
  for (let row = margin; row < height - margin; row += 1) {
    const end = (row * width + width - margin) * CHANNELS;
    for (let i = (row * width + margin) * CHANNELS; i < end; i += 1) {
      const source = i + start;
      shifted[i] =
        image[source] * weights[0] +
        image[source + CHANNELS] * weights[1] +
        image[source + stride] * weights[2] +
        image[source + stride + CHANNELS] * weights[3] +
        0.5;
    }
  }
  return shifted;
}

/**
 * How much each pixel may differ without a dart: at a sharp edge the smallest movement or change
 * of focus shows as a difference.
 */
export function edgeTolerance(image, width, height) {
  const SLACK_PIXELS = 0.25;
  const tolerance = new Uint8Array(width * height);
  for (let pixel = width; pixel < tolerance.length - width; pixel += 1) {
    const i = pixel * CHANNELS + 1;
    const dx = Math.abs(image[i + CHANNELS] - image[i - CHANNELS]);
    const dy = Math.abs(image[i + width * CHANNELS] - image[i - width * CHANNELS]);
    tolerance[pixel] = (Math.max(dx, dy) / 2) * SLACK_PIXELS;
  }
  return tolerance;
}
