import { h } from './dom.js';

/** Safari reads the file only after the click has been handled. */
const READING_TIME_MS = 60_000;

/** `parts` are texts or blobs. */
export function download(fileName, type, parts) {
  const url = URL.createObjectURL(new Blob(parts, { type }));
  h('a', { href: url, download: fileName }).click();
  setTimeout(() => URL.revokeObjectURL(url), READING_TIME_MS);
}
