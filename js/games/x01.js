import { hitLabel, hitValue } from '../board.js';
import { canFinishWith, findCheckout } from './checkout.js';

export const x01 = {
  id: 'x01',
  name: 'X01',
  description: 'Vähennä pisteet tasan nollaan.',
  statLabel: 'Keskiarvo',
  fields: [
    {
      key: 'startScore',
      label: 'Aloituspisteet',
      defaultValue: 501,
      choices: [101, 170, 301, 501, 701].map((score) => ({
        value: score,
        label: `${score}`,
      })),
    },
    {
      key: 'inRule',
      label: 'Aloitus',
      defaultValue: 'straight',
      choices: [
        { value: 'straight', label: 'Vapaa' },
        { value: 'double', label: 'Tuplalla' },
      ],
    },
    {
      key: 'outRule',
      label: 'Lopetus',
      defaultValue: 'double',
      choices: [
        { value: 'straight', label: 'Vapaa' },
        { value: 'double', label: 'Tuplalla' },
        { value: 'master', label: 'Tuplalla tai triplalla' },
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

  hint(state, options, dartsLeft) {
    if (!state.isIn) {
      return 'Aloita tuplalla';
    }
    const route = findCheckout(state.score, dartsLeft, options.outRule);
    return route ? `Lopetus: ${route.map(hitLabel).join(' – ')}` : '';
  },
};
