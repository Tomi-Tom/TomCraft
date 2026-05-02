# bench/

Performance baselines for TomCraft. Run with:

```sh
pnpm exec vitest bench src/tests/perf
```

The bench files live under `src/tests/perf/*.bench.ts` so they share
imports + tsconfig with the rest of the test suite. They use vitest's
built-in `bench()` API (vitest 2.x).

## Current benches

- `greedyMesher.bench.ts` — empty, solid (32-tall), and checkerboard
  chunk meshing. Baseline for the Phase 2.6 greedy-merging rewrite.

## Adding a bench

1. Drop `myThing.bench.ts` next to the others.
2. Use `describe('group', () => { bench('label', () => { ... }); })`.
3. Run `pnpm exec vitest bench src/tests/perf/myThing.bench.ts`.

## Comparing runs

Vitest writes a JSON to stdout; pipe it for diffing:

```sh
pnpm exec vitest bench src/tests/perf --outputJson > bench/results/baseline.json
# … apply your change …
pnpm exec vitest bench src/tests/perf --outputJson > bench/results/after.json
```

Then compare the `mean`/`hz` fields manually or with a short script.
