/** Cuts a dart out of the frames of the camera, with nothing that is not needed. */

/** The recognition compares small differences, so the compression must hardly show. */
const JPEG_QUALITY = 0.95;
/**
 * Space around the visible parts, as a share of their longer side. A point that did not show may
 * continue the dart by about a quarter, and the wires near it tell where it is.
 */
const MARGIN_SHARE = 0.4;

/** The rectangle to keep around these points, inside a frame of this size. */
export function cropAround(points, frame) {
  const range = (key, size, margin) => {
    const values = points.map((point) => point[key]);
    const smallest = values.reduce((a, b) => Math.min(a, b));
    const largest = values.reduce((a, b) => Math.max(a, b));
    return {
      start: Math.max(0, Math.floor(smallest - margin)),
      end: Math.min(size, Math.ceil(largest + margin) + 1),
      length: largest - smallest,
    };
  };
  const longest = Math.max(
    range('x', frame.width, 0).length,
    range('y', frame.height, 0).length,
  );
  const x = range('x', frame.width, longest * MARGIN_SHARE);
  const y = range('y', frame.height, longest * MARGIN_SHARE);
  return { x: x.start, y: y.start, width: x.end - x.start, height: y.end - y.start };
}

/** The cropped pixels. Only the ones in `region`, as indexes in the frame, show; others are black. */
export function cutOut(frame, crop, region) {
  const pixels = new Uint8ClampedArray(crop.width * crop.height * 4);
  const source = new Uint32Array(
    frame.data.buffer,
    frame.data.byteOffset,
    frame.data.length / 4,
  );
  const target = new Uint32Array(pixels.buffer);
  for (const pixel of region) {
    const x = (pixel % frame.width) - crop.x;
    const y = Math.floor(pixel / frame.width) - crop.y;
    if (x >= 0 && y >= 0 && x < crop.width && y < crop.height) {
      target[y * crop.width + x] = source[pixel];
    }
  }
  return pixels;
}

/** `frame` is ImageData. */
export function toPicture(frame, crop, region) {
  const { width, height } = crop;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pixels = new ImageData(cutOut(frame, crop, region), width, height);
  canvas.getContext('2d').putImageData(pixels, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('The picture could not be made')),
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}
