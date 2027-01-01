import { DARTS_PER_VISIT } from '../match.js';
import { toCsv, toJson } from '../stats/export.js';
import { playerNames, playerStats, targetRate } from '../stats/player-stats.js';
import { percent, practiceTips } from '../stats/tips.js';
import { download } from './download.js';
import { createDialog } from './dialog.js';
import { h, setChildren } from './dom.js';
import { createHeader } from './header.js';
import { createPager } from './pager.js';
import { createTabs } from './tabs.js';
import { createTrendChart, formatDate } from './trend-chart.js';

/** The average of each game in words. */
const UNITS = {
  x01: 'Points per turn',
  cricket: 'Marks per turn',
  clock: 'Numbers per turn',
  practice: 'Hits per turn',
};
const TARGET_TITLES = { x01: 'Doubles', clock: 'Numbers' };

export function createStatsView({ history, onBack }) {
  const names = playerNames(history);
  const exportDialog = createExportDialog(history);
  return h(
    'main',
    { class: 'view stats' },
    createHeader(
      names.length > 0 &&
        h('button', { type: 'button', onclick: exportDialog.open }, 'Export'),
      h('button', { type: 'button', onclick: onBack }, 'Back'),
    ),
    names.length === 0
      ? h('p', { class: 'note' }, 'Play a game, and your statistics appear here.')
      : createPlayerStats(history, names),
    exportDialog.element,
  );
}

/** One player, one game and one subject at a time, so that it all fits the screen. */
function createPlayerStats(history, names) {
  let games = [];
  let game = null;
  let subjectKey = 'figures';

  const playerSelect = createSelect('Player', names, showPlayer);
  const gameSelect = createSelect('Game', [], showGame);
  const subjects = h('div', { class: 'subjects' });
  const content = h('div', { class: 'stats-content' });

  function showPlayer() {
    games = playerStats(history, playerSelect.value);
    const titles = games.map(({ title }) => title);
    const previous = gameSelect.value;
    setOptions(gameSelect, titles);
    gameSelect.value = titles.includes(previous) ? previous : titles[0];
    showGame();
  }

  function showGame() {
    game = games.find(({ title }) => title === gameSelect.value);
    const available = SUBJECTS.filter(({ isAvailable }) => isAvailable?.(game) ?? true);
    if (!available.some(({ key }) => key === subjectKey)) {
      subjectKey = available[0].key;
    }
    const tabs = createTabs(
      available.map(({ key, label }) => ({ key, label: label(game) })),
      subjectKey,
      (key) => {
        subjectKey = key;
        tabs.select(key);
        showSubject();
      },
    );
    setChildren(subjects, [tabs.element]);
    showSubject();
  }

  function showSubject() {
    const { render } = SUBJECTS.find(({ key }) => key === subjectKey);
    setChildren(content, [render(game, games)]);
  }

  showPlayer();
  return [
    h('div', { class: 'stats-choice' }, playerSelect, gameSelect),
    subjects,
    content,
  ];
}

const SUBJECTS = [
  { key: 'figures', label: () => 'Figures', render: renderFigures },
  { key: 'curve', label: () => 'Curve', render: renderCurve },
  {
    key: 'targets',
    label: ({ game }) => TARGET_TITLES[game.id],
    render: ({ targets }) => renderTargets(targets),
    isAvailable: ({ targets }) => targets.size > 0,
  },
  {
    key: 'matches',
    label: () => 'Matches',
    render: ({ matches }) => renderMatches(matches),
  },
  {
    key: 'tips',
    label: () => 'Tips',
    render: (_, games) => renderTips(practiceTips(games)),
  },
];

function createSelect(label, values, onchange) {
  const select = h('select', { 'aria-label': label, onchange });
  setOptions(select, values);
  return select;
}

function setOptions(select, values) {
  setChildren(
    select,
    values.map((value) => h('option', { value }, value)),
  );
}

function renderTips(tips) {
  if (tips.length === 0) {
    return h(
      'p',
      { class: 'note' },
      'Nothing stands out yet. Tips appear when there are enough darts to tell skill from luck.',
    );
  }
  return createFilledPager(
    tips.map(({ title, text }) => h('li', {}, h('strong', {}, title), h('p', {}, text))),
    (items) => h('ul', { class: 'tips' }, items),
  );
}

function renderFigures(stats) {
  return createFilledPager(
    figures(stats).map(([label, value]) =>
      h('div', {}, h('dt', {}, label), h('dd', {}, value)),
    ),
    (tiles) => h('dl', { class: 'tiles' }, tiles),
  );
}

function renderCurve({ game, matches }) {
  return matches.length > 1
    ? createTrendChart(matches, UNITS[game.id])
    : h('p', { class: 'note' }, 'The curve starts from the second match.');
}

function createFilledPager(items, render) {
  const pager = createPager(render);
  pager.setItems(items);
  return pager.element;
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
    ['100+/140+/180', `${x01.tons} / ${x01.highTons} / ${x01.maximums}`],
    ...[...x01.bestLegs]
      .sort(([a], [b]) => b - a)
      .map(([startScore, darts]) => [`Best leg of ${startScore}`, `${darts} darts`]),
  ];
}

function renderTargets(targets) {
  const rows = [...targets]
    .sort(([, a], [, b]) => b.tries - a.tries)
    .map(([name, { tries, hits }]) => [name, tries, hits, percent(hits / tries)]);
  return renderTable(['Target', 'Darts', 'Hits', 'Share'], rows);
}

function renderMatches(matches) {
  const rows = [...matches]
    .reverse()
    .map((match) => [
      formatDate(match),
      match.darts,
      match.average.toFixed(1),
      match.trend.toFixed(1),
    ]);
  return renderTable(['Date', 'Darts', 'Average', 'Latest 5'], rows);
}

function renderTable(columns, rows) {
  const rowElements = rows.map((row) =>
    h(
      'tr',
      {},
      row.map((cell) => h('td', {}, `${cell}`)),
    ),
  );
  return createFilledPager(rowElements, (shownRows) =>
    h(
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
      h('tbody', {}, shownRows),
    ),
  );
}

function createExportDialog(history) {
  const exportButton = (label, type, extension, convert) =>
    h(
      'button',
      {
        type: 'button',
        onclick: () => download(`dartdog.${extension}`, type, [convert(history)]),
      },
      label,
    );
  return createDialog(
    'Export',
    {},
    h('p', { class: 'note' }, 'The statistics of all players are only in this browser.'),
    h(
      'div',
      { class: 'button-row' },
      exportButton('Spreadsheet (CSV)', 'text/csv', 'csv', toCsv),
      exportButton('All darts (JSON)', 'application/json', 'json', toJson),
    ),
  );
}
