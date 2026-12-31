import { GAMES, defaultOptions, getGame } from '../games/index.js';
import { h, setChildren } from './dom.js';

const MAX_PLAYERS = 8;
const MAX_NAME_LENGTH = 20;
const ROUND_CHOICES = [1, 2, 3, 4, 5, 6, 7].map((count) => ({
  value: count,
  label: `${count}`,
}));

/** Settings that apply to every game. */
const MATCH_FIELDS = [
  { key: 'legsToWin', label: 'Legejä voittoon', choices: ROUND_CHOICES },
  { key: 'setsToWin', label: 'Settejä voittoon', choices: ROUND_CHOICES },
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

export function createSetupView({ initialConfig, knownNames, onStart }) {
  const config = structuredClone(initialConfig);
  const playerSection = h('section', { class: 'panel' });
  const ruleSection = h('section', { class: 'panel' });
  const startButton = h(
    'button',
    { type: 'button', class: 'primary start', onclick: () => onStart(config) },
    'Aloita peli',
  );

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
      h('h2', {}, 'Pelaajat'),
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
                'aria-label': `Poista ${name}`,
                onclick: () => removePlayer(index),
              },
              'Poista',
            ),
          ),
        ),
      ),
      playerForm(addPlayer, config.players.length >= MAX_PLAYERS),
      unusedNames.length > 0 &&
        h(
          'div',
          { class: 'chips', 'aria-label': 'Aiemmat pelaajat' },
          unusedNames.map((name) =>
            h('button', { type: 'button', onclick: () => addPlayer(name) }, `+ ${name}`),
          ),
        ),
      config.players.length > 1 &&
        h('button', { type: 'button', onclick: shufflePlayers }, 'Arvo järjestys'),
    ]);
    startButton.disabled = config.players.length === 0;
  }

  function selectGame(gameId) {
    config.gameId = gameId;
    config.options = defaultOptions(getGame(gameId));
    renderRules();
  }

  function renderRules() {
    const game = getGame(config.gameId);
    const gameField = {
      key: 'gameId',
      label: 'Peli',
      choices: GAMES.map(({ id, name }) => ({ value: id, label: name })),
    };
    ruleSection.replaceChildren(
      h('h2', {}, 'Säännöt'),
      choiceField(gameField, config.gameId, selectGame),
      h('p', { class: 'note' }, game.description),
      ...game.fields.map((field) =>
        choiceField(field, config.options[field.key], (value) => {
          config.options[field.key] = value;
        }),
      ),
      ...MATCH_FIELDS.map((field) =>
        choiceField(field, config[field.key], (value) => {
          config[field.key] = value;
        }),
      ),
    );
  }

  renderPlayers();
  renderRules();
  return h(
    'main',
    { class: 'setup' },
    h(
      'header',
      { class: 'masthead' },
      h('img', { src: 'icons/logo.svg', alt: '' }),
      h('h1', {}, 'Dartdog'),
    ),
    h('div', { class: 'setup-columns' }, playerSection, ruleSection),
    startButton,
  );
}

function playerForm(addPlayer, isFull) {
  const input = h('input', {
    'aria-label': 'Pelaajan nimi',
    placeholder: isFull ? 'Pelaajia on enimmäismäärä' : 'Pelaajan nimi',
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
    h('button', { type: 'submit', disabled: isFull }, 'Lisää'),
  );
}

function choiceField({ key, label, choices }, selected, onSelect) {
  return h(
    'fieldset',
    {},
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
