import { solveLinear } from './homography.js';

/**
 * Ellipse around the origin as a x^2 + b xy + c y^2 + d x + e y = 1. Fitted to points that are
 * given as { angle, radius }, one for each direction from the origin.
 */

/** Share of the radius by which a point may miss the ellipse and still belong to it. */
const TOLERANCE = 0.015;
/** A five-point ellipse must be supported by this share of all directions. */
const MIN_SUPPORT = 0.5;
/** Spacings, as shares of the circle, for picking five points that surround the origin. */
const SPACINGS = [1 / 5, 1 / 6, 1 / 7];
const REFINEMENTS = 3;

/** Finds the ellipse that most points agree on, ignoring the ones that belong to something else. */
export function fitEllipse(points) {
  let best = { inliers: [] };
  for (const spacing of SPACINGS) {
    for (let start = 0; start < points.length; start += 1) {
      const sample = [0, 1, 2, 3, 4].map(
        (step) =>
          points[(start + Math.round(step * spacing * points.length)) % points.length],
      );
      const candidate = withInliers(solveEllipse(sample), points);
      if (candidate.inliers.length > best.inliers.length) {
        best = candidate;
      }
    }
  }
  for (let i = 0; i < REFINEMENTS && best.ellipse; i += 1) {
    best = withInliers(solveEllipse(best.inliers), points);
  }
  const isSupported = best.inliers.length >= points.length * MIN_SUPPORT;
  return best.ellipse && isSupported ? describe(best.ellipse) : null;
}

function withInliers(ellipse, points) {
  if (!ellipse) {
    return { ellipse, inliers: [] };
  }
  const inliers = points.filter(({ angle, radius }) => {
    const error = Math.abs(radiusAt(ellipse, angle) - radius);
    return error < radius * TOLERANCE;
  });
  return { ellipse, inliers };
}

/** Least squares through the normal equations; exact for five points. */
function solveEllipse(points) {
  const SIZE = 5;
  const rows = Array.from({ length: SIZE }, () => new Array(SIZE + 1).fill(0));
  const scale = Math.max(...points.map(({ radius }) => radius));
  for (const { angle, radius } of points) {
    const x = (radius / scale) * Math.cos(angle);
    const y = (radius / scale) * Math.sin(angle);
    const terms = [x * x, x * y, y * y, x, y, 1];
    for (let row = 0; row < SIZE; row += 1) {
      for (let column = 0; column <= SIZE; column += 1) {
        rows[row][column] += terms[row] * terms[column];
      }
    }
  }
  const solution = solveLinear(rows);
  if (!solution) {
    return null;
  }
  const [a, b, c, d, e] = solution;
  const isEllipse = a > 0 && 4 * a * c - b * b > 0;
  const square = scale * scale;
  return isEllipse
    ? { a: a / square, b: b / square, c: c / square, d: d / scale, e: e / scale }
    : null;
}

function radiusAt({ a, b, c, d, e }, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const quadratic = a * cos * cos + b * cos * sin + c * sin * sin;
  const linear = d * cos + e * sin;
  return (-linear + Math.sqrt(linear * linear + 4 * quadratic)) / (2 * quadratic);
}

/** Centre, half axes and the direction of the first axis in radians. */
function describe({ a, b, c, d, e }) {
  const determinant = 4 * a * c - b * b;
  const x = (b * e - 2 * c * d) / determinant;
  const y = (b * d - 2 * a * e) / determinant;
  const level = 1 + a * x * x + b * x * y + c * y * y;
  const direction = Math.atan2(b, a - c) / 2;
  const half = Math.hypot(a - c, b) / 2;
  const middle = (a + c) / 2;
  return {
    x,
    y,
    direction,
    first: Math.sqrt(level / (middle + half)),
    second: Math.sqrt(level / (middle - half)),
  };
}
