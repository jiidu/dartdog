import { getGame } from '../games/index.js';
import { choiceField } from './choice-field.js';
import { createDialog } from './dialog.js';
import { h, setChildren } from './dom.js';

const ROUND_CHOICES = [1, 2, 3, 4, 5].map((count) => ({
  value: count,
  label: `${count}`,
}));

/** Settings that apply to every game but practice. */
const MATCH_FIELDS = [
  {
    key: 'legsToWin',
    label: 'Legs to win',
    choices: ROUND_CHOICES,
    summary: (label) => (label === '1' ? '1 leg' : `First to ${label} legs`),
  },
  {
    key: 'setsToWin',
    label: 'Sets to win',
    choices: ROUND_CHOICES,
    summary: (label) => (label === '1' ? '' : `First to ${label} sets`),
  },
];

/** Changes the rules in `config` in place. `refresh` is needed after the game has changed. */
export function createRulesDialog({ config, onChange }) {
  const description = h('p', { class: 'note' });
  const fields = h('div', { class: 'rule-fields' });
  const dialog = createDialog('Rules', {}, description, fields);

  const fieldOf = (target) => (field) =>
    choiceField(
      field,
      target[field.key],
      (value) => {
        target[field.key] = value;
        onChange();
      },
      `field-${field.key}`,
    );

  function refresh() {
    const game = getGame(config.gameId);
    description.textContent = game.description;
    setChildren(fields, [
      game.fields.map(fieldOf(config.options)),
      !game.isPractice && MATCH_FIELDS.map(fieldOf(config)),
    ]);
  }

  refresh();
  return { ...dialog, refresh };
}

/** The chosen rules in one line, such as "501 · Straight in · Double out · 1 leg". */
export function rulesSummary(config) {
  const game = getGame(config.gameId);
  const describe = (target) => (field) => {
    const { label } = field.choices.find(({ value }) => value === target[field.key]);
    return field.summary ? field.summary(label) : label;
  };
  return (
    [
      ...game.fields.map(describe(config.options)),
      ...(game.isPractice ? [] : MATCH_FIELDS.map(describe(config))),
    ]
      .filter(Boolean)
      // A line may end only between two rules.
      .map((rule) => rule.replaceAll(' ', '\u00a0'))
      .join(' · ')
  );
}
