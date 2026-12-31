import { clock } from './clock.js';
import { cricket } from './cricket.js';
import { x01 } from './x01.js';

export const GAMES = [x01, cricket, clock];

export function getGame(id) {
  const game = GAMES.find((candidate) => candidate.id === id);
  if (!game) {
    throw new Error(`Unknown game: ${id}`);
  }
  return game;
}

export function defaultOptions(game) {
  return Object.fromEntries(game.fields.map((field) => [field.key, field.defaultValue]));
}
