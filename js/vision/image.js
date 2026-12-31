/** Small grey-scale image helpers. An image is a Uint8Array of width * height pixels. */

/** Grey levels a pixel must differ by; above camera noise, below a dart's contrast. */
const CHANGE_THRESHOLD = 28;

/** Converts RGBA pixels to grey and blurs 3 x 3 to suppress sensor noise. */
export function toBlurredGray(rgba, width, height) {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i += 1) {
    // Integer version of the usual luma weights 0.299, 0.587 and 0.114.
    gray[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
  }
  const blurred = gray.slice();
  const columnSum = (i) => gray[i - width] + gray[i] + gray[i + width];
  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    let left = columnSum(row);
    let middle = columnSum(row + 1);
    for (let i = row + 1; i < row + width - 1; i += 1) {
      const right = columnSum(i + 1);
      blurred[i] = (left + middle + right) / 9;
      left = middle;
      middle = right;
    }
  }
  return blurred;
}

/**
 * Indices among `region` whose pixels differ between the images. The mean difference is
 * removed first, because automatic exposure shifts the brightness of the whole picture.
 * Plain loops, because this runs several times for every frame, also on phones.
 */
export function changedPixels(image, reference, region) {
  let sum = 0;
  for (let k = 0; k < region.length; k += 1) {
    const i = region[k];
    sum += image[i] - reference[i];
  }
  const shift = sum / region.length;
  const upper = shift + CHANGE_THRESHOLD;
  const lower = shift - CHANGE_THRESHOLD;
  const changed = [];
  for (let k = 0; k < region.length; k += 1) {
    const i = region[k];
    const difference = image[i] - reference[i];
    if (difference > upper || difference < lower) {
      changed.push(i);
    }
  }
  return changed;
}

/** Groups pixels that are at most `reach` pixels apart, largest group first. */
export function connectedGroups(pixels, width, reach) {
  const unvisited = new Set(pixels);
  const groups = [];
  for (const seed of pixels) {
    if (!unvisited.delete(seed)) {
      continue;
    }
    const group = [seed];
    for (let next = 0; next < group.length; next += 1) {
      for (let dy = -reach; dy <= reach; dy += 1) {
        for (let dx = -reach; dx <= reach; dx += 1) {
          const neighbour = group[next] + dy * width + dx;
          if (unvisited.delete(neighbour)) {
            group.push(neighbour);
          }
        }
      }
    }
    groups.push(group.map((i) => ({ x: i % width, y: Math.floor(i / width) })));
  }
  return groups.sort((a, b) => b.length - a.length);
}
