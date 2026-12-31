import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { VERSION } from '../../js/version.js';

test('the header shows the version of the package', () => {
  const packageFile = new URL('../../package.json', import.meta.url);
  assert.equal(VERSION, JSON.parse(readFileSync(packageFile, 'utf8')).version);
});
