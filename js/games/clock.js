import { BULL } from '../board.js';

const LAST_NUMBER = 20;

export const clock = {
  id: 'clock',
  name: 'Kello',
  description: 'Osu järjestyksessä 1–20 ja lopuksi bulliin.',
  statLabel: 'Eteneminen / vuoro',
  fields: [
    {
      key: 'multipliers',
      label: 'Tupla ja tripla',
      defaultValue: 'single',
      choices: [
        { value: 'single', label: 'Yksi askel' },
        { value: 'jump', label: 'Hyppää 2 tai 3' },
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

  hint(state) {
    return `Tähtää: ${this.mainFigure(state)}`;
  },
};

function currentTarget(state) {
  return state.reached >= LAST_NUMBER ? BULL : state.reached + 1;
}
