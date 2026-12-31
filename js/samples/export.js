/** The file that takes the pictures out of the browser. */

const FORMAT_VERSION = 1;

/**
 * Returns the parts of a JSON file. Each dart is a part of its own, because one text with all the
 * pictures could be too long for a phone.
 */
export async function toFileParts(samples) {
  const parts = [`{"app":"DartDog","formatVersion":${FORMAT_VERSION},"samples":[`];
  for (const [index, sample] of samples.entries()) {
    const [before, after] = await Promise.all([
      toDataUrl(sample.before),
      toDataUrl(sample.after),
    ]);
    const text = JSON.stringify({ ...sample, before, after });
    parts.push(new Blob([index > 0 ? ',\n' : '\n', text]));
  }
  return [...parts, '\n]}\n'];
}

function toDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
