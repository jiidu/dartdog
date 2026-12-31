/**
 * Follows the darts that the camera has seen while they can be corrected: an answer or a correction
 * by the player tells what a dart really was.
 */
import { hitLabel } from '../board.js';

/** How the player told the result. */
export const CHECKED_BY = { question: 'question', correction: 'correction' };

export class SampleLabels {
  /** `onCheck(sample)` is called when the player has told or changed `sample.result`. */
  constructor(onCheck) {
    this.onCheck = onCheck;
    /** Samples by the index of the dart in the match. */
    this.samples = new Map();
  }

  /** `sample` needs `guess`, the label of the hit that was scored. */
  add(position, sample) {
    this.samples.set(position, { ...sample, result: sample.guess, checkedBy: null });
  }

  /** The player is telling the result of this dart. `follow` must be called with the result. */
  confirm(position, checkedBy) {
    const sample = this.samples.get(position);
    if (sample) {
      sample.checkedBy = checkedBy;
      sample.isChanged = true;
    }
  }

  /** Later changes no longer tell what the picture shows, as when the dart falls from the board. */
  settle(position) {
    this.samples.delete(position);
  }

  /**
   * `darts` are all the darts of the match, and the ones before `firstOpen` can no longer be
   * corrected. The result of an undone dart is null.
   */
  follow(darts, firstOpen) {
    for (const [position, sample] of this.samples) {
      const isUndone = position >= darts.length;
      const result = isUndone ? null : hitLabel(darts[position]);
      const isChanged = sample.isChanged || result !== sample.result;
      Object.assign(sample, { result, isChanged: false });
      if (isChanged && sample.checkedBy) {
        this.onCheck(sample);
      }
      // After an undo the next dart in this place may be another throw.
      if (isUndone || position < firstOpen) {
        this.settle(position);
      }
    }
  }
}
