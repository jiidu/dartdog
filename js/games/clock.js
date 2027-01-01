import { BULL } from '../board.js';

const LAST_NUMBER = 20;

export const clock = {
  id: 'clock',
  name: 'Around the clock',
  description: 'Hit 1–20 in order and finish on the bull.',
  statLabel: 'Per turn',
  fields: [
    {
      key: 'multipliers',
      label: 'Doubles and trebles',
      summary: (label) => `Doubles and trebles: ${label.toLowerCase()}`,
      defaultValue: 'single',
      choices: [
        { value: 'single', label: 'One step' },
        { value: 'jump', label: 'Jump 2 or 3' },
      ],
    },
  ],

  createState() {
    return { reached: 0 };
  },

  throwDart(state, opponents, hit, options) {
    if (hit.sector !== currentTarget(state)) {
      return 'continue';
    }
    if (hit.sector === BULL) {
      state.reached += 1;
      return 'win';
    }
    const steps = options.multipliers === 'jump' ? hit.multiplier : 1;
    state.reached = Math.min(LAST_NUMBER, state.reached + steps);
    return 'continue';
  },

  progress(before, after) {
    return after.reached - before.reached;
  },

  mainFigure(state) {
    const target = currentTarget(state);
    return target === BULL ? 'Bull' : `${target}`;
  },

  visitCall(before, after) {
    const steps = after.reached - before.reached;
    return steps === 0 ? 'No score' : `${steps} hit`;
  },

  needCall(state) {
    return `aim for ${this.mainFigure(state)}`;
  },

  hint(state) {
    return `Aim for: ${this.mainFigure(state)}`;
  },
};

function currentTarget(state) {
  return state.reached >= LAST_NUMBER ? BULL : state.reached + 1;
}
