/** Finds the tip of a dart from the pixels that changed when it landed. */

/** Below this length-to-width ratio the dart is seen end-on and has no visible tip. */
const MIN_ELONGATION = 1.6;
/** Share of the dart's length, from each end, used for comparing the two ends. */
const END_SHARE = 0.35;
/** Pixels this close to the very end are averaged to get the tip. */
const TIP_DEPTH = 2;
/** How far along the axis, in dart lengths, a separate piece may be from the main piece. */
const MAX_GAP = 0.5;
const MIN_PIECE_PIXELS = 6;

export function findTip(groups) {
  const [main, ...others] = groups;
  const pixels = [...main, ...collinearPieces(main, others)];
  const axis = fitAxis(pixels);
  if (axis.length < axis.width * MIN_ELONGATION) {
    return axis.centre;
  }
  const placed = pixels.map((pixel) => ({ pixel, ...alongAxis(axis, pixel) }));
  const reach = axis.length * END_SHARE;
  const startWidth = spread(placed.filter(({ along }) => along < axis.start + reach));
  const endWidth = spread(placed.filter(({ along }) => along > axis.end - reach));
  // Flights are much wider than the point, so the narrow end is in the board.
  const tipPixels =
    startWidth < endWidth
      ? placed.filter(({ along }) => along <= axis.start + TIP_DEPTH)
      : placed.filter(({ along }) => along >= axis.end - TIP_DEPTH);
  return mean(tipPixels.map(({ pixel }) => pixel));
}

/** A dart is often split where it has the same shade as the board behind it. */
function collinearPieces(main, others) {
  const axis = fitAxis(main);
  const maxGap = axis.length * MAX_GAP;
  return others
    .filter((piece) => {
      const { along, across } = alongAxis(axis, mean(piece));
      return (
        piece.length >= MIN_PIECE_PIXELS &&
        Math.abs(across) <= axis.width / 2 &&
        along > axis.start - maxGap &&
        along < axis.end + maxGap
      );
    })
    .flat();
}

function fitAxis(pixels) {
  const centre = mean(pixels);
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const { x, y } of pixels) {
    xx += (x - centre.x) ** 2;
    xy += (x - centre.x) * (y - centre.y);
    yy += (y - centre.y) ** 2;
  }
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  const axis = { centre, direction: { x: Math.cos(angle), y: Math.sin(angle) } };
  const placed = pixels.map((pixel) => alongAxis(axis, pixel));
  const [start, end] = range(placed.map(({ along }) => along));
  return { ...axis, start, end, length: end - start + 1, width: spread(placed) };
}

function alongAxis({ centre, direction }, { x, y }) {
  const dx = x - centre.x;
  const dy = y - centre.y;
  return {
    along: dx * direction.x + dy * direction.y,
    across: dy * direction.x - dx * direction.y,
  };
}

function spread(placed) {
  const [low, high] = range(placed.map(({ across }) => across));
  return high - low + 1;
}

function range(values) {
  return values.reduce(
    ([low, high], value) => [Math.min(low, value), Math.max(high, value)],
    [Infinity, -Infinity],
  );
}

function mean(points) {
  const sum = points.reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}
