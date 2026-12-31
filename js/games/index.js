import { clock } from './clock.js';
import { cricket } from './cricket.js';
import { practice } from './practice.js';
import { x01 } from './x01.js';

export const GAMES = [x01, cricket, clock, practice];

export function getGame(id) {
  const game = GAMES.find((candidate) => candidate.id === id);
  if (!game) {
    throw new Error(`Unknown game: ${id}`);
  }
  return game;
}

/** Name of the game, with the target when the game is played at one target only. */
export function gameTitle(game, options) {
  return game.variant ? `${game.name}: ${game.variant(options)}` : game.name;
}

export function defaultOptions(game) {
  return Object.fromEntries(game.fields.map((field) => [field.key, field.defaultValue]));
}
