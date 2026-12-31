import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHitLabel } from '../../js/board.js';
import { defaultOptions, getGame } from '../../js/games/index.js';
import { replay } from '../../js/match.js';
import { nicknameOfLastVisit } from '../../js/nicknames.js';
import { createRecordKeeper } from '../../js/stats/records.js';

function match(darts, { gameId = 'x01', startScore = 501, legsToWin = 1 } = {}) {
  const options = defaultOptions(getGame(gameId));
  return {
    startedAt: '2027-01-01T12:00:00.000Z',
    config: {
      players: ['A'],
      gameId,
      options: gameId === 'x01' ? { ...options, startScore } : options,
      legsToWin,
      setsToWin: 1,
    },
    darts: darts.split(' ').map(parseHitLabel),
  };
}

const nameOf = (darts, options) =>
  nicknameOfLastVisit(replay(match(darts, options)))?.name ?? null;

test('well-known turns have names, whatever the order of the darts', () => {
  const names = {
    'T20 T20 T20': '180!',
    '20 5 1': 'Bed and Breakfast',
    '1 20 5': 'Bed and Breakfast',
    'T5 T20 T1': 'Champagne Breakfast',
    'D7 7 T7': 'Shanghai',
    'T19 T19 T19': 'Three in a Bed',
    'Bull 25 Bull': 'Hat-Trick',
    '15 20 10': 'Bag of Nuts',
    '19 T19 19': 'Baby Ton',
    '20 T20 20': 'Ton',
    'T20 T20 20': 'Ton 40',
    'D1 5 3': 'Mad House',
    '20 20 20': null,
    'Miss Miss Miss': null,
    '20 5': null,
  };
  Object.entries(names).forEach(([darts, name]) =>
    assert.equal(nameOf(darts), name, darts),
  );
});

test('finishes have their own names, and a bust has none', () => {
  assert.equal(nameOf('T20 T20 Bull', { startScore: 170 }), 'Big Fish');
  assert.equal(nameOf('T20 T20 Bull'), 'Ton 70');
  assert.equal(nameOf('T20 13 13 13 D1', { startScore: 101 }), 'Out of the Mad House');
  assert.equal(nameOf('T20 T20 T20', { startScore: 101 }), null);
  const nine = 'T20 T20 T20 T20 T20 T20 T20 T19 D12';
  assert.equal(nameOf(nine), 'Nine-Darter!');
});

test('other games have no names for points', () => {
  assert.equal(nameOf('15 20 10', { gameId: 'cricket' }), null);
  assert.equal(nameOf('D7 7 T7', { gameId: 'cricket' }), 'Shanghai');
});

test('a personal best needs something to beat', () => {
  const quietStart = Array(27).fill('1').join(' ');
  const history = [match(`${quietStart} 20 20 20`)];
  const keeper = createRecordKeeper(history);
  assert.deepEqual(keeper.brokenBy(match('20 20 20')), []);
  assert.deepEqual(keeper.brokenBy(match('T20 1 1')), ['Best turn: 62, before 60']);
  assert.deepEqual(keeper.brokenBy(match('T20 1 1 T20 1 1')), []);
  assert.deepEqual(createRecordKeeper([]).brokenBy(match('T20 1 1')), []);
});

test('a better leg and checkout are personal bests', () => {
  const slowLeg = `T20 ${Array(27).fill('1').join(' ')} 4 D5`;
  const keeper = createRecordKeeper([match(slowLeg, { startScore: 101 })]);
  assert.deepEqual(keeper.brokenBy(match('T17 Bull', { startScore: 101 })), [
    'Best leg: 2 darts, before 30',
    'Best checkout: 101, before 15',
    'Best turn: 101, before 62',
  ]);
});
