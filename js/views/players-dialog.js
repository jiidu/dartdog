import { createDialog } from './dialog.js';
import { h, setChildren } from './dom.js';
import { createPager } from './pager.js';

const MAX_PLAYERS = 8;
const MAX_NAME_LENGTH = 20;

/** Changes the `players` array in place, and calls `onChange` after that. */
export function createPlayersDialog({ players, knownNames, onChange }) {
  const input = h('input', {
    'aria-label': 'Player name',
    maxlength: MAX_NAME_LENGTH,
    autocomplete: 'off',
  });
  const addButton = h('button', { type: 'submit' }, 'Add');
  const form = h('form', { class: 'add-player', onsubmit: submit }, input, addButton);
  const shuffleButton = h('button', { type: 'button', onclick: shuffle }, 'Shuffle');
  const list = h('ol', { class: 'player-list' });
  const order = h(
    'section',
    { class: 'player-order' },
    h('div', { class: 'section-header' }, h('h3', {}, 'Throwing order'), shuffleButton),
    list,
  );
  const earlierPlayers = createPager((names) =>
    h('div', { class: 'name-grid' }, names.map(earlierPlayerButton)),
  );
  const earlier = h(
    'section',
    { class: 'earlier-players' },
    h('h3', {}, 'Earlier players'),
    earlierPlayers.element,
  );

  function submit(event) {
    event.preventDefault();
    addPlayer(input.value.trim());
    input.value = '';
    input.focus();
  }

  function addPlayer(name) {
    if (name && players.length < MAX_PLAYERS && !players.includes(name)) {
      players.push(name);
    }
    update();
  }

  function removePlayer(index) {
    players.splice(index, 1);
    update();
  }

  function shuffle() {
    for (let i = players.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [players[i], players[j]] = [players[j], players[i]];
    }
    update();
  }

  function update() {
    render();
    onChange();
  }

  function render() {
    const isFull = players.length >= MAX_PLAYERS;
    input.disabled = isFull;
    input.placeholder = isFull ? 'No more players fit' : 'Player name';
    addButton.disabled = isFull;
    shuffleButton.disabled = players.length < 2;
    order.hidden = players.length === 0;
    setChildren(list, players.map(playerItem));
    const unusedNames = knownNames.filter((name) => !players.includes(name));
    earlier.hidden = unusedNames.length === 0 || isFull;
    earlierPlayers.setItems(unusedNames);
  }

  function playerItem(name, index) {
    return h(
      'li',
      {},
      h('span', { class: 'name' }, `${index + 1}. ${name}`),
      h(
        'button',
        {
          type: 'button',
          'aria-label': `Remove ${name}`,
          onclick: () => removePlayer(index),
        },
        '✕',
      ),
    );
  }

  function earlierPlayerButton(name) {
    return h('button', { type: 'button', onclick: () => addPlayer(name) }, `+ ${name}`);
  }

  render();
  return createDialog(
    'Players',
    { className: 'players-dialog' },
    h('div', { class: 'chosen-players' }, form, order),
    earlier,
  );
}
