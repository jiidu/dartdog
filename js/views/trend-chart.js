import { TREND_MATCHES } from '../stats/player-stats.js';
import { h } from './dom.js';
import { svg } from './svg.js';

const SIZE = { width: 360, height: 190 };
/** On a phone on its side there is width but hardly any height. */
const LOW_SIZE = { width: 680, height: 150 };
const LOW_SCREEN = '(orientation: landscape) and (max-height: 34rem)';
const MARGIN = { top: 12, right: 12, bottom: 24, left: 34 };
const TICK_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];
const MAX_TICKS = 5;

/**
 * Development curve: a grey point for each match and a line for the average of the latest ones.
 * Touching or pointing at the chart shows the figures of one match.
 */
export function createTrendChart(matches, unit) {
  const { width, height } = window.matchMedia(LOW_SCREEN).matches ? LOW_SIZE : SIZE;
  const ticks = createTicks(matches.flatMap(({ average, trend }) => [average, trend]));
  const lowest = ticks[0];
  const highest = ticks[ticks.length - 1];
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  const toX = (index) => MARGIN.left + (index / (matches.length - 1)) * plotWidth;
  const toY = (value) =>
    MARGIN.top + ((highest - value) / (highest - lowest)) * plotHeight;

  const chart = svg('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'trend',
    role: 'img',
    'aria-label': `${unit} in ${matches.length} matches. The figures are under Matches.`,
  });
  for (const tick of ticks) {
    const y = toY(tick);
    chart.append(
      svg('line', {
        x1: MARGIN.left,
        x2: width - MARGIN.right,
        y1: y,
        y2: y,
        class: 'grid',
      }),
      svg('text', { x: MARGIN.left - 6, y, class: 'tick value' }, formatTick(tick)),
    );
  }
  const dateY = height - 6;
  const latest = matches[matches.length - 1];
  chart.append(
    svg('text', { x: MARGIN.left, y: dateY, class: 'tick' }, formatDate(matches[0])),
    svg(
      'text',
      { x: width - MARGIN.right, y: dateY, class: 'tick last' },
      formatDate(latest),
    ),
  );
  const cursor = svg('line', {
    y1: MARGIN.top,
    y2: height - MARGIN.bottom,
    class: 'cursor',
    visibility: 'hidden',
  });
  const line = matches.map(({ trend }, index) => `${toX(index)},${toY(trend)}`).join(' ');
  chart.append(
    cursor,
    ...matches.map(({ average }, index) =>
      svg('circle', { cx: toX(index), cy: toY(average), r: 2.5, class: 'match' }),
    ),
    svg('polyline', { points: line, class: 'line' }),
  );
  const marker = svg('circle', { r: 4.5, class: 'marker' });
  chart.append(marker);

  const readout = h('p', { class: 'readout' });
  const show = (index, isPointed) => {
    const match = matches[index];
    marker.setAttribute('cx', toX(index));
    marker.setAttribute('cy', toY(match.trend));
    cursor.setAttribute('x1', toX(index));
    cursor.setAttribute('x2', toX(index));
    cursor.setAttribute('visibility', isPointed ? 'visible' : 'hidden');
    readout.textContent = `${formatDate(match)}: match ${match.average.toFixed(1)}, latest ${TREND_MATCHES} ${match.trend.toFixed(1)}`;
  };
  const showNearest = (event) => {
    const toChart = chart.getScreenCTM().inverse();
    const { x } = new DOMPoint(event.clientX, event.clientY).matrixTransform(toChart);
    const index = Math.round(((x - MARGIN.left) / plotWidth) * (matches.length - 1));
    show(Math.min(matches.length - 1, Math.max(0, index)), true);
  };
  chart.addEventListener('pointerdown', showNearest);
  chart.addEventListener('pointermove', showNearest);
  chart.addEventListener('pointerleave', () => show(matches.length - 1, false));
  show(matches.length - 1, false);

  return h(
    'figure',
    {},
    h(
      'figcaption',
      {},
      h('span', { class: 'key-line' }, `Average of the latest ${TREND_MATCHES} matches`),
      h('span', { class: 'key-match' }, 'One match'),
    ),
    chart,
    readout,
  );
}

export function formatDate({ startedAt }) {
  return new Date(startedAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Round values that cover all the figures. */
function createTicks(values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step =
    TICK_STEPS.find((size) => (max - min) / size <= MAX_TICKS - 2) ??
    TICK_STEPS[TICK_STEPS.length - 1];
  const first = Math.floor(min / step);
  const last = Math.max(first + 1, Math.ceil(max / step));
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
}

function formatTick(value) {
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
}
