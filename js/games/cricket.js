import { BULL } from '../board.js';

export const CRICKET_TARGETS = [20, 19, 18, 17, 16, 15, BULL];
export const MARKS_TO_CLOSE = 3;

export const cricket = {
  id: 'cricket',
  name: 'Cricket',
  description: 'Close 15–20 and the bull with three hits each, and collect points.',
  statLabel: 'MPR',
  fields: [
    {
      key: 'scoring',
      label: 'Points',
      summary: (label) => `${label} points`,
      defaultValue: 'standard',
      choices: [
        { value: 'standard', label: 'Standard' },
        { value: 'cutThroat', label: 'Cut-throat' },
      ],
    },
  ],

  createState() {
    return {
      points: 0,
      usefulMarks: 0,
      marks: Object.fromEntries(CRICKET_TARGETS.map((target) => [target, 0])),
    };
  },

  throwDart(state, opponents, hit, options) {
    if (!CRICKET_TARGETS.includes(hit.sector)) {
      return 'continue';
    }
    const closingMarks = Math.min(
      hit.multiplier,
      MARKS_TO_CLOSE - state.marks[hit.sector],
    );
    const extraMarks = hit.multiplier - closingMarks;
    state.marks[hit.sector] += closingMarks;
    state.usefulMarks += closingMarks;

    const openOpponents = opponents.filter((opponent) => !isClosed(opponent, hit.sector));
    if (extraMarks > 0 && openOpponents.length > 0) {
      state.usefulMarks += extraMarks;
      const receivers = options.scoring === 'cutThroat' ? openOpponents : [state];
      receivers.forEach((receiver) => {
        receiver.points += extraMarks * hit.sector;
      });
    }
    return hasWon(state, opponents, options) ? 'win' : 'continue';
  },

  progress(before, after) {
    return after.usefulMarks - before.usefulMarks;
  },

  mainFigure(state) {
    return `${state.points}`;
  },

  visitCall(before, after) {
    const marks = after.usefulMarks - before.usefulMarks;
    if (marks === 0) {
      return 'No score';
    }
    return marks === 1 ? '1 mark' : `${marks} marks`;
  },

  needCall() {
    return '';
  },

  hint() {
    return '';
  },
};

function isClosed(state, target) {
  return state.marks[target] >= MARKS_TO_CLOSE;
}

function hasWon(state, opponents, options) {
  const isLeading = opponents.every((opponent) =>
    options.scoring === 'cutThroat'
      ? state.points <= opponent.points
      : state.points >= opponent.points,
  );
  return isLeading && CRICKET_TARGETS.every((target) => isClosed(state, target));
}
