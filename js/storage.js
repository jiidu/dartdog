const PREFIX = 'dartdog:';

export function load(key) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key));
  } catch (error) {
    console.warn(`Ignoring unreadable saved data: ${key}`, error);
    return null;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (error) {
    // Private browsing or a full disk: the game still works, it just is not remembered.
    console.warn(`Could not save: ${key}`, error);
  }
}
