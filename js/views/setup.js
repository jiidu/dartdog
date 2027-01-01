import { GAMES, defaultOptions, getGame } from '../games/index.js';
import { choiceField } from './choice-field.js';
import { h } from './dom.js';
import { createFooter } from './footer.js';
import { createHeader } from './header.js';
import { createPlayersDialog } from './players-dialog.js';
import { createRulesDialog, rulesSummary } from './rules-dialog.js';

const GAME_FIELD = {
  key: 'gameId',
  label: 'Game',
  choices: GAMES.map(({ id, name }) => ({ value: id, label: name })),
};

export function defaultConfig() {
  const game = GAMES[0];
  return {
    players: [],
    gameId: game.id,
    options: defaultOptions(game),
    legsToWin: 1,
    setsToWin: 1,
  };
}

/** Only the main choices; the players and the rules are changed in their own windows. */
export function createSetupView({ initialConfig, knownNames, onStart, onShowStats }) {
  const config = structuredClone(initialConfig);
  const playersDialog = createPlayersDialog({
    players: config.players,
    knownNames,
    onChange: render,
  });
  const rulesDialog = createRulesDialog({ config, onChange: render });
  const playersCard = createCard('Players', playersDialog.open);
  const rulesCard = createCard('Rules', rulesDialog.open);
  const startButton = h('button', {
    type: 'button',
    class: 'primary start',
    onclick: () => (config.players.length > 0 ? onStart(config) : playersDialog.open()),
  });

  function selectGame(gameId) {
    config.gameId = gameId;
    const game = getGame(gameId);
    config.options = defaultOptions(game);
    if (game.isPractice) {
      config.legsToWin = 1;
      config.setsToWin = 1;
    }
    rulesDialog.refresh();
    render();
  }

  function render() {
    const hasPlayers = config.players.length > 0;
    playersCard.setValue(hasPlayers ? config.players.join(', ') : 'Nobody yet');
    rulesCard.setValue(rulesSummary(config));
    startButton.textContent = hasPlayers ? 'Start game' : 'Add players';
  }

  render();
  return h(
    'main',
    { class: 'view setup' },
    createHeader(
      h('button', { type: 'button', onclick: () => onShowStats(config) }, 'Statistics'),
    ),
    playersCard.element,
    choiceField(GAME_FIELD, config.gameId, selectGame, 'games'),
    rulesCard.element,
    startButton,
    createFooter(),
    playersDialog.element,
    rulesDialog.element,
  );
}

/** A button that shows the present choice and opens the window where it is changed. */
function createCard(label, onclick) {
  const value = h('span', { class: 'card-value' });
  return {
    element: h(
      'button',
      { type: 'button', class: `card ${label.toLowerCase()}-card`, onclick },
      h('span', { class: 'card-label' }, label),
      value,
      h('span', { class: 'card-action' }, 'Change'),
    ),
    setValue(text) {
      value.textContent = text;
    },
  };
}
