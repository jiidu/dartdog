import assert from 'node:assert/strict';
import test from 'node:test';
import { SECTORS, hitLabel, parseHitLabel } from '../../js/board.js';
import { defaultOptions, getGame } from '../../js/games/index.js';
import { replay } from '../../js/match.js';
import { toCsv, toJson } from '../../js/stats/export.js';
import { loadHistory, recordMatch } from '../../js/stats/history.js';
import { playerNames, playerStats, targetRate } from '../../js/stats/player-stats.js';
import { practiceTips } from '../../js/stats/tips.js';

function match(darts, { gameId = 'x01', players = ['A', 'B'], day = 1, options } = {}) {
  return {
    startedAt: `2027-01-${String(day).padStart(2, '0')}T12:00:00.000Z`,
    config: {
      players,
      gameId,
      options: { ...defaultOptions(getGame(gameId)), ...options },
      legsToWin: 1,
      setsToWin: 1,
    },
    darts: darts.split(' ').map(parseHitLabel),
  };
}

const repeat = (text, count) => Array(count).fill(text).join(' ');

/** Storage of the browser, for the tests of the history. */
function installStorage() {
  const items = new Map();
  globalThis.localStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
}

test('labels can be read back to hits', () => {
  const labels = [
    'Miss',
    '25',
    'Bull',
    ...SECTORS.flatMap((n) => [`${n}`, `D${n}`, `T${n}`]),
  ];
  labels.forEach((label) => assert.equal(hitLabel(parseHitLabel(label)), label));
  ['', '0', 'T25', '21', 'X5', '020', null].forEach((label) =>
    assert.equal(parseHitLabel(label), null),
  );
});

test('history keeps matches in order, replaces a corrected one and skips broken ones', () => {
  installStorage();
  recordMatch(match('20 20 20', { day: 2 }));
  recordMatch(match('5 5 5', { day: 1 }));
  recordMatch(match('20 20 1', { day: 2 }));
  recordMatch({ ...match('20'), darts: [] });
  const saved = JSON.parse(localStorage.getItem('dartdog:history'));
  localStorage.setItem(
    'dartdog:history',
    JSON.stringify([null, { darts: 'X' }, ...saved]),
  );
  assert.deepEqual(
    loadHistory().map(({ darts }) => darts.map(hitLabel).join(' ')),
    ['5 5 5', '20 20 1'],
  );
});

test('x01 figures', () => {
  // A: 180, 60, then finishes 61 with T15 D8. B: 60, bust-free 3.
  const game = match('T20 T20 T20 20 20 20 20 20 20 1 1 1 T15 D8', {
    options: { startScore: 301 },
  });
  const [stats] = playerStats([game], 'A');
  assert.equal(stats.won, 1);
  assert.equal(stats.x01.maximums, 1);
  assert.equal(stats.x01.highestCheckout, 61);
  assert.deepEqual([...stats.x01.bestLegs], [[301, 8]]);
  assert.deepEqual([...stats.targets], [['D8', { tries: 1, hits: 1 }]]);
  assert.equal(stats.average, (301 / 8) * 3);
  assert.equal(playerStats([game], 'B')[0].won, 0);
});

test('legs end for everyone, so the darts of a lost leg are not in the best leg', () => {
  const game = match('1 1 1 T20 1 D20 T20 1 D20', { options: { startScore: 101 } });
  game.config.legsToWin = 2;
  const [stats] = playerStats([game], 'B');
  assert.deepEqual([...stats.x01.bestLegs], [[101, 3]]);
  const [other] = playerStats([game], 'A');
  assert.deepEqual([...other.x01.bestLegs], []);
});

test('the trend is weighted by darts and follows the latest matches', () => {
  const history = [1, 2, 3, 4, 5, 6].map((day) =>
    match(day === 1 ? '1 1 1' : '20 20 20', { day, players: ['A'] }),
  );
  const [{ matches }] = playerStats(history, 'A');
  assert.equal(matches[0].trend, 3);
  assert.equal(matches[4].trend.toFixed(6), ((3 + 4 * 60) / 5).toFixed(6));
  assert.equal(matches[5].trend, 60);
});

test('around the clock counts darts at each number', () => {
  const [stats] = playerStats(
    [match('5 T1 Miss 2 3', { gameId: 'clock', players: ['A'] })],
    'A',
  );
  // The open turn is left out.
  assert.deepEqual(
    [...stats.targets],
    [
      ['1', { tries: 2, hits: 1 }],
      ['2', { tries: 1, hits: 0 }],
    ],
  );
  assert.equal(targetRate(stats.targets), 1 / 3);
});

test('players are listed latest first', () => {
  const history = [
    match('1 1 1', { players: ['A', 'B'] }),
    match('1 1 1', { players: ['C', 'A'], day: 2 }),
  ];
  assert.deepEqual(playerNames(history), ['C', 'A', 'B']);
});

test('tips need enough darts and name the weakness', () => {
  const titles = (history) =>
    practiceTips(playerStats(history, 'A')).map(({ title }) => title);
  const solo = (darts, day) => match(darts, { players: ['A'], day });
  assert.deepEqual(titles([solo('20 5 5', 1)]), []);
  const drifting = Array.from({ length: 10 }, (_, day) =>
    solo(repeat('20 5 5', 5), day + 1),
  );
  assert.deepEqual(titles(drifting), [
    'Your darts drift to the left',
    'Practise the treble 20',
  ]);
  const missing = match(`T20 1 ${repeat('Miss', 25)}`, {
    players: ['A'],
    options: { startScore: 101 },
  });
  assert.deepEqual(titles([missing]), ['Practise finishing']);
});

test('export has every dart, and names are safe in a spreadsheet', () => {
  const game = match('T20 5 Miss', { players: ['=1+1', 'B, "C"'] });
  assert.equal(JSON.parse(toJson([game])).matches[0].darts, 'T20 5 Miss');
  const [, first, second] = toCsv([game]).split('\r\n');
  assert.equal(first, "2027-01-01T12:00:00.000Z,X01,'=1+1,3,65.00,Unfinished");
  assert.equal(second, '2027-01-01T12:00:00.000Z,X01,"B, ""C""",0,0.00,Unfinished');
});

test('target practice has statistics of its own for each target', () => {
  const practise = (darts, options, day) =>
    match(darts, { gameId: 'practice', players: ['A'], options, day });
  const history = [
    practise('T20 20 T20', {}, 1),
    practise('T20 1 5 Miss D20 T20', {}, 2),
    practise('D16 16 T16', { area: 'any', number: 16 }, 3),
    practise('25 Bull 1', { area: 'treble', number: 25 }, 4),
  ];
  const [treble20, whole16, bull] = playerStats(history, 'A');
  assert.equal(treble20.title, 'Target practice: T20');
  assert.deepEqual(
    treble20.matches.map(({ darts, progress }) => [progress, darts]),
    [
      [2, 3],
      [2, 6],
    ],
  );
  assert.equal(whole16.title, 'Target practice: 16');
  assert.equal(whole16.average, 3);
  assert.equal(bull.title, 'Target practice: Bull');
  assert.equal(bull.average, 1);
  assert.match(toCsv(history), /Target practice: T20/);
});

test('target practice ends at its goal, or never', () => {
  const winnerAfter = (goal) =>
    replay(
      match(repeat('T20', 12), {
        gameId: 'practice',
        players: ['A'],
        options: { goal },
      }),
    ).winner;
  assert.equal(winnerAfter(10), 0);
  assert.equal(winnerAfter(0), null);
});
