/**
 * Played matches. The darts themselves are kept instead of ready figures, so new statistics can
 * be calculated from old matches too. They are packed into text to fit years of games in the
 * small storage of a browser.
 */
import { hitLabel, parseHitLabel } from '../board.js';
import { isValidMatch } from '../match.js';
import { load, save } from '../storage.js';

const KEY = 'history';

/** Saves the match, or replaces its earlier version: it may be corrected after it was won. */
export function recordMatch(match) {
  if (match.darts.length === 0) {
    return;
  }
  const others = loadPacked().filter((packed) => packed?.startedAt !== match.startedAt);
  save(KEY, [...others, pack(match)]);
}

/** Oldest first. Unreadable matches are left out but stay in the storage. */
export function loadHistory() {
  return loadPacked()
    .map(unpack)
    .filter((match) => isValidMatch(match) && !Number.isNaN(Date.parse(match.startedAt)))
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
}

export function pack({ startedAt, config, darts }) {
  return { startedAt, config, darts: darts.map(hitLabel).join(' ') };
}

export function unpack(packed) {
  const labels = typeof packed?.darts === 'string' ? packed.darts.split(' ') : [null];
  return { ...packed, darts: labels.map(parseHitLabel) };
}

function loadPacked() {
  const history = load(KEY);
  return Array.isArray(history) ? history : [];
}
