/**
 * @file lintScope.test.ts
 * @description Guards that `lint` and `format:check` cover the whole repository and not
 *              just src/. While the scripts read `eslint src` / `prettier --check src`,
 *              eslint.config.js, vite.config.ts, vitest.config.ts, index.html and the CI
 *              workflow were verified by nothing at all — a lint or formatting regression
 *              in them could only surface at build time, or never.
 *              Widening the scope is only safe as long as the ignore lists hold, so the
 *              exclusions are asserted here too, through eslint's and prettier's own
 *              resolvers rather than by reading the config text: what matters is the
 *              path each tool actually skips, not how the rule happens to be written.
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { ESLint } from 'eslint';
import { getFileInfo } from 'prettier';
import rootPkgRaw from '../../../package.json?raw';
import lintStagedRaw from '../../../.lintstagedrc.json?raw';

/**
 * Directories that must stay out of both tools. `.claude/` is not cosmetic: it holds agent
 * git worktrees, each carrying its own tsconfig.json, and typescript-eslint aborts with a
 * parse error on *every* file in the repo when several candidate roots are in the linted
 * set. `public/` is shipped byte-for-byte, dist/ and coverage/ are generated.
 *
 * The probes deliberately end in .ts/.js: `ESLint.isPathIgnored` also answers `true` for
 * any extension no flat-config entry claims, so a .json probe would pass even with the
 * ignore list emptied out.
 */
const MUST_BE_IGNORED = [
  'node_modules/three/build/three.js',
  'dist/assets/index.js',
  'coverage/tmp/report.js',
  '.claude/worktrees/agent/src/game.ts',
  '.playwright-mcp/trace.ts',
  'public/assets/loader.js',
] as const;

/** Files the widened scope exists for: previously checked by nothing. */
const MUST_BE_COVERED = ['eslint.config.js', 'vite.config.ts', 'vitest.config.ts'] as const;

function scriptsOf(pkgRaw: string): Record<string, string> {
  const scripts = (JSON.parse(pkgRaw) as { scripts?: Record<string, string> }).scripts;
  if (!scripts) throw new Error('package.json has no scripts');
  return scripts;
}

/** Positional arguments of a shell script line: the paths, without the binary or its flags. */
function targetsOf(script: string): string[] {
  const [, ...args] = script.trim().split(/\s+/);
  return args.filter((arg) => !arg.startsWith('-'));
}

function binaryOf(script: string): string {
  return script.trim().split(/\s+/)[0];
}

/** Extensions a lint-staged glob covers: `*.{ts,js}` → `['ts', 'js']`, `*.md` → `['md']`. */
function extensionsOf(pattern: string): string[] {
  const braced = /\{([^}]*)\}/.exec(pattern);
  if (braced) return braced[1].split(',').map((ext) => ext.trim());
  return [pattern.slice(pattern.lastIndexOf('.') + 1)];
}

const scripts = scriptsOf(rootPkgRaw);
const eslint = new ESLint();

/**
 * Resolved against `.prettierignore` alone. Prettier's CLI also honours `.gitignore`, but
 * relying on that would make the format gate depend on what happens to be gitignored.
 */
function isPrettierIgnored(path: string): Promise<boolean> {
  return getFileInfo(path, { ignorePath: ['.prettierignore'] }).then((info) => info.ignored);
}

describe('lint and format cover the repository root', () => {
  it.each([
    ['lint', 'eslint'],
    ['format', 'prettier'],
    ['format:check', 'prettier'],
  ])('`%s` runs %s on `.` and nothing narrower', (scriptName, binary) => {
    const script = scripts[scriptName];
    expect(script, `package.json has no "${scriptName}" script`).toBeDefined();
    expect(binaryOf(script)).toBe(binary);
    // A single `.` target: anything else (`src`, or `. src`) means part of the repo is
    // either skipped or scanned twice.
    expect(targetsOf(script)).toEqual(['.']);
  });

  it('`format` and `format:check` stay on the same target', () => {
    expect(targetsOf(scripts['format'])).toEqual(targetsOf(scripts['format:check']));
  });

  it.each(MUST_BE_COVERED)('%s is linted and formatted', async (path) => {
    expect(await eslint.isPathIgnored(path)).toBe(false);
    expect(await isPrettierIgnored(path)).toBe(false);
  });
});

describe('the widened scope stays bounded', () => {
  it.each(MUST_BE_IGNORED)('%s is skipped by both tools', async (path) => {
    expect(await eslint.isPathIgnored(path)).toBe(true);
    expect(await isPrettierIgnored(path)).toBe(true);
  });

  it('prettier leaves the archived plans and the lockfile alone', async () => {
    // docs/superpowers/plans/ is a historical journal: reformatting it would rewrite the
    // record of what was planned on a given date, for no benefit.
    expect(await isPrettierIgnored('docs/superpowers/plans/2026-05-02-phase3-performance.md')).toBe(
      true,
    );
    expect(await isPrettierIgnored('pnpm-lock.yaml')).toBe(true);
  });

  it('still covers src and the live docs', async () => {
    expect(await eslint.isPathIgnored('src/game.ts')).toBe(false);
    expect(await isPrettierIgnored('src/game.ts')).toBe(false);
    expect(await isPrettierIgnored('docs/engine.md')).toBe(false);
  });
});

describe('lint-staged matches what the scripts now check', () => {
  const entries = Object.entries(JSON.parse(lintStagedRaw) as Record<string, string[]>);
  const covered = new Set(entries.flatMap(([glob]) => extensionsOf(glob)));

  // Every extension prettier has an opinion about that is actually tracked in the repo
  // (`git ls-files | sed 's/.*\.//' | sort -u`). Missing one means the commit hook lets
  // through a file that `format:check` then rejects in CI.
  it.each(['ts', 'js', 'json', 'md', 'html', 'css', 'yml', 'yaml'])(
    'a staged .%s file is formatted on commit',
    (ext) => {
      expect(covered).toContain(ext);
    },
  );

  it.each(['ts', 'js'])('a staged .%s file is linted on commit', (ext) => {
    const entry = entries.find(([glob]) => extensionsOf(glob).includes(ext));
    expect(entry, `no lint-staged glob covers .${ext}`).toBeDefined();
    expect(entry?.[1].some((command) => command.startsWith('eslint'))).toBe(true);
  });
});
