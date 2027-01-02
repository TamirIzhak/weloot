/// <reference types="node" />
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { parse } from '@babel/parser';
import { transformSync, traverse } from '@babel/core';

/**
 * What moves on screen runs on the phone's UI thread, in code that Babel cuts out of the app. A name it can't see there
 * stops the whole app, but not the web preview or the other tests: a default parameter (`ease = smooth`) left guests
 * with a black screen (owner, 2027-01-02). So this reads the cut-out code itself.
 */
const SRC = join(__dirname, '..');
/** What's there without being handed over. */
const BUILT_IN = new Set(['Math', 'undefined', 'console', 'Date', 'Number', 'String', 'Infinity']);

const files = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.'))
  .filter((file) =>
    /worklet|reanimated|gesture-handler/.test(readFileSync(join(SRC, file), 'utf8')),
  );

/** The code of each worklet in `file`, as the Android app gets it. */
function workletsOf(file: string): string[] {
  const path = join(SRC, file);
  const caller = { name: 'metro', bundler: 'metro', platform: 'android', isDev: false };
  const built = transformSync(readFileSync(path, 'utf8'), {
    filename: path,
    cwd: join(SRC, '..'),
    envName: 'production',
    caller,
  });
  const found: string[] = [];
  traverse(parse(built?.code ?? '', { sourceType: 'unambiguous' }), {
    ObjectProperty({ node: { key, value } }) {
      if (key.type === 'Identifier' && key.name === 'code' && value.type === 'StringLiteral')
        found.push(value.value);
    },
  });
  return found;
}

/** Names used in `code` that come from nowhere. */
function missingIn(code: string): string[] {
  let names: string[] = [];
  traverse(parse(`(${code})`), {
    Program(program) {
      names = Object.keys((program.scope as unknown as { globals: object }).globals);
    },
  });
  return names.filter((name) => !BUILT_IN.has(name));
}

it('finds them', () => {
  expect(workletsOf('features/home/stage/keys.ts')).toHaveLength(5);
});

it.each(files)('%s has all it needs on the UI thread', (file) => {
  expect(workletsOf(file).flatMap(missingIn)).toEqual([]);
});
