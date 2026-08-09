/**
 * @file engines.test.ts
 * @description Guards that .nvmrc and package.json engines.node stay compatible with
 *              the Node ranges the toolchain declares. .npmrc sets engine-strict=true
 *              and CI resolves its Node from .nvmrc, so a drift here fails
 *              `pnpm install --frozen-lockfile` before a single test runs.
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import nvmrcRaw from '../../../.nvmrc?raw';
import rootPkgRaw from '../../../package.json?raw';
import lintStagedPkgRaw from '../../../node_modules/lint-staged/package.json?raw';
import vitePkgRaw from '../../../node_modules/vite/package.json?raw';
import eslintPkgRaw from '../../../node_modules/eslint/package.json?raw';
import vitestPkgRaw from '../../../node_modules/vitest/package.json?raw';

type Version = [number, number, number];

/** Minimal semver, deliberately hand-rolled: we do not want a dep for four ranges. */
function parseVersion(raw: string): Version {
  const parts = raw.trim().replace(/^v/, '').split('.');
  return [Number(parts[0] ?? 0), Number(parts[1] ?? 0), Number(parts[2] ?? 0)];
}

function compare(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

/** Lowest version a single comparator accepts (`>=x.y.z`, `^x.y.z` or an exact pin). */
function comparatorFloor(comparator: string): Version {
  return parseVersion(comparator.trim().replace(/^(>=|\^|~)/, ''));
}

function satisfiesComparator(version: Version, comparator: string): boolean {
  const c = comparator.trim();
  const floor = comparatorFloor(c);
  if (compare(version, floor) < 0) return false;
  if (c.startsWith('>=')) return true;
  // `^` and `~` both pin the major for the majors we deal with here.
  if (c.startsWith('^') || c.startsWith('~')) return version[0] === floor[0];
  return compare(version, floor) === 0;
}

/** `range` is a `||`-separated union of comparators, as npm writes engines.node. */
function satisfies(version: Version, range: string): boolean {
  return range.split('||').some((c) => satisfiesComparator(version, c));
}

/** Lowest version the whole range accepts. */
function rangeFloor(range: string): Version {
  return range
    .split('||')
    .map(comparatorFloor)
    .reduce((lowest, floor) => (compare(floor, lowest) < 0 ? floor : lowest));
}

function nodeEngineOf(pkgRaw: string): string {
  const engines = (JSON.parse(pkgRaw) as { engines?: { node?: string } }).engines;
  const node = engines?.node;
  if (typeof node !== 'string') throw new Error('package has no engines.node');
  return node;
}

const TOOLCHAIN: ReadonlyArray<readonly [string, string]> = [
  ['lint-staged', nodeEngineOf(lintStagedPkgRaw)],
  ['vite', nodeEngineOf(vitePkgRaw)],
  ['eslint', nodeEngineOf(eslintPkgRaw)],
  ['vitest', nodeEngineOf(vitestPkgRaw)],
];

const nvmrcVersion = parseVersion(nvmrcRaw);
const declaredRange = nodeEngineOf(rootPkgRaw);

describe('Node engine alignment', () => {
  it('pins a full x.y.z version in .nvmrc', () => {
    expect(nvmrcRaw.trim()).toMatch(/^v?\d+\.\d+\.\d+$/);
  });

  it.each(TOOLCHAIN)('.nvmrc satisfies the Node range required by %s (%s)', (_name, range) => {
    expect(satisfies(nvmrcVersion, range)).toBe(true);
  });

  it('.nvmrc satisfies package.json engines.node', () => {
    expect(satisfies(nvmrcVersion, declaredRange)).toBe(true);
  });

  it.each(TOOLCHAIN)(
    'package.json engines.node is no more permissive than %s (%s)',
    (_name, range) => {
      expect(satisfies(rangeFloor(declaredRange), range)).toBe(true);
    },
  );
});

describe('the semver comparator itself', () => {
  it('rejects a Node 20 line against the toolchain floor', () => {
    // Regression sentinel: this is exactly what .nvmrc said before the fix.
    expect(satisfies(parseVersion('20'), nodeEngineOf(lintStagedPkgRaw))).toBe(false);
  });

  it('handles caret ranges, unions and patch-level bounds', () => {
    expect(satisfies(parseVersion('22.22.1'), '^20.19.0 || >=22.12.0')).toBe(true);
    expect(satisfies(parseVersion('22.11.0'), '^20.19.0 || >=22.12.0')).toBe(false);
    expect(satisfies(parseVersion('21.0.0'), '^20.19.0 || ^22.13.0 || >=24')).toBe(false);
    expect(satisfies(parseVersion('24.1.0'), '^20.19.0 || ^22.13.0 || >=24')).toBe(true);
    expect(compare(rangeFloor('^20.19.0 || >=22.12.0'), [20, 19, 0])).toBe(0);
  });
});
