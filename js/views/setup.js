import { GAMES, defaultOptions, getGame } from '../games/index.js';
import { h, setChildren } from './dom.js';
import { createFooter } from './footer.js';
import { createHeader } from './header.js';

const MAX_PLAYERS = 8;
const MAX_NAME_LENGTH = 20;
const ROUND_CHOICES = [1, 2, 3, 4, 5].map((count) => ({
  value: count,
  label: `${count}`,
}));

/** Settings that apply to every game. */
const MATCH_FIELDS = [
  { key: 'legsToWin', label: 'Legs to win', choices: ROUND_CHOICES },
  { key: 'setsToWin', label: 'Sets to win', choices: ROUND_CHOICES },
];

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

export function createSetupView({ initialConfig, knownNames, onStart, onShowStats }) {
  const config = structuredClone(initialConfig);
  const playerSection = h('section', { class: 'panel' });
  const ruleSection = h('section', { class: 'panel' });
  const startButton = h('button', {
    type: 'button',
    class: 'primary start',
    onclick: () => onStart(config),
  });

  function addPlayer(rawName) {
    const name = rawName.trim();
    const isFull = config.players.length >= MAX_PLAYERS;
    if (name && !isFull && !config.players.includes(name)) {
      config.players.push(name);
    }
    renderPlayers();
    playerSection.querySelector('input').focus();
  }

  function removePlayer(index) {
    config.players.splice(index, 1);
    renderPlayers();
  }

  function shufflePlayers() {
    for (let i = config.players.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [config.players[i], config.players[j]] = [config.players[j], config.players[i]];
    }
    renderPlayers();
  }

  function renderPlayers() {
    const unusedNames = knownNames.filter((name) => !config.players.includes(name));
    setChildren(playerSection, [
      h('h2', {}, 'Players'),
      h(
        'ol',
        { class: 'player-list' },
        config.players.map((name, index) =>
          h(
            'li',
            {},
            h('span', {}, name),
            h(
              'button',
              {
                type: 'button',
                'aria-label': `Remove ${name}`,
                onclick: () => removePlayer(index),
              },
              'Remove',
            ),
          ),
        ),
      ),
      playerForm(addPlayer, config.players.length >= MAX_PLAYERS),
      unusedNames.length > 0 &&
        h(
          'div',
          { class: 'chips', 'aria-label': 'Earlier players' },
          unusedNames.map((name) =>
            h('button', { type: 'button', onclick: () => addPlayer(name) }, `+ ${name}`),
          ),
        ),
      config.players.length > 1 &&
        h('button', { type: 'button', onclick: shufflePlayers }, 'Shuffle order'),
    ]);
    const hasPlayers = config.players.length > 0;
    startButton.disabled = !hasPlayers;
    startButton.textContent = hasPlayers ? 'Start game' : 'Add a player to start';
  }

  function selectGame(gameId) {
    config.gameId = gameId;
    const game = getGame(gameId);
    config.options = defaultOptions(game);
    if (game.isPractice) {
      config.legsToWin = 1;
      config.setsToWin = 1;
    }
    renderRules();
  }

  function renderRules() {
    const game = getGame(config.gameId);
    const gameField = {
      key: 'gameId',
      label: 'Game',
      choices: GAMES.map(({ id, name }) => ({
        value: id,
        label: name,
      })),
    };
    setChildren(ruleSection, [
      choiceField(gameField, config.gameId, selectGame, 'games'),
      h('p', { class: 'note' }, game.description),
      ...game.fields.map((field) =>
        choiceField(field, config.options[field.key], (value) => {
          config.options[field.key] = value;
        }),
      ),
      !game.isPractice &&
        h(
          'div',
          { class: 'match-fields' },
          MATCH_FIELDS.map((field) =>
            choiceField(field, config[field.key], (value) => {
              config[field.key] = value;
            }),
          ),
        ),
    ]);
  }

  renderPlayers();
  renderRules();
  return h(
    'main',
    { class: 'setup' },
    createHeader(
      h('button', { type: 'button', onclick: () => onShowStats(config) }, 'Statistics'),
    ),
    playerSection,
    ruleSection,
    startButton,
    createFooter(),
  );
}

function playerForm(addPlayer, isFull) {
  const input = h('input', {
    'aria-label': 'Player name',
    placeholder: isFull ? 'No more players fit' : 'Player name',
    maxlength: MAX_NAME_LENGTH,
    autocomplete: 'off',
    disabled: isFull,
  });
  const submit = (event) => {
    event.preventDefault();
    addPlayer(input.value);
  };
  return h(
    'form',
    { class: 'add-player', onsubmit: submit },
    input,
    h('button', { type: 'submit', disabled: isFull }, 'Add'),
  );
}

function choiceField({ key, label, choices }, selected, onSelect, className = '') {
  return h(
    'fieldset',
    { class: className },
    h('legend', {}, label),
    h(
      'div',
      { class: 'choices' },
      choices.map((choice) =>
        h(
          'label',
          {},
          h('input', {
            type: 'radio',
            name: key,
            checked: choice.value === selected,
            onchange: () => onSelect(choice.value),
          }),
          h('span', {}, choice.label),
        ),
      ),
    ),
  );
}
