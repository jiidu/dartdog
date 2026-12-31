import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url);

test('the service worker lists exactly the files that exist', () => {
  const source = readFileSync(new URL('service-worker.js', root), 'utf8');
  const [, list] = source.match(/const FILES = \[([^\]]*)\]/);
  const listed = [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  const scripts = readdirSync(new URL('js/', root), { recursive: true })
    .filter((name) => name.endsWith('.js'))
    .map((name) => `js/${name.replaceAll('\\', '/')}`);

  assert.deepEqual(
    listed.filter((name) => name.startsWith('js/')).sort(),
    scripts.sort(),
  );
  assert.deepEqual(
    listed.filter((name) => !existsSync(new URL(name, root))),
    [],
  );
});
