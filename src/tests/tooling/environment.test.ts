/**
 * @file environment.test.ts
 * @description Keeps the jsdom opt-in list honest. The default vitest environment is
 *              `node`; booting jsdom is worth ~5s of wall clock per run, so every new
 *              dependency on the DOM has to show up as a diff here and be argued for
 *              in review rather than slipping in silently.
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';

// Assembled at runtime on purpose: spelled out in full, the string below would
// make vitest treat *this* file as a jsdom suite (it scans whole sources, not
// just headers) and the scan would match itself.
const DIRECTIVE = ['@vitest', 'environment jsdom'].join('-');

/** Path of this very file, excluded from the scan for the reason above. */
const SELF = 'src/tests/tooling/environment.test.ts';

/**
 * The only suites allowed to pay for jsdom. Sorted, repo-relative.
 * To extend it: prove the module under test really needs window/document and
 * cannot be exercised through a stub.
 */
const JSDOM_SUITES = [
  'src/tests/audio/soundSystem.test.ts',
  'src/tests/gameplay/achievementSystem.test.ts',
  'src/tests/gameplay/achievementTriggers.test.ts',
  'src/tests/gameplay/bedHelpers.test.ts',
  'src/tests/gameplay/inputSystem.test.ts',
  'src/tests/ui/disposable.test.ts',
];

const sources = import.meta.glob('../**/*.test.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Glob keys are relative to this directory ('../world/x.test.ts'); normalise them. */
function toRepoPath(globKey: string): string {
  return `src/tests/${globKey.replace(/^\.\.\//, '')}`;
}

describe('vitest environment opt-ins', () => {
  it('sees the whole suite', () => {
    // Guards against the glob silently matching nothing after a move.
    expect(Object.keys(sources).length).toBeGreaterThan(100);
  });

  it('declares jsdom in exactly the expected files', () => {
    const declaring = Object.entries(sources)
      .map(([key, source]) => [toRepoPath(key), source] as const)
      .filter(([path, source]) => path !== SELF && source.includes(DIRECTIVE))
      .map(([path]) => path)
      .sort();
    expect(declaring).toEqual(JSDOM_SUITES);
  });

  it('puts the directive on the first line so vitest picks it up', () => {
    for (const path of JSDOM_SUITES) {
      const key = `../${path.replace('src/tests/', '')}`;
      expect(sources[key]?.split('\n')[0]).toBe(`/** ${DIRECTIVE} */`);
    }
  });
});
