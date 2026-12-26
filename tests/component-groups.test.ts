import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import groups from '../landing/src/component-groups.json';

const DOCS = join(__dirname, '../docs-site/src/content/docs');

it('every component the homepage lists has a docs page', () => {
  const paths = groups.flatMap((g) => g.links.map((l) => l.path));
  expect(paths.length).toBeGreaterThan(0);
  expect(paths.filter((p) => !existsSync(join(DOCS, `${p.replace(/\/$/, '')}.mdx`)))).toEqual([]);
});
