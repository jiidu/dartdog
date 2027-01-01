import { hitLabel, hitValue } from '../board.js';
import { canFinishWith, findCheckout } from './checkout.js';

export const x01 = {
  id: 'x01',
  name: 'X01',
  description: 'Count down to exactly zero.',
  statLabel: 'Avg',
  fields: [
    {
      key: 'startScore',
      label: 'Starting score',
      defaultValue: 501,
      choices: [101, 170, 301, 501, 701].map((score) => ({
        value: score,
        label: `${score}`,
      })),
    },
    {
      key: 'inRule',
      label: 'In',
      summary: (label) => `${label} in`,
      defaultValue: 'straight',
      choices: [
        { value: 'straight', label: 'Straight' },
        { value: 'double', label: 'Double' },
      ],
    },
    {
      key: 'outRule',
      label: 'Out',
      summary: (label) => `${label} out`,
      defaultValue: 'double',
      choices: [
        { value: 'straight', label: 'Straight' },
        { value: 'double', label: 'Double' },
        { value: 'master', label: 'Master' },
      ],
    },
  ],

  createState(options) {
    return { score: options.startScore, isIn: options.inRule === 'straight' };
  },

  throwDart(state, opponents, hit, options) {
    if (!state.isIn) {
      if (hit.multiplier !== 2) {
        return 'continue';
      }
      state.isIn = true;
    }
    state.score -= hitValue(hit);
    if (state.score === 0) {
      return hit.sector !== 0 && canFinishWith(hit, options.outRule) ? 'win' : 'bust';
    }
    const smallestFinish = options.outRule === 'straight' ? 1 : 2;
    return state.score < smallestFinish ? 'bust' : 'continue';
  },

  progress(before, after) {
    return before.score - after.score;
  },

  mainFigure(state) {
    return `${state.score}`;
  },

  visitCall(before, after) {
    return before.score === after.score ? 'No score' : `${before.score - after.score}`;
  },

  needCall(state, options, darts) {
    const canFinish = state.isIn && findCheckout(state.score, darts, options.outRule);
    return canFinish ? `you need ${state.score}` : '';
  },

  hint(state, options, dartsLeft) {
    if (!state.isIn) {
      return 'Start with a double';
    }
    const route = findCheckout(state.score, dartsLeft, options.outRule);
    return route ? `Checkout ${route.map(hitLabel).join(' ')}` : '';
  },
};
