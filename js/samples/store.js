/** The pictures are too large for localStorage, so they are kept in IndexedDB. */

const DATABASE = 'dartdog';
const DATABASE_VERSION = 1;
const STORE = 'samples';
/**
 * An issue on GitHub takes a file of 25 MB, and pictures grow by a third as text. The oldest ones
 * make room for the new.
 */
const MAX_PICTURE_BYTES = 18_000_000;

/** Returns the id of the sample. */
export async function addSample(sample) {
  return inStore('readwrite', async (store) => {
    const id = await result(store.add(sample));
    const samples = await result(store.getAll());
    const ids = await result(store.getAllKeys());
    ids.slice(0, countTooMany(samples)).forEach((oldId) => store.delete(oldId));
    return id;
  });
}

/** How many of the first samples must go for the rest to fit. */
export function countTooMany(samples) {
  let bytes = 0;
  const lastTooMany = samples.findLastIndex(({ before, after }) => {
    bytes += before.size + after.size;
    return bytes > MAX_PICTURE_BYTES;
  });
  return lastTooMany + 1;
}

/** Does nothing when the sample has been deleted, so that deleted pictures never come back. */
export async function updateSample(id, changes) {
  return inStore('readwrite', async (store) => {
    const sample = await result(store.get(id));
    if (sample) {
      await result(store.put({ ...sample, ...changes }, id));
    }
  });
}

export async function deleteSample(id) {
  return inStore('readwrite', (store) => result(store.delete(id)));
}

export async function countSamples() {
  return inStore('readonly', (store) => result(store.count()));
}

export async function loadSamples() {
  return inStore('readonly', (store) => result(store.getAll()));
}

export async function deleteSamples() {
  return inStore('readwrite', (store) => result(store.clear()));
}

async function inStore(mode, work) {
  const opening = indexedDB.open(DATABASE, DATABASE_VERSION);
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore(STORE, { autoIncrement: true });
  };
  const database = await result(opening);
  try {
    const transaction = database.transaction(STORE, mode);
    const finished = new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
    const [value] = await Promise.all([work(transaction.objectStore(STORE)), finished]);
    return value;
  } finally {
    database.close();
  }
}

function result(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
