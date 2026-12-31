import { createMatch, isValidConfig, isValidMatch, replay } from './match.js';
import { loadHistory, recordMatch } from './stats/history.js';
import { createRecordKeeper } from './stats/records.js';
import { load, save } from './storage.js';
import { createPlayView } from './views/play.js';
import { createSetupView, defaultConfig } from './views/setup.js';
import { createStatsView } from './views/stats.js';

const MAX_KNOWN_NAMES = 20;
const root = document.getElementById('app');

function showView(element) {
  root.replaceChildren(element);
  // The start button is far down on a phone; without this the match would open scrolled down.
  window.scrollTo(0, 0);
}

function showSetup() {
  save('match', null);
  const savedConfig = load('config');
  const view = createSetupView({
    initialConfig: isValidConfig(savedConfig) ? savedConfig : defaultConfig(),
    knownNames: loadKnownNames(),
    onStart: startMatch,
    onShowStats: (config) => {
      save('config', config);
      showView(createStatsView({ history: loadHistory(), onBack: showSetup }));
    },
  });
  showView(view);
}

function startMatch(config) {
  save('config', config);
  const names = new Set([...config.players, ...loadKnownNames()]);
  save('names', [...names].slice(0, MAX_KNOWN_NAMES));
  const match = { ...createMatch(config), startedAt: new Date().toISOString() };
  save('match', match);
  showMatch(match);
}

function showMatch(initialMatch) {
  let match = initialMatch;
  const view = createPlayView({
    initialMatch,
    records: createRecordKeeper(
      loadHistory().filter(({ startedAt }) => startedAt !== initialMatch.startedAt),
    ),
    onChange: (changedMatch) => {
      match = changedMatch;
      save('match', match);
      if (replay(match).winner !== null) {
        recordMatch(match);
      }
    },
    onRematch: () => {
      view.destroy();
      startMatch(initialMatch.config);
    },
    onExit: () => {
      recordMatch(match);
      view.destroy();
      showSetup();
    },
  });
  showView(view.element);
}

function loadKnownNames() {
  const names = load('names');
  return Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [];
}

const savedMatch = load('match');
if (isValidMatch(savedMatch)) {
  // Matches saved by an older version have no starting time.
  showMatch({ startedAt: new Date().toISOString(), ...savedMatch });
} else {
  showSetup();
}

// Makes the app work offline. Missing on pages that are not served over HTTPS or from localhost.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js').catch((error) => {
    console.warn('The app will not work offline', error);
  });
}
