/** Statistics of one player, calculated from the darts of the saved matches. */
import { BULL, hitLabel } from '../board.js';
import { findCheckout } from '../games/checkout.js';
import { clock } from '../games/clock.js';
import { GAMES, gameTitle } from '../games/index.js';
import { x01 as x01Game } from '../games/x01.js';
import { DARTS_PER_VISIT, averagePerVisit, replay } from '../match.js';

/** The curve shows the average of this many latest matches, because single matches vary a lot. */
export const TREND_MATCHES = 5;
/** Above this no checkout exists, so the player is only collecting points. */
const HIGHEST_CHECKOUT = 170;
const FIRST_NINE_VISITS = 3;

/** Names of everyone who has thrown, latest first. */
export function playerNames(history) {
  const latestFirst = [...history].reverse();
  return [...new Set(latestFirst.flatMap((match) => match.config.players))];
}

/**
 * One entry for each game that the player has played, in the order of the game list. A game with
 * one target only has an entry for each target.
 */
export function playerStats(history, name) {
  return GAMES.flatMap((game) => {
    const matches = history.filter(
      ({ config }) => config.gameId === game.id && config.players.includes(name),
    );
    const titleOf = ({ config }) => gameTitle(game, config.options);
    return [...new Set(matches.map(titleOf))].map((title) =>
      gameStats(
        game,
        title,
        matches.filter((match) => titleOf(match) === title),
        name,
      ),
    );
  }).filter((stats) => stats.matches.length > 0);
}

function gameStats(game, title, matches, name) {
  const stats = {
    game,
    title,
    matches: [],
    played: 0,
    won: 0,
    average: 0,
    x01: emptyX01Stats(),
    /** Tries and hits for each number or double that the game told the player to aim for. */
    targets: new Map(),
  };
  matches.forEach((match) => addMatch(stats, match, match.config.players.indexOf(name)));
  stats.average = weightedAverage(stats.matches);
  stats.matches.forEach((match, index) => {
    const first = Math.max(0, index + 1 - TREND_MATCHES);
    match.trend = weightedAverage(stats.matches.slice(first, index + 1));
  });
  return stats;
}

function addMatch(stats, match, index) {
  const state = replay(match);
  const player = state.players[index];
  if (player.dartsThrown === 0) {
    return;
  }
  const isCompetition = state.players.length > 1 && state.winner !== null;
  stats.played += isCompetition ? 1 : 0;
  stats.won += isCompetition && state.winner === index ? 1 : 0;
  stats.matches.push({
    startedAt: match.startedAt,
    darts: player.dartsThrown,
    progress: player.progress,
    average: averagePerVisit(player),
  });
  const visits = state.visits.filter((visit) => visit.player === index);
  visits.forEach((visit) => addTargets(stats, visit, match.config.options));
  if (stats.game.id === 'x01') {
    visits.forEach((visit) => addX01Visit(stats.x01, visit, match.config.options));
    addLegs(stats.x01, state, index);
  }
}

function weightedAverage(matches) {
  const sum = (key) => matches.reduce((total, match) => total + match[key], 0);
  return matches.length === 0 ? 0 : (sum('progress') / sum('darts')) * DARTS_PER_VISIT;
}

/** The state of the game before each dart of the visit. */
function statesInVisit(game, visit, options) {
  const state = structuredClone(visit.before);
  return visit.hits.map((hit) => {
    const before = structuredClone(state);
    game.throwDart(state, [], hit, options);
    return before;
  });
}

/** What the player aims for is known only in some games and situations. */
const TARGET_OF = {
  /** With double out, a score that one dart can finish has only one double for it. */
  x01: (state, options) =>
    state.isIn && options.outRule === 'double'
      ? hitLabelOrNull(findCheckout(state.score, 1, options.outRule))
      : null,
  cricket: () => null,
  clock: (state) => clock.mainFigure(state),
  /** There the hits are the result itself. */
  practice: () => null,
};

/** Any part of the sector is enough in Around the clock, but a finish needs its double. */
const LANDED_ON = {
  x01: hitLabel,
  cricket: hitLabel,
  clock: ({ sector }) => (sector === BULL ? 'Bull' : `${sector}`),
  practice: hitLabel,
};

function addTargets(stats, visit, options) {
  const { id } = stats.game;
  statesInVisit(stats.game, visit, options).forEach((state, index) => {
    const target = TARGET_OF[id](state, options);
    if (target) {
      const { tries, hits } = stats.targets.get(target) ?? { tries: 0, hits: 0 };
      const isHit = LANDED_ON[id](visit.hits[index]) === target;
      stats.targets.set(target, { tries: tries + 1, hits: hits + (isHit ? 1 : 0) });
    }
  });
}

function hitLabelOrNull(route) {
  return route ? hitLabel(route[0]) : null;
}

function emptyX01Stats() {
  return {
    visits: 0,
    busts: 0,
    highestVisit: 0,
    highestCheckout: 0,
    /** Visits of at least 100, at least 140, and 180. */
    tons: 0,
    highTons: 0,
    maximums: 0,
    firstNine: { points: 0, darts: 0 },
    /** Darts thrown when no checkout is possible yet; most players aim for treble 20. */
    scoring: { darts: 0, trebles: 0, leftOf20: 0, rightOf20: 0 },
    /** Fewest darts in a won leg, for each starting score. */
    bestLegs: new Map(),
  };
}

function addX01Visit(x01, visit, options) {
  const points = visit.progress;
  x01.visits += 1;
  x01.busts += visit.isBust ? 1 : 0;
  x01.highestVisit = Math.max(x01.highestVisit, points);
  x01.highestCheckout = Math.max(x01.highestCheckout, visit.isWin ? points : 0);
  x01.maximums += points === 180 ? 1 : 0;
  x01.highTons += points >= 140 && points < 180 ? 1 : 0;
  x01.tons += points >= 100 && points < 140 ? 1 : 0;

  statesInVisit(x01Game, visit, options).forEach((state, index) => {
    if (state.isIn && state.score > HIGHEST_CHECKOUT) {
      const { sector, multiplier } = visit.hits[index];
      x01.scoring.darts += 1;
      x01.scoring.trebles += multiplier === 3 ? 1 : 0;
      x01.scoring.leftOf20 += sector === 5 ? 1 : 0;
      x01.scoring.rightOf20 += sector === 1 ? 1 : 0;
    }
  });
}

/** Goes through the legs, which end for everyone when somebody wins. */
function addLegs(x01, state, index) {
  const { startScore } = state.config.options;
  let leg = [];
  for (const visit of state.visits) {
    if (visit.player === index) {
      leg.push(visit);
      if (leg.length <= FIRST_NINE_VISITS) {
        x01.firstNine.points += visit.progress;
        x01.firstNine.darts += visit.hits.length;
      }
    }
    if (visit.isWin) {
      if (visit.player === index) {
        const darts = leg.reduce((sum, { hits }) => sum + hits.length, 0);
        const best = x01.bestLegs.get(startScore) ?? Infinity;
        x01.bestLegs.set(startScore, Math.min(best, darts));
      }
      leg = [];
    }
  }
}

/** Share of all darts at a target that hit it, or null when there were none. */
export function targetRate(targets) {
  const all = [...targets.values()];
  const tries = all.reduce((sum, target) => sum + target.tries, 0);
  const hits = all.reduce((sum, target) => sum + target.hits, 0);
  return tries === 0 ? null : hits / tries;
}
