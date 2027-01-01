import assert from 'node:assert/strict';
import test from 'node:test';
import { dartCall, visitCall } from '../../js/announcer.js';
import { defaultOptions, getGame } from '../../js/games/index.js';
import { addDart, createMatch, replay } from '../../js/match.js';

const TREBLE_20 = { sector: 20, multiplier: 3 };
const TREBLE_17 = { sector: 17, multiplier: 3 };
const BULL = { sector: 25, multiplier: 2 };
const SINGLE_1 = { sector: 1, multiplier: 1 };

function callAfter(gameId, options, darts, legsToWin = 1) {
  const config = {
    players: ['Ann', 'Bob'],
    gameId,
    options: { ...defaultOptions(getGame(gameId)), ...options },
    legsToWin,
    setsToWin: 1,
  };
  return visitCall(replay(darts.reduce(addDart, createMatch(config))));
}

test('darts are called by name', () => {
  assert.equal(dartCall(TREBLE_20), 'Treble 20');
  assert.equal(dartCall(SINGLE_1), '1');
  assert.equal(dartCall(BULL), 'Bull');
});

test('x01 calls the total, a bust, the need and the winner', () => {
  assert.equal(callAfter('x01', {}, [TREBLE_20, TREBLE_20, TREBLE_20]), '180. Next Bob.');
  assert.equal(
    callAfter('x01', { startScore: 101 }, [TREBLE_20, TREBLE_20]),
    'No score. Next Bob, you need 101.',
  );
  const checkout = [TREBLE_17, BULL];
  assert.match(callAfter('x01', { startScore: 101 }, checkout), /Ann wins the match/);
  assert.match(
    callAfter('x01', { startScore: 101 }, checkout, 2),
    /Ann wins the leg. Next Bob/,
  );
});

test('the other games call their own results', () => {
  assert.equal(
    callAfter('cricket', {}, [TREBLE_20, SINGLE_1, SINGLE_1]),
    '3 marks. Next Bob.',
  );
  assert.equal(
    callAfter('clock', {}, [SINGLE_1, SINGLE_1, SINGLE_1]),
    '1 hit. Next Bob, aim for 1.',
  );
});
