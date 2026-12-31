/**
 * What the camera is unsure of. The game goes on with the best guess, and a question stays open
 * until it is answered or its visit can no longer be corrected. A question is
 * { position, text, options }, where `position` is the index of the dart in the match.
 */
import { MISS, hitLabel } from './board.js';

/** More alternatives than this would be slower to read than the number pad is to use. */
const MAX_OPTIONS = 3;

/** Null when the camera is sure. */
export function uncertainDart(position, options) {
  if (options.length < 2) {
    return null;
  }
  const text = `Scored as ${hitLabel(options[0])}, but it was hard to see. Which was it?`;
  return { position, text, options: options.slice(0, MAX_OPTIONS) };
}

export function fallenDart(position, hit) {
  return {
    position,
    text: `${hitLabel(hit)} fell out and now counts as a miss. Is that right?`,
    options: [MISS, hit],
  };
}

/** For darts that bounced off, or that the camera missed. */
export function unseenDarts(positions) {
  return positions.map((position) => ({
    position,
    text: 'A dart was not seen in the board. Was it a miss?',
    options: [MISS],
  }));
}

/** Drops the questions of darts that can no longer be corrected, or that were undone. */
export function openQuestions(questions, visit) {
  if (!visit) {
    return [];
  }
  const end = visit.firstDart + visit.hits.length;
  return questions.filter(
    ({ position }) => position >= visit.firstDart && position < end,
  );
}
