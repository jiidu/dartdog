import assert from 'node:assert/strict';
import test from 'node:test';
import { applauseFor } from '../../js/applause.js';
import { defaultOptions, getGame } from '../../js/games/index.js';
import { addDart, createMatch, replay } from '../../js/match.js';

const TREBLE_20 = { sector: 20, multiplier: 3 };
const SINGLE_20 = { sector: 20, multiplier: 1 };
const SINGLE_1 = { sector: 1, multiplier: 1 };

function applauseAfter(darts, startScore = 501) {
  const config = {
    players: ['Ann', 'Bob'],
    gameId: 'x01',
    options: { ...defaultOptions(getGame('x01')), startScore },
    legsToWin: 1,
    setsToWin: 1,
  };
  const match = darts.reduce(addDart, createMatch(config));
  return applauseFor(replay(match), darts.at(-1));
}

test('a good dart or visit gets a short applause and a great visit a long one', () => {
  assert.equal(applauseAfter([SINGLE_20]), null);
  assert.equal(applauseAfter([TREBLE_20]), 'short');
  assert.equal(applauseAfter([TREBLE_20, SINGLE_20, SINGLE_1]), null);
  assert.equal(applauseAfter([TREBLE_20, SINGLE_20, SINGLE_20]), 'short');
  assert.equal(applauseAfter([TREBLE_20, TREBLE_20, SINGLE_20]), 'long');
});

test('a bust gets nothing', () => {
  assert.equal(applauseAfter([TREBLE_20, TREBLE_20], 101), null);
});
