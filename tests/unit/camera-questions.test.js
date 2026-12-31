import assert from 'node:assert/strict';
import test from 'node:test';
import { MISS } from '../../js/board.js';
import {
  fallenDart,
  openQuestions,
  uncertainDart,
  unseenDarts,
} from '../../js/camera-questions.js';

const S20 = { sector: 20, multiplier: 1 };
const T20 = { sector: 20, multiplier: 3 };
const S1 = { sector: 1, multiplier: 1 };
const S5 = { sector: 5, multiplier: 1 };

test('asks only when there are alternatives, and offers the likeliest ones', () => {
  assert.equal(uncertainDart(0, [T20]), null);
  assert.deepEqual(uncertainDart(4, [T20, S20, S1, S5]).options, [T20, S20, S1]);
});

test('a fallen dart can be a miss or keep its score', () => {
  assert.deepEqual(fallenDart(2, T20).options, [MISS, T20]);
});

test('questions close when their visit can no longer be corrected', () => {
  const questions = [uncertainDart(2, [T20, S20]), ...unseenDarts([4, 5])];
  const positions = (visit) => openQuestions(questions, visit).map((q) => q.position);
  assert.deepEqual(positions({ firstDart: 0, hits: [S1, S1, T20] }), [2]);
  assert.deepEqual(positions({ firstDart: 3, hits: [S1, MISS, MISS] }), [4, 5]);
  assert.deepEqual(positions({ firstDart: 3, hits: [S1, MISS] }), [4]);
  assert.deepEqual(positions(null), []);
});
