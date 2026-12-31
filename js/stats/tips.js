/**
 * What to practise, from the statistics. Every rule needs enough darts first, because a few darts
 * tell more about luck than about skill. The limits are rough values for hobby players.
 */
import { targetRate } from './player-stats.js';

const MAX_TIPS = 3;
const MIN_VISITS = 30;
const MIN_SCORING_DARTS = 90;
const MIN_FINISH_DARTS = 20;
/** Tries at one number or double before it is compared with the others. */
const MIN_TRIES = 10;

const LOW_FINISH_RATE = 0.15;
const LOW_TREBLE_RATE = 0.08;
const HIGH_BUST_RATE = 0.12;
/** A target is weak when it is hit this much less often than the others on average. */
const WEAK_SHARE = 0.6;
/** Differences below two standard deviations are likely to be chance. */
const CLEAR_DEVIATIONS = 2;

/** The most useful tips first: { title, text }. */
export function practiceTips(stats) {
  return stats
    .flatMap((gameStats) => RULES[gameStats.game.id].map((rule) => rule(gameStats)))
    .filter(Boolean)
    .slice(0, MAX_TIPS);
}

const RULES = {
  x01: [finishing, weakDouble, drift, trebles, busts],
  cricket: [],
  clock: [weakNumber],
  practice: [],
};

function finishing({ targets }) {
  const tries = [...targets.values()].reduce((sum, target) => sum + target.tries, 0);
  const rate = targetRate(targets);
  if (tries < MIN_FINISH_DARTS || rate >= LOW_FINISH_RATE) {
    return null;
  }
  return {
    title: 'Practise finishing',
    text: `${percent(rate)} of your darts at a finish hit the double. Play 101 with double out: most of its darts are at doubles.`,
  };
}

function weakDouble({ targets }) {
  const weakest = weakestTarget(targets);
  return (
    weakest && {
      title: `Practise ${weakest.name}`,
      text: `You hit it with ${weakest.hits} of ${weakest.tries} darts, less often than your other doubles. Choose it in Target practice and throw ten turns.`,
    }
  );
}

function weakNumber({ targets }) {
  const weakest = weakestTarget(targets);
  return (
    weakest && {
      title: `Practise ${weakest.name}`,
      text: `In Around the clock you hit it with ${weakest.hits} of ${weakest.tries} darts, less often than the other numbers.`,
    }
  );
}

function drift({ x01: { scoring } }) {
  const { leftOf20, rightOf20, darts } = scoring;
  const difference = Math.abs(leftOf20 - rightOf20);
  const isClear = difference > CLEAR_DEVIATIONS * Math.sqrt(leftOf20 + rightOf20);
  if (darts < MIN_SCORING_DARTS || !isClear) {
    return null;
  }
  const [side, sector] = leftOf20 > rightOf20 ? ['left', 5] : ['right', 1];
  return {
    title: `Your darts drift to the ${side}`,
    text: `When you aim for 20, more darts land in ${sector} than on the other side (${Math.max(leftOf20, rightOf20)} against ${Math.min(leftOf20, rightOf20)}). Check your stance and follow through straight at the target.`,
  };
}

function trebles({ x01: { scoring } }) {
  const rate = scoring.trebles / scoring.darts;
  if (scoring.darts < MIN_SCORING_DARTS || rate >= LOW_TREBLE_RATE) {
    return null;
  }
  return {
    title: 'Practise the treble 20',
    text: `${percent(rate)} of your scoring darts hit a treble. Choose T20 in Target practice and follow your hits.`,
  };
}

function busts({ x01: { visits, busts: count } }) {
  const rate = count / visits;
  if (visits < MIN_VISITS || rate <= HIGH_BUST_RATE) {
    return null;
  }
  return {
    title: 'Avoid busts',
    text: `${percent(rate)} of your turns go bust. Follow the suggested checkout, and leave an even number for the last dart.`,
  };
}

/** The target that is clearly hit less often than the others, or null. */
function weakestTarget(targets) {
  const candidates = [...targets]
    .filter(([, { tries }]) => tries >= MIN_TRIES)
    .map(([name, target]) => ({ name, ...target, rate: target.hits / target.tries }))
    .sort((a, b) => a.rate - b.rate);
  const [weakest] = candidates;
  if (candidates.length < 2) {
    return null;
  }
  const others = new Map([...targets].filter(([name]) => name !== weakest.name));
  return weakest.rate < targetRate(others) * WEAK_SHARE ? weakest : null;
}

export function percent(share) {
  return `${Math.round(share * 100)}%`;
}
