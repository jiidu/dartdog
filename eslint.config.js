import js from '@eslint/js';
import globals from 'globals';

/* only rules that find mistakes: the layout is Prettier's */
export default [
  js.configs.recommended,
  { files: ['js/**'], languageOptions: { globals: globals.browser } },
  { files: ['service-worker.js'], languageOptions: { globals: globals.serviceworker } },
  /* the browser tests also have functions that run in the page */
  {
    files: ['tests/**', '*.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
