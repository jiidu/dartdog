const CACHE = 'dartdog';

/** Everything the app needs offline. A unit test checks that no file is missing. */
const FILES = [
  './',
  'manifest.webmanifest',
  'css/style.css',
  'fonts/barlow-condensed-latin-500-normal.woff2',
  'fonts/barlow-condensed-latin-700-normal.woff2',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/logo.svg',
  'js/announcer.js',
  'js/applause.js',
  'js/camera-questions.js',
  'js/board.js',
  'js/entry-feedback.js',
  'js/games/checkout.js',
  'js/games/clock.js',
  'js/games/cricket.js',
  'js/games/index.js',
  'js/games/practice.js',
  'js/games/x01.js',
  'js/main.js',
  'js/match.js',
  'js/nicknames.js',
  'js/samples/collector.js',
  'js/samples/export.js',
  'js/samples/labels.js',
  'js/samples/pictures.js',
  'js/samples/store.js',
  'js/sound.js',
  'js/stats/export.js',
  'js/stats/history.js',
  'js/stats/player-stats.js',
  'js/stats/records.js',
  'js/stats/tips.js',
  'js/storage.js',
  'js/views/board-picture.js',
  'js/views/camera-overlay.js',
  'js/views/camera-panel.js',
  'js/views/celebration.js',
  'js/views/dom.js',
  'js/views/download.js',
  'js/views/choice-field.js',
  'js/views/dialog.js',
  'js/views/footer.js',
  'js/views/input-area.js',
  'js/views/pager.js',
  'js/views/picture-settings.js',
  'js/views/play.js',
  'js/views/players-dialog.js',
  'js/views/rules-dialog.js',
  'js/views/score-input.js',
  'js/views/scoreboard.js',
  'js/views/settings-dialog.js',
  'js/views/settings-icon.js',
  'js/views/setup.js',
  'js/views/stats.js',
  'js/views/svg.js',
  'js/views/tabs.js',
  'js/views/trend-chart.js',
  'js/vision/board-finder.js',
  'js/vision/calibration.js',
  'js/vision/camera-move.js',
  'js/vision/camera-pose.js',
  'js/vision/camera.js',
  'js/vision/dart-model.js',
  'js/vision/dart-line.js',
  'js/vision/dart-shape.js',
  'js/vision/dart-size.js',
  'js/vision/dart-tip.js',
  'js/vision/ellipse.js',
  'js/vision/homography.js',
  'js/vision/image.js',
  'js/vision/line-geometry.js',
  'js/vision/steady.js',
  'js/vision/tracker.js',
  'js/vision/zoom.js',
  'js/version.js',
  'js/views/header.js',
  'js/wake-lock.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

/** The network comes first so that updates arrive at once; the copy is for being offline. */
self.addEventListener('fetch', (event) => {
  const isOwnFile = new URL(event.request.url).origin === self.location.origin;
  if (event.request.method === 'GET' && isOwnFile) {
    event.respondWith(fetchOrCached(event.request));
  }
});

async function fetchOrCached(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    throw error;
  }
}
