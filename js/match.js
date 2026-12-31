/**
 * A match is only { config, darts }: the score is always replayed from the darts.
 * That makes undo, corrections and saving trivial, and a match is at most some hundreds of darts.
 */
import { MISS, isValidHit } from './board.js';
import { getGame } from './games/index.js';

export const DARTS_PER_VISIT = 3;
const MAX_ROUNDS = 99;

export function createMatch(config) {
  return { config, darts: [] };
}

export function replay({ config, darts }) {
  const game = getGame(config.gameId);
  const state = {
    game,
    config,
    players: config.players.map((name) => ({
      name,
      legs: 0,
      sets: 0,
      progress: 0,
      dartsThrown: 0,
      game: game.createState(config.options),
    })),
    current: 0,
    legStarter: 0,
    winner: null,
    visit: null,
    lastVisit: null,
    /** Every finished visit, for the statistics. */
    visits: [],
  };
  startVisit(state, 0, 0);
  darts.forEach((hit, index) => applyDart(state, hit, index + 1));
  return state;
}

export function addDart(match, hit) {
  if (replay(match).winner !== null) {
    return match;
  }
  return { ...match, darts: [...match.darts, hit] };
}

export function undoDart(match) {
  return { ...match, darts: match.darts.slice(0, -1) };
}

/** The visit whose darts can still be corrected: the open one, or the one just finished. */
export function correctableVisit(state) {
  return state.visit.hits.length > 0 ? state.visit : state.lastVisit;
}

export function correctDart(match, dartIndex, hit) {
  const visit = correctableVisit(replay(match));
  const correctedHits = visit.hits.map((old, index) => (index === dartIndex ? hit : old));
  let corrected = { ...match, darts: match.darts.slice(0, visit.firstDart) };
  for (const correctedHit of correctedHits) {
    corrected = addDart(corrected, correctedHit);
    // The correction may end the visit early; the rest must not go to the next player.
    if (replay(corrected).visit.hits.length === 0) {
      break;
    }
  }
  return corrected;
}

export function endVisitWithMisses(match) {
  let ended = match;
  do {
    ended = addDart(ended, MISS);
  } while (replay(ended).visit.hits.length > 0);
  return ended;
}

export function averagePerVisit(player) {
  if (player.dartsThrown === 0) {
    return 0;
  }
  return (player.progress / player.dartsThrown) * DARTS_PER_VISIT;
}

/** Saved matches come from outside the program, so check them before use. */
export function isValidMatch(match) {
  const config = match?.config;
  if (!Array.isArray(match?.darts) || !match.darts.every(isValidHit)) {
    return false;
  }
  return isValidConfig(config);
}

export function isValidConfig(config) {
  const isRoundCount = (value) =>
    Number.isInteger(value) && value >= 1 && value <= MAX_ROUNDS;
  if (!Array.isArray(config?.players) || !isRoundCount(config.legsToWin)) {
    return false;
  }
  if (config.players.length === 0 || !isRoundCount(config.setsToWin)) {
    return false;
  }
  try {
    return getGame(config.gameId).fields.every((field) =>
      field.choices.some((choice) => choice.value === config.options?.[field.key]),
    );
  } catch {
    // An unknown game id simply means that the saved data is not usable.
    return false;
  }
}

function startVisit(state, player, firstDart) {
  state.current = player;
  state.visit = {
    player,
    firstDart,
    hits: [],
    isBust: false,
    isWin: false,
    before: structuredClone(state.players[player].game),
  };
}

function applyDart(state, hit, dartsSoFar) {
  if (state.winner !== null) {
    return;
  }
  const player = state.players[state.current];
  const opponents = state.players
    .filter((other) => other !== player)
    .map((other) => other.game);
  const outcome = state.game.throwDart(player.game, opponents, hit, state.config.options);
  state.visit.hits.push(hit);

  state.visit.isWin = outcome === 'win';
  if (outcome === 'bust') {
    player.game = structuredClone(state.visit.before);
    state.visit.isBust = true;
  }
  if (outcome === 'continue' && state.visit.hits.length < DARTS_PER_VISIT) {
    return;
  }
  finishVisit(state, player);
  const next =
    outcome === 'win'
      ? finishLeg(state, player)
      : (state.current + 1) % state.players.length;
  startVisit(state, next, dartsSoFar);
}

function finishVisit(state, player) {
  player.dartsThrown += state.visit.hits.length;
  state.visit.progress = state.game.progress(state.visit.before, player.game);
  player.progress += state.visit.progress;
  state.lastVisit = state.visit;
  state.visits.push(state.visit);
}

/** Returns the player who starts the next leg. */
function finishLeg(state, player) {
  const { legsToWin, setsToWin, options } = state.config;
  player.legs += 1;
  if (player.legs === legsToWin) {
    player.sets += 1;
    if (player.sets === setsToWin) {
      state.winner = state.current;
      return state.current;
    }
    state.players.forEach((other) => {
      other.legs = 0;
    });
  }
  state.players.forEach((other) => {
    other.game = state.game.createState(options);
  });
  state.legStarter = (state.legStarter + 1) % state.players.length;
  return state.legStarter;
}
