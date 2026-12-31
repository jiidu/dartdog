import { BULL, SECTORS, hitLabel } from '../board.js';

const NO_GOAL = 0;
const MULTIPLIERS = { any: null, double: 2, treble: 3 };
const NUMBERS = Array.from(SECTORS, (_, index) => index + 1);

/** Only one target, again and again. The game goes on until the goal, or until it is ended. */
export const practice = {
  id: 'practice',
  name: 'Target practice',
  description:
    'Throw at one target, such as T20, and follow how often you hit it. End the game when you have had enough. The bull has no treble, so both double and treble mean the inner bull.',
  statLabel: 'Hits per turn',
  isPractice: true,
  fields: [
    {
      key: 'area',
      label: 'Area',
      defaultValue: 'treble',
      choices: [
        { value: 'treble', label: 'Treble' },
        { value: 'double', label: 'Double' },
        { value: 'any', label: 'Whole number' },
      ],
    },
    {
      key: 'number',
      label: 'Number',
      defaultValue: 20,
      choices: [
        ...NUMBERS.map((number) => ({ value: number, label: `${number}` })),
        { value: BULL, label: 'Bull' },
      ],
    },
    {
      key: 'goal',
      label: 'Hits to finish',
      defaultValue: NO_GOAL,
      choices: [
        { value: NO_GOAL, label: 'No limit' },
        ...[10, 25, 50].map((goal) => ({ value: goal, label: `${goal}` })),
      ],
    },
  ],

  createState(options) {
    return { target: this.variant(options), hits: 0, darts: 0 };
  },

  throwDart(state, opponents, hit, options) {
    state.darts += 1;
    state.hits += isOnTarget(hit, options) ? 1 : 0;
    return options.goal !== NO_GOAL && state.hits >= options.goal ? 'win' : 'continue';
  },

  progress(before, after) {
    return after.hits - before.hits;
  },

  mainFigure({ hits, darts }) {
    return `${hits}/${darts}`;
  },

  visitCall(before, after) {
    const hits = after.hits - before.hits;
    if (hits === 0) {
      return 'No hits';
    }
    return hits === 1 ? '1 hit' : `${hits} hits`;
  },

  /** The target never changes, so there is no need to repeat it after every turn. */
  needCall() {
    return null;
  },

  hint({ target }) {
    return `Aim for: ${target}`;
  },

  /** Every target has its own statistics, because a treble is much harder than a whole number. */
  variant({ area, number }) {
    if (number === BULL) {
      return area === 'any' ? '25 or Bull' : 'Bull';
    }
    return hitLabel({ sector: number, multiplier: MULTIPLIERS[area] ?? 1 });
  },
};

function isOnTarget({ sector, multiplier }, { area, number }) {
  if (sector !== number) {
    return false;
  }
  const wanted = number === BULL && area !== 'any' ? 2 : MULTIPLIERS[area];
  return wanted === null || multiplier === wanted;
}
