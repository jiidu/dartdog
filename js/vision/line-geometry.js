/** Places along a line and beside it, and the change of the picture there. */

export function pointOn({ origin, direction }, position, side = 0) {
  return {
    x: origin.x + direction.x * position - direction.y * side,
    y: origin.y + direction.y * position + direction.x * side,
  };
}

/** The nearest pixel; places outside the picture are moved to its edge. */
export function pixelAt({ width, height }, { x, y }) {
  const column = Math.min(width - 1, Math.max(0, Math.round(x)));
  const row = Math.min(height - 1, Math.max(0, Math.round(y)));
  return row * width + column;
}

export function changeAt(difference, view, point) {
  return difference.at(pixelAt(view, point));
}

export function along({ origin, direction }, { x, y }) {
  return (x - origin.x) * direction.x + (y - origin.y) * direction.y;
}

export function across({ origin, direction }, { x, y }) {
  return (y - origin.y) * direction.x - (x - origin.x) * direction.y;
}

export function mean(points) {
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  return { x: x / points.length, y: y / points.length };
}
