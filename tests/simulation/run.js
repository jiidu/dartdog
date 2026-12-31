/**
 * Measures the recognition with simulated darts:
 *
 *   npm run simulate -- [--scene text] [--visits 10] [--seeds 1,2] [--js folder,folder] [--details]
 *
 * With --js other versions of the js folder are compared, with exactly the same pictures.
 */
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Worker } from 'node:worker_threads';
import { SCENES } from './scenes.js';

/** Leaves some of the computer for other use. */
const WORKERS = Math.max(1, availableParallelism() - 2);

const { values: options } = parseArgs({
  options: {
    scene: { type: 'string', default: '' },
    visits: { type: 'string', default: '10' },
    seeds: { type: 'string', default: '1,2' },
    js: { type: 'string', default: fileURLToPath(new URL('../../js', import.meta.url)) },
    details: { type: 'boolean', default: false },
  },
});

function run(job) {
  return new Promise((onResult, onError) => {
    const worker = new Worker(new URL('simulate.js', import.meta.url), {
      workerData: job,
    });
    worker.once('message', onResult);
    worker.once('error', onError);
  });
}

async function runAll(jobs) {
  const results = [];
  const queue = [...jobs];
  const work = async () => {
    while (queue.length > 0) {
      results.push(await run(queue.shift()));
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, work));
  return results;
}

function quantile(values, share) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? NaN;
}

function summarise(name, results) {
  const darts = results.flatMap((result) => result.darts);
  const seen = darts.filter((dart) => dart.isSeen);
  const isRight = ({ right, options: [best] }) => right === best;
  const percent = (count) => `${((100 * count) / darts.length).toFixed(1)}`;
  const isAsked = (dart) => dart.options.length > 1;
  const median = (key) =>
    quantile(
      seen.map((dart) => dart[key]),
      0.5,
    ).toFixed(1);
  return {
    scene: name,
    darts: darts.length,
    'right %': percent(seen.filter(isRight).length),
    'asked %': percent(seen.filter(isAsked).length),
    'wrong, not asked': seen.filter((dart) => !isRight(dart) && !isAsked(dart)).length,
    unseen: darts.length - seen.length,
    'mm 50%': median('errorMm'),
    'mm 90%': quantile(
      seen.map(({ errorMm }) => errorMm),
      0.9,
    ).toFixed(1),
    'px along': median('along'),
    'px across': median('across'),
    'align mm': quantile(
      results.flatMap(({ alignmentErrors = [] }) => alignmentErrors),
      0.9,
    ).toFixed(1),
    'not found': results.filter(({ isFound }) => !isFound).length,
    'extra/takeout': `${sum(results, 'extra')}/${sum(results, 'failedTakeouts')}`,
  };
}

function sum(results, key) {
  return results.reduce((total, result) => total + result[key], 0);
}

function printDetails(results) {
  for (const { sceneName, seed, darts } of results) {
    darts
      .filter(({ isSeen, right, options: found }) => !isSeen || found[0] !== right)
      .forEach((dart) => console.log(sceneName, seed, JSON.stringify(dart)));
  }
}

const jsFolders = options.js.split(',').map((folder) => resolve(folder));
const sceneNames = Object.keys(SCENES).filter((name) => name.includes(options.scene));
const jobs = options.seeds.split(',').flatMap((seed) =>
  sceneNames.map((sceneName) => ({
    sceneName,
    seed: Number(seed),
    visits: Number(options.visits),
    jsFolders,
  })),
);
const resultsOfJobs = await runAll(jobs);
jsFolders.forEach((folder, index) => {
  const results = resultsOfJobs.map((versions) => versions[index]);
  console.log(folder);
  if (options.details) {
    printDetails(results);
  }
  console.table([
    ...sceneNames.map((name) =>
      summarise(
        name,
        results.filter(({ sceneName }) => sceneName === name),
      ),
    ),
    summarise('all', results),
  ]);
});
