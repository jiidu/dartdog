/** Projective mapping between two planes, as nine numbers in row order. */

/** Mapping that takes each of the four `from` points to the matching `to` point. */
export function homographyFromPoints(from, to) {
  const rows = from.flatMap(({ x, y }, index) => {
    const target = to[index];
    return [
      [x, y, 1, 0, 0, 0, -x * target.x, -y * target.x, target.x],
      [0, 0, 0, x, y, 1, -x * target.y, -y * target.y, target.y],
    ];
  });
  const solution = solveLinear(rows);
  return solution && [...solution, 1];
}

export function project(h, { x, y }) {
  const w = h[6] * x + h[7] * y + h[8];
  return {
    x: (h[0] * x + h[1] * y + h[2]) / w,
    y: (h[3] * x + h[4] * y + h[5]) / w,
  };
}

/** Gauss-Jordan elimination on an augmented matrix; null when there is no unique solution. */
export function solveLinear(rows) {
  const SINGULAR = 1e-10;
  const size = rows.length;
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) {
        pivot = row;
      }
    }
    if (Math.abs(rows[pivot][column]) < SINGULAR) {
      return null;
    }
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    for (let row = 0; row < size; row += 1) {
      if (row === column) {
        continue;
      }
      const factor = rows[row][column] / rows[column][column];
      for (let k = column; k <= size; k += 1) {
        rows[row][k] -= factor * rows[column][k];
      }
    }
  }
  return rows.map((row, index) => row[size] / row[index]);
}
