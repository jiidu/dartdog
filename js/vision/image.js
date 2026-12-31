/** Image helpers. Colour images are RGBA bytes, like the pixels of a canvas. */

const CHANNELS = 4;
const COLORS = [0, 1, 2];

/** A shadow keeps the colour and at least this share of the brightness. */
const DARKEST_SHADOW = 0.42;
/** How much the darkening may differ between the colour channels of a shadow. */
const SHADOW_COLOR_TOLERANCE = 0.09;
/**
 * A colour channel this bright may be cut off at its largest value. Then it hides how much light
 * there really is, and a shadow seems to have a colour.
 */
const OVEREXPOSED_LEVEL = 250;
/** On darker surfaces than this a shadow cannot be told from other small changes. */
const MIN_SHADED_LEVEL = 45;

/** Average of several frames of a still scene: less noise, so weaker changes can be seen. */
export class FrameAverage {
  constructor(pixelCount) {
    this.sums = new Uint16Array(pixelCount * CHANNELS);
    this.clear();
  }

  clear() {
    this.sums.fill(0);
    this.count = 0;
  }

  add(rgba) {
    for (let i = 0; i < rgba.length; i += 1) {
      this.sums[i] += rgba[i];
    }
    this.count += 1;
  }

  /** Returns the average and starts a new one. */
  take() {
    const { count } = this;
    const average = new Uint8Array(this.sums.length);
    for (let i = 0; i < average.length; i += 1) {
      average[i] = this.sums[i] / count;
    }
    this.clear();
    return average;
  }
}

/** Grey picture for noticing movement: fast, because it is made of every frame. */
export function toBlurredGray(rgba, width, height) {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i += 1) {
    // Integer version of the usual luma weights 0.299, 0.587 and 0.114.
    gray[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
  }
  const blurred = gray.slice();
  blurPlane(gray, blurred, width, height, 1, 0);
  return blurred;
}

/** Colour picture for finding darts: a red flight can be as dark as the black behind it. */
export function toBlurredColor(rgba, width, height) {
  const blurred = new Uint8Array(rgba);
  COLORS.forEach((channel) => blurPlane(rgba, blurred, width, height, CHANNELS, channel));
  return blurred;
}

/** Average of 3 x 3 pixels, which suppresses sensor noise. */
function blurPlane(source, target, width, height, step, offset) {
  const stride = width * step;
  for (let y = 1; y < height - 1; y += 1) {
    const row = y * stride + offset;
    let left = source[row - stride] + source[row] + source[row + stride];
    let i = row + step;
    let middle = source[i - stride] + source[i] + source[i + stride];
    for (; i < row + stride - step; i += step) {
      const next = i + step;
      const right = source[next - stride] + source[next] + source[next + stride];
      target[i] = (left + middle + right) / 9;
      left = middle;
      middle = right;
    }
  }
}

/** Share of the pixels in `region` that differ, and the average difference as a noise level. */
export function compareGray(image, reference, region, threshold) {
  let sum = 0;
  for (let k = 0; k < region.length; k += 1) {
    sum += image[region[k]] - reference[region[k]];
  }
  // Automatic exposure shifts the brightness of the whole picture.
  const shift = sum / region.length;
  let changed = 0;
  let total = 0;
  for (let k = 0; k < region.length; k += 1) {
    const difference = Math.abs(image[region[k]] - reference[region[k]] - shift);
    total += difference;
    if (difference > threshold) {
      changed += 1;
    }
  }
  return { changedShare: changed / region.length, noise: total / region.length };
}

/**
 * Difference of two colour images with the change of exposure and the shadows removed. The
 * channels are written out instead of looped over, because this runs for every pixel.
 */
export class ColorDifference {
  /** `tolerance` has for each pixel the difference that is not counted. */
  constructor(image, { pixels: reference, tolerance }, region) {
    this.image = image;
    this.reference = reference;
    this.tolerance = tolerance;
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let k = 0; k < region.length; k += 1) {
      const i = region[k] * CHANNELS;
      red += image[i] - reference[i];
      green += image[i + 1] - reference[i + 1];
      blue += image[i + 2] - reference[i + 2];
    }
    this.redShift = red / region.length;
    this.greenShift = green / region.length;
    this.blueShift = blue / region.length;
  }

  /** Largest difference of the colour channels in one pixel. */
  at(pixel) {
    const { image, reference } = this;
    const i = pixel * CHANNELS;
    const red = Math.abs(image[i] - reference[i] - this.redShift);
    const green = Math.abs(image[i + 1] - reference[i + 1] - this.greenShift);
    const blue = Math.abs(image[i + 2] - reference[i + 2] - this.blueShift);
    return Math.max(red, green, blue) - this.tolerance[pixel];
  }

  isShadow(pixel) {
    const { image, reference } = this;
    const i = pixel * CHANNELS;
    if (Math.min(reference[i], reference[i + 1], reference[i + 2]) < MIN_SHADED_LEVEL) {
      return false;
    }
    const shares = [this.redShift, this.greenShift, this.blueShift]
      .map((shift, channel) => ({
        share: (image[i + channel] - shift) / reference[i + channel],
        isMeasured: reference[i + channel] < OVEREXPOSED_LEVEL,
      }))
      .filter(({ isMeasured }) => isMeasured)
      .map(({ share }) => share);
    const lowest = Math.min(...shares);
    const highest = Math.max(...shares);
    return (
      lowest > DARKEST_SHADOW && highest < 1 && highest - lowest < SHADOW_COLOR_TOLERANCE
    );
  }

  changedPixels(region, threshold) {
    const changed = [];
    for (let k = 0; k < region.length; k += 1) {
      if (this.at(region[k]) > threshold && !this.isShadow(region[k])) {
        changed.push(region[k]);
      }
    }
    return changed;
  }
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
