import { DARTS_PER_VISIT } from '../match.js';
import { toCsv, toJson } from '../stats/export.js';
import { playerNames, playerStats, targetRate } from '../stats/player-stats.js';
import { percent, practiceTips } from '../stats/tips.js';
import { h, setChildren } from './dom.js';
import { createHeader } from './header.js';
import { createTrendChart, formatDate } from './trend-chart.js';

/** The average of each game in words. */
const UNITS = {
  x01: 'Points per turn',
  cricket: 'Marks per turn',
  clock: 'Numbers per turn',
  practice: 'Hits per turn',
};
const TARGET_TITLES = { x01: 'Doubles', clock: 'Numbers' };
const MAX_LISTED_MATCHES = 50;

export function createStatsView({ history, onBack }) {
  const names = playerNames(history);
  const content = h('div', { class: 'stats-content' });

  function showPlayer(name) {
    const stats = playerStats(history, name);
    setChildren(content, [renderTips(practiceTips(stats)), stats.map(renderGame)]);
  }

  const view = h(
    'main',
    { class: 'stats' },
    createHeader(h('button', { type: 'button', onclick: onBack }, 'Back')),
    h('h2', {}, 'Statistics'),
    names.length === 0
      ? h('p', { class: 'note' }, 'Play a game, and your statistics appear here.')
      : [playerChoice(names, showPlayer), content, renderExport(history)],
  );
  if (names.length > 0) {
    showPlayer(names[0]);
  }
  return view;
}

function playerChoice(names, onSelect) {
  return h(
    'fieldset',
    {},
    h('legend', {}, 'Player'),
    h(
      'div',
      { class: 'choices' },
      names.map((name, index) =>
        h(
          'label',
          {},
          h('input', {
            type: 'radio',
            name: 'player',
            checked: index === 0,
            onchange: () => onSelect(name),
          }),
          h('span', {}, name),
        ),
      ),
    ),
  );
}

function renderTips(tips) {
  return h(
    'section',
    { class: 'panel tips' },
    h('h3', {}, 'What to practise'),
    tips.length === 0
      ? h(
          'p',
          { class: 'note' },
          'Nothing stands out yet. Tips appear when there are enough darts to tell skill from luck.',
        )
      : h(
          'ul',
          {},
          tips.map(({ title, text }) =>
            h('li', {}, h('strong', {}, title), h('p', {}, text)),
          ),
        ),
  );
}

function renderGame(stats) {
  const { game, title, matches, targets } = stats;
  return h(
    'section',
    { class: 'panel' },
    h('h3', {}, title),
    h(
      'dl',
      { class: 'tiles' },
      figures(stats).map(([label, value]) =>
        h('div', {}, h('dt', {}, label), h('dd', {}, value)),
      ),
    ),
    matches.length > 1
      ? createTrendChart(matches, UNITS[game.id])
      : h('p', { class: 'note' }, 'The curve starts from the second match.'),
    targets.size > 0 && renderTargets(TARGET_TITLES[game.id], targets),
    renderMatches(matches),
  );
}

function figures(stats) {
  const { game, matches, played, won, average, targets, x01 } = stats;
  const rate = targetRate(targets);
  const common = [
    [UNITS[game.id], average.toFixed(1)],
    ['Matches', `${matches.length}`],
    ['Won', played === 0 ? '–' : `${won} of ${played}`],
  ];
  if (game.id === 'clock') {
    return [...common, ['Darts on target', rate === null ? '–' : percent(rate)]];
  }
  if (game.isPractice) {
    const darts = matches.reduce((sum, match) => sum + match.darts, 0);
    const hits = matches.reduce((sum, match) => sum + match.progress, 0);
    return [
      ...common,
      ['Hit rate', percent(hits / darts)],
      ['Hits', `${hits} of ${darts}`],
    ];
  }
  if (game.id !== 'x01') {
    return common;
  }
  const firstNine = (x01.firstNine.points / x01.firstNine.darts) * DARTS_PER_VISIT;
  return [
    ...common,
    ['First 9 darts', firstNine.toFixed(1)],
    ['Finishing', rate === null ? '–' : percent(rate)],
    ['Best checkout', x01.highestCheckout === 0 ? '–' : `${x01.highestCheckout}`],
    ['Best turn', `${x01.highestVisit}`],
    ['100+ / 140+ / 180', `${x01.tons} / ${x01.highTons} / ${x01.maximums}`],
    ...[...x01.bestLegs]
      .sort(([a], [b]) => b - a)
      .map(([startScore, darts]) => [`Best leg of ${startScore}`, `${darts} darts`]),
  ];
}

function renderTargets(title, targets) {
  const rows = [...targets]
    .sort(([, a], [, b]) => b.tries - a.tries)
    .map(([name, { tries, hits }]) => [name, tries, hits, percent(hits / tries)]);
  return h(
    'details',
    {},
    h('summary', {}, title),
    renderTable(['Target', 'Darts', 'Hits', 'Share'], rows),
  );
}

function renderMatches(matches) {
  const latestFirst = [...matches].reverse().slice(0, MAX_LISTED_MATCHES);
  const rows = latestFirst.map((match) => [
    formatDate(match),
    match.darts,
    match.average.toFixed(1),
    match.trend.toFixed(1),
  ]);
  return h(
    'details',
    {},
    h('summary', {}, 'Matches'),
    renderTable(['Date', 'Darts', 'Average', 'Latest 5'], rows),
  );
}

function renderTable(columns, rows) {
  return h(
    'table',
    {},
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        columns.map((column) => h('th', { scope: 'col' }, column)),
      ),
    ),
    h(
      'tbody',
      {},
      rows.map((row) =>
        h(
          'tr',
          {},
          row.map((cell) => h('td', {}, `${cell}`)),
        ),
      ),
    ),
  );
}

function renderExport(history) {
  const exportButton = (label, type, extension, convert) =>
    h(
      'button',
      {
        type: 'button',
        onclick: () => download(`dartdog.${extension}`, type, convert(history)),
      },
      label,
    );
  return h(
    'section',
    { class: 'panel' },
    h('h3', {}, 'Export'),
    h('p', { class: 'note' }, 'The statistics of all players are only in this browser.'),
    h(
      'div',
      { class: 'button-row' },
      exportButton('Spreadsheet (CSV)', 'text/csv', 'csv', toCsv),
      exportButton('All darts (JSON)', 'application/json', 'json', toJson),
    ),
  );
}

function download(fileName, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: fileName }).click();
  // Safari reads the file only after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
