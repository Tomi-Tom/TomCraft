import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['src/**/*.ts'],
    rules: {
      // NOTE: relaxed from 200/30 → 300/60 during Phase 0. Phase 2.5
      // (split game.ts + extract God Objects) will bring the codebase
      // back under 200/30. Tracked in
      // docs/superpowers/plans/2026-05-02-phase2-refactors-architecturaux.md
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/explicit-function-return-type': [
        'error',
        {
          allowExpressions: true,
          allowTypedFunctionExpressions: true,
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['three', 'three/*'],
              message: 'Three.js imports only allowed in render/, game.ts, main.ts',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/render/**/*.ts', 'src/game.ts', 'src/main.ts'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['src/tests/**/*.ts'],
    rules: {
      'max-lines-per-function': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
    },
  },
  {
    files: ['src/render/systems/mobMeshBuilders/**/*.ts', 'src/render/systems/hatBuilder.ts'],
    rules: {
      'max-lines': 'off',
      'max-lines-per-function': 'off',
    },
  },
  {
    files: [
      'src/gameplay/systems/behaviors/*.ts',
      'src/gameplay/systems/aiSystem.ts',
      'src/gameplay/systems/blockInteraction.ts',
      'src/gameplay/systems/ecosystemSystem.ts',
      'src/gameplay/systems/spawnSystem.ts',
      'src/gameplay/systems/combatSystem.ts',
      'src/gameplay/systems/collisionSystem.ts',
      'src/render/systems/mobRenderSystem.ts',
      'src/world/meshing/greedyMesher.ts',
    ],
    rules: {
      'max-lines': ['error', { max: 600, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    // game.ts is a known God Object scheduled for split in Phase 2.5
    // (see docs/superpowers/plans/2026-05-02-phase2-refactors-architecturaux.md).
    files: ['src/game.ts'],
    rules: {
      'max-lines': ['error', { max: 250, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Declarative data modules: one enum member or table entry per line, no
    // control flow. `max-lines` is a complexity budget, and these have none —
    // capping them would only push the same table across arbitrary files.
    files: [
      'src/world/block/blockType.ts',
      'src/ui/blockNames.ts',
      'src/gameplay/data/**/*.ts',
      'src/render/blockTextureDefs.ts',
      'src/world/generation/structureTemplates*.ts',
    ],
    rules: {
      'max-lines': 'off',
    },
  },
  {
    // Global ignores. `lint` now runs on the whole repo (`eslint .`) so the root
    // config files are covered too; everything that is generated, vendored or
    // written by agent tooling has to be excluded explicitly. `.claude/` matters
    // most: it hosts agent git worktrees, each with its own tsconfig.json, and
    // typescript-eslint refuses to pick a tsconfigRootDir when several are in
    // the linted set — that alone turned every file in the repo into a parse error.
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      '.claude/**',
      '.playwright-mcp/**',
      'public/**',
    ],
  },
  // Last: turn off every stylistic rule Prettier already owns. The package was
  // a dependency but was never actually applied.
  prettier,
);
