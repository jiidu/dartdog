import assert from 'node:assert/strict';
import test from 'node:test';
import { MISS, parseHitLabel } from '../../js/board.js';
import { CHECKED_BY, SampleLabels } from '../../js/samples/labels.js';
import { cropAround, cutOut } from '../../js/samples/pictures.js';
import { countTooMany } from '../../js/samples/store.js';

const darts = (...labels) => labels.map(parseHitLabel);

function followOne(position, guess) {
  const checks = [];
  const labels = new SampleLabels(({ result, checkedBy }) =>
    checks.push([result, checkedBy]),
  );
  labels.add(position, { guess });
  return { labels, checks };
}

test('a correction becomes the result of the picture', () => {
  const { labels, checks } = followOne(1, '20');
  labels.follow(darts('T20', '20'), 0);
  assert.deepEqual(checks, []);
  labels.confirm(1, CHECKED_BY.correction);
  labels.follow(darts('T20', '1'), 0);
  assert.deepEqual(checks, [['1', 'correction']]);
});

test('a right guess that the player accepts is told once', () => {
  const { labels, checks } = followOne(0, '20');
  labels.confirm(0, CHECKED_BY.question);
  labels.follow(darts('20'), 0);
  labels.follow(darts('20', '5'), 0);
  assert.deepEqual(checks, [['20', 'question']]);
});

test('undoing takes the result away, and the next dart does not give a new one', () => {
  const { labels, checks } = followOne(0, '20');
  labels.confirm(0, CHECKED_BY.question);
  labels.follow(darts('20'), 0);
  labels.follow([], 0);
  labels.follow(darts('5'), 0);
  assert.deepEqual(checks, [
    ['20', 'question'],
    [null, 'question'],
  ]);
});

test('a dart that fell out, or that can no longer be corrected, is forgotten', () => {
  const fallen = followOne(0, '20');
  fallen.labels.settle(0);
  fallen.labels.confirm(0, CHECKED_BY.question);
  fallen.labels.follow([MISS], 0);
  assert.deepEqual(fallen.checks, []);

  const old = followOne(0, '20');
  old.labels.follow(darts('20', '5', '1', '5'), 3);
  assert.equal(old.labels.samples.size, 0);
});

test('the oldest pictures make room when the file would be too large for an issue', () => {
  const sample = { before: { size: 4_000_000 }, after: { size: 4_000_000 } };
  assert.equal(countTooMany([sample, sample]), 0);
  assert.equal(countTooMany([sample, sample, sample]), 1);
});

test('only the dart and its surroundings are cut out of the frame', () => {
  const frame = { width: 200, height: 100 };
  const points = [
    { x: 100, y: 5 },
    { x: 120, y: 25 },
  ];
  assert.deepEqual(cropAround(points, frame), { x: 92, y: 0, width: 37, height: 34 });
});

test('pixels that the recognition does not use are left black', () => {
  const frame = { width: 4, height: 2, data: new Uint8ClampedArray(4 * 2 * 4).fill(200) };
  const crop = { x: 1, y: 0, width: 2, height: 2 };
  const PIXEL_IN_CROP = 6;
  const PIXEL_OUTSIDE = 4;
  const pixels = cutOut(frame, crop, [PIXEL_IN_CROP, PIXEL_OUTSIDE]);
  assert.deepEqual([...pixels.filter((_, i) => i % 4 === 0)], [0, 0, 0, 200]);
});
