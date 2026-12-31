import assert from 'node:assert/strict';
import test from 'node:test';
import { hitLabel } from '../../js/board.js';
import { findCheckout } from '../../js/games/checkout.js';
import { defaultOptions, getGame } from '../../js/games/index.js';
import {
  addDart,
  averagePerVisit,
  correctDart,
  createMatch,
  endVisitWithMisses,
  isValidMatch,
  replay,
  undoDart,
} from '../../js/match.js';

/** "T20 D5 7 25 B -" to hits. */
function parse(text) {
  return text.split(' ').map((word) => {
    if (word === '-') return { sector: 0, multiplier: 1 };
    if (word === 'B') return { sector: 25, multiplier: 2 };
    const multiplier = { D: 2, T: 3 }[word[0]] ?? 1;
    return { sector: Number(word.replace(/\D/, '')), multiplier };
  });
}

function play(gameId, options, darts, overrides = {}) {
  const config = {
    players: ['A', 'B'],
    gameId,
    options: { ...defaultOptions(getGame(gameId)), ...options },
    legsToWin: 1,
    setsToWin: 1,
    ...overrides,
  };
  return parse(darts).reduce(addDart, createMatch(config));
}

const scores = (match) => replay(match).players.map((player) => player.game.score);

test('x01 subtracts and changes player after three darts', () => {
  const match = play('x01', {}, 'T20 T20 T20 5');
  assert.deepEqual(scores(match), [321, 496]);
  assert.equal(averagePerVisit(replay(match).players[0]), 180);
});

test('x01 bust restores the score and ends the visit', () => {
  const match = play('x01', { startScore: 101 }, 'T20 T20');
  assert.deepEqual(scores(match), [101, 101]);
  assert.equal(replay(match).current, 1);
  assert.equal(replay(match).lastVisit.isBust, true);
});

test('double out: one left or a single finish is a bust, a double or bull wins', () => {
  assert.deepEqual(scores(play('x01', { startScore: 101 }, 'T20 D20')), [101, 101]);
  assert.deepEqual(
    scores(play('x01', { startScore: 101 }, 'T20 1 20 - - - 20')),
    [20, 101],
  );
  assert.equal(replay(play('x01', { startScore: 101 }, 'T17 B')).winner, 0);
});

test('out rules differ', () => {
  const finishOnTreble = 'T20 5 T12';
  assert.equal(replay(play('x01', { startScore: 101 }, finishOnTreble)).winner, null);
  const master = { startScore: 101, outRule: 'master' };
  assert.equal(replay(play('x01', master, finishOnTreble)).winner, 0);
  const straight = { startScore: 101, outRule: 'straight' };
  assert.equal(replay(play('x01', straight, 'T20 T7 20')).winner, 0);
});

test('double in counts only from the first double', () => {
  assert.deepEqual(scores(play('x01', { inRule: 'double' }, '20 D10 20')), [461, 501]);
});

test('legs and sets: starter alternates and the match ends', () => {
  const options = { startScore: 101 };
  const rounds = { legsToWin: 2, setsToWin: 1 };
  const oneLeg = play('x01', options, 'T17 B', rounds);
  assert.equal(replay(oneLeg).current, 1);
  assert.deepEqual(scores(oneLeg), [101, 101]);
  const finished = play('x01', options, 'T17 B - - - T17 B', rounds);
  assert.equal(replay(finished).winner, 0);
  assert.equal(addDart(finished, parse('20')[0]), finished);
  assert.equal(replay(undoDart(finished)).winner, null);
});

test('correction that busts early does not leak darts to the next player', () => {
  const match = play('x01', { startScore: 101 }, 'T20 1 1');
  const corrected = correctDart(match, 1, parse('T20')[0]);
  assert.equal(corrected.darts.length, 2);
  assert.deepEqual(scores(corrected), [101, 101]);
});

test('ending a visit fills it with misses', () => {
  const match = endVisitWithMisses(play('x01', {}, '20'));
  assert.equal(match.darts.length, 3);
  assert.equal(replay(match).current, 1);
});

test('cricket marks, points and win', () => {
  const [a, b] = replay(play('cricket', {}, 'T20 20 5')).players;
  assert.equal(a.game.points, 20);
  assert.equal(a.game.marks[20], 3);
  assert.equal(b.game.points, 0);
  const cutThroat = replay(play('cricket', { scoring: 'cutThroat' }, 'T20 20 5')).players;
  assert.deepEqual(
    cutThroat.map((player) => player.game.points),
    [0, 20],
  );
  const win = play('cricket', {}, 'T20 T19 T18 - - - T17 T16 T15 - - - B 25');
  assert.equal(replay(win).winner, 0);
});

test('cricket gives no points when everyone has closed the number', () => {
  const [a] = replay(play('cricket', {}, 'T20 - - T20 - - 20')).players;
  assert.equal(a.game.points, 0);
});

test('clock advances in order and finishes on bull', () => {
  assert.equal(replay(play('clock', {}, '1 3 2')).players[0].game.reached, 2);
  const solo = { players: ['A'] };
  const jumps = 'T1 T4 T7 T10 T13 T16 T19 25';
  assert.equal(replay(play('clock', { multipliers: 'jump' }, jumps, solo)).winner, 0);
});

test('checkout suggestions', () => {
  const route = (score, darts = 3) =>
    findCheckout(score, darts, 'double')?.map(hitLabel).join(' ') ?? null;
  assert.equal(route(170), 'T20 T20 Bull');
  assert.equal(route(100), 'T20 D20');
  assert.equal(route(85), 'T15 D20');
  assert.equal(route(60), '20 D20');
  assert.equal(route(40), 'D20');
  assert.equal(route(169), null);
  assert.equal(route(100, 1), null);
});

test('saved matches are validated', () => {
  const match = play('x01', {}, '20');
  assert.equal(isValidMatch(JSON.parse(JSON.stringify(match))), true);
  assert.equal(isValidMatch(null), false);
  assert.equal(isValidMatch({ ...match, darts: [{ sector: 21, multiplier: 1 }] }), false);
  assert.equal(
    isValidMatch({ ...match, config: { ...match.config, gameId: 'golf' } }),
    false,
  );
});
