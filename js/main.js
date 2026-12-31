import { createMatch, isValidConfig, isValidMatch } from './match.js';
import { load, save } from './storage.js';
import { createPlayView } from './views/play.js';
import { createSetupView, defaultConfig } from './views/setup.js';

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
  });
  showView(view);
}

function startMatch(config) {
  save('config', config);
  const names = new Set([...config.players, ...loadKnownNames()]);
  save('names', [...names].slice(0, MAX_KNOWN_NAMES));
  const match = createMatch(config);
  save('match', match);
  showMatch(match);
}

function showMatch(initialMatch) {
  const view = createPlayView({
    initialMatch,
    onChange: (match) => save('match', match),
    onRematch: () => {
      view.destroy();
      startMatch(initialMatch.config);
    },
    onExit: () => {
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
  showMatch(savedMatch);
} else {
  showSetup();
}

// Makes the app work offline. Missing on pages that are not served over HTTPS or from localhost.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js').catch((error) => {
    console.warn('The app will not work offline', error);
  });
}
