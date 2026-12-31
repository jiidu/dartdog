import assert from 'node:assert/strict';
import test from 'node:test';
import { hitLabel, likelyHits, pointToHit, polarToPoint } from '../../js/board.js';

const cases = [
  [0, 0, 'Bull'],
  [10, 45, '25'],
  [50, 0, '20'],
  [103, 0, 'T20'],
  [166, 0, 'D20'],
  [166, 90, 'D6'],
  [103, 180, 'T3'],
  [130, 270, '11'],
  [103, 342, 'T5'],
  [130, 8.9, '20'],
  [130, 9.1, '1'],
  [171, 0, 'Miss'],
];

for (const [radius, degrees, expected] of cases) {
  test(`${radius} mm at ${degrees} degrees is ${expected}`, () => {
    assert.equal(hitLabel(pointToHit(polarToPoint(radius, degrees))), expected);
  });
}

test('likely hits come in order, and unlikely ones are left out', () => {
  const single = { ...polarToPoint(60, 0), weight: 0.6 };
  const treble = { ...polarToPoint(103, 0), weight: 0.35 };
  const double = { ...polarToPoint(166, 0), weight: 0.05 };
  const hits = likelyHits([double, treble, single]);
  assert.deepEqual(
    hits.map(({ hit }) => hitLabel(hit)),
    ['20', 'T20'],
  );
  assert.equal(hits[0].point, single);
});
