# Phase 0 — Hygiène repo (urgences)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Éliminer les frictions/risques immédiats du repo (lockfile dupliqué, dist orphelin, CI absente, bugs ponctuels triviaux, surfaces XSS) AVANT toute refactor structurel. Fondation propre pour les phases suivantes.

**Architecture:** 11 chantiers indépendants, chacun trivial (≤30 min), TDD si applicable. Aucune dépendance entre tâches — peuvent s'exécuter en parallèle si plusieurs devs. CI obligatoire avant Phase 1 pour valider chaque commit.

**Tech Stack:** TypeScript 5.6, pnpm, Vitest 2.0, Vite 6, GitHub Actions, Husky 9.

**Pré-requis :** Branche `phase0-hygiene` créée depuis `main`. Tous les chantiers committés séparément.

---

## File Structure

| Fichier                              | Action | Responsabilité                                   |
| ------------------------------------ | ------ | ------------------------------------------------ |
| `package-lock.json` (local)          | Delete | Conflit avec pnpm-lock.yaml                      |
| `dist/` (local)                      | Delete | Build artefact, déjà gitignored                  |
| `.nvmrc`                             | Create | Fixer Node version                               |
| `.github/workflows/ci.yml`           | Create | CI: tsc + eslint + vitest + build                |
| `src/gameSave.ts:80`                 | Modify | `entity < 0` → `entity <= 0`                     |
| `src/gameSave.ts:31-36`              | Modify | `Promise.all` parallel saves                     |
| `src/game.ts:193-203`                | Modify | Cache `getSettings()` hors hotpath               |
| `src/game.ts:97-115`                 | Modify | Ajouter `eventBus.clear()` dans `stop()`         |
| `src/main.ts:192`                    | Modify | `boot().catch(showFatalError)` + UI              |
| `src/ui/fatalError.ts`               | Create | UI d'erreur fatale au boot                       |
| `src/network/protocol.ts`            | Modify | Constantes `MAX_CHAT_LENGTH`, validation         |
| `src/network/multiplayerManager.ts`  | Modify | Sanitize chat, retirer `window.__mpAcceptAnswer` |
| `src/ui/multiplayerUI.ts`            | Modify | Bouton DOM "accept answer" au lieu de global     |
| `src/tests/network/protocol.test.ts` | Create | Tests validation chat                            |
| `src/tests/gameSave.test.ts`         | Create | Tests entity 0, parallel save                    |

---

## Task 0.1 — Supprimer `package-lock.json` (lockfile dupliqué)

**Files:**

- Delete: `package-lock.json` (local file, untracked)
- Modify: `package.json` (ajouter `packageManager` field)

- [ ] **Step 1 : Vérifier qu'il n'est pas tracké**

```bash
git ls-files package-lock.json
```

Expected output: vide (sinon, exécuter `git rm package-lock.json` au lieu de `rm`).

- [ ] **Step 2 : Supprimer le fichier local**

```bash
rm package-lock.json
```

- [ ] **Step 3 : Pin pnpm dans `package.json`**

Ajouter dans `package.json` (après `"type": "module",`) :

```json
  "packageManager": "pnpm@9.15.0",
  "engines": {
    "node": ">=20"
  },
```

- [ ] **Step 4 : Bloquer npm/yarn via `.npmrc`**

Modifier `.npmrc` pour ajouter :

```
engine-strict=true
```

- [ ] **Step 5 : Vérifier `pnpm install` propre**

```bash
pnpm install --frozen-lockfile
```

Expected: install OK, pas de regen de lockfile.

- [ ] **Step 6 : Commit**

```bash
git add package.json .npmrc
git commit -m "chore: pin pnpm as sole package manager"
```

---

## Task 0.2 — Supprimer `dist/` local

**Files:**

- Delete: `dist/` (local, déjà dans `.gitignore`)

- [ ] **Step 1 : Vérifier non-tracké**

```bash
git ls-files dist/ | head -3
```

Expected: vide.

- [ ] **Step 2 : Supprimer**

```bash
rm -rf dist/
```

- [ ] **Step 3 : Confirmer build encore opérationnel**

```bash
pnpm build
```

Expected: `dist/` recréé, build OK.

Pas de commit (rien n'a changé dans le repo).

---

## Task 0.3 — Ajouter `.nvmrc`

**Files:**

- Create: `.nvmrc`

- [ ] **Step 1 : Créer le fichier**

```bash
echo "20" > .nvmrc
```

- [ ] **Step 2 : Commit**

```bash
git add .nvmrc
git commit -m "chore: pin Node 20 via .nvmrc"
```

---

## Task 0.4 — GitHub Actions CI

**Files:**

- Create: `.github/workflows/ci.yml`

- [ ] **Step 1 : Créer le dossier**

```bash
mkdir -p .github/workflows
```

- [ ] **Step 2 : Écrire le workflow**

Créer `.github/workflows/ci.yml` :

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  quality:
    name: Lint, Typecheck, Test, Build
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 9.15.0
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm format:check
      - run: pnpm exec tsc --noEmit
      - run: pnpm test
      - run: pnpm build
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: dist
          path: dist/
          retention-days: 7
```

- [ ] **Step 3 : Vérifier localement chaque commande**

```bash
pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build
```

Expected: tout passe.

- [ ] **Step 4 : Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add lint+typecheck+test+build workflow"
```

- [ ] **Step 5 : Pousser et observer le run**

```bash
git push -u origin phase0-hygiene
```

Vérifier sur GitHub que le job passe au vert. Si fail, fixer avant Phase 1.

---

## Task 0.5 — Test régression `tryRestorePlayer` entity-id boundary

**Note importante :** Vérification du code → `src/gameSave.ts:80` lit déjà `if (!s || entity < 0) return false;`. **Le bug supposé n'existe pas** : `entity = 0` est correctement accepté (0 < 0 est `false`). L'audit initial avait identifié à tort un bug. Cette tâche est conservée **uniquement** pour ajouter un test de régression qui figerait le comportement et empêcherait quelqu'un de durcir la condition par erreur (`entity <= 0`).

**Files:**

- Test: `src/tests/gameSave.test.ts` (Create)

- [ ] **Step 1 : Créer le test de régression**

Créer `src/tests/gameSave.test.ts` :

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { tryRestorePlayer } from '../gameSave';
import { transforms } from '../gameplay/components/transform';

vi.mock('../world/storage/worldStorage', () => ({
  loadPlayerState: vi.fn().mockResolvedValue({
    worldId: 'w',
    x: 1,
    y: 64,
    z: 1,
    rx: 0,
    ry: 0,
    inventory: [],
    health: 20,
    food: 20,
    saturation: 5,
    gameTime: 0,
    xp: 0,
    level: 0,
  }),
  savePlayerState: vi.fn(),
  saveAllChunks: vi.fn(),
  saveWorldMeta: vi.fn(),
}));

describe('tryRestorePlayer entity-id boundary', () => {
  beforeEach(() => {
    // ComponentStore expose un Map ; vérifier l'API exacte avant de l'utiliser.
    // Si pas de clear public : recréer un store mocké au lieu d'utiliser le réel.
  });

  it('rejects negative entity ids', async () => {
    expect(await tryRestorePlayer('w', -1)).toBe(false);
  });

  it('accepts entity id 0 (valid ECS entity)', async () => {
    transforms.set(0, { x: 0, y: 0, z: 0, rx: 0, ry: 0 });
    expect(await tryRestorePlayer('w', 0)).toBe(true);
  });
});
```

- [ ] **Step 2 : Run, expect PASS immédiatement**

```bash
pnpm test src/tests/gameSave.test.ts
```

Expected: les deux tests verts d'office.

- [ ] **Step 3 : Commit (test régression)**

```bash
git add src/tests/gameSave.test.ts
git commit -m "test(gameSave): regression for entity-id boundary in tryRestorePlayer"
```

---

## Task 0.6 — Paralléliser `saveGame` avec `Promise.all`

**Files:**

- Modify: `src/gameSave.ts:23-37`
- Test: `src/tests/gameSave.test.ts` (extend)

- [ ] **Step 1 : Étendre test pour vérifier parallélisme**

Ajouter dans `src/tests/gameSave.test.ts` :

```typescript
import { saveGame } from '../gameSave';
import * as storage from '../world/storage/worldStorage';

describe('saveGame', () => {
  it('runs the three save operations in parallel', async () => {
    const order: string[] = [];
    const slow = (label: string) =>
      new Promise<void>((res) => {
        setTimeout(() => {
          order.push(label);
          res();
        }, 30);
      });

    vi.mocked(storage.saveAllChunks).mockImplementation(() => slow('chunks') as Promise<void>);
    vi.mocked(storage.savePlayerState).mockImplementation(() => slow('player') as Promise<void>);
    vi.mocked(storage.saveWorldMeta).mockImplementation(() => slow('meta') as Promise<void>);

    const start = performance.now();
    await saveGame('w', 1, null, -1, { allChunks: () => [] } as never);
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(60); // parallel: ~30ms; serial: ~90ms
  });
});
```

- [ ] **Step 2 : Run, expect FAIL**

```bash
pnpm test src/tests/gameSave.test.ts
```

Expected: elapsed > 60ms (séquentiel actuel).

- [ ] **Step 3 : Refactor `saveGame` (`src/gameSave.ts:23-37`)**

```typescript
export async function saveGame(
  worldId: string,
  seed: number,
  meta: WorldMeta | null,
  playerEntity: number,
  chunks: ChunkManager,
): Promise<void> {
  showSaveIndicator();
  await Promise.all([
    saveAllChunks(worldId, chunks.allChunks(), (cx, cz) => {
      const tj = serializeTiles(cx * CHUNK_WIDTH, cz * CHUNK_DEPTH, CHUNK_WIDTH, CHUNK_DEPTH);
      return tj || undefined;
    }),
    savePlayerData(worldId, playerEntity),
    saveWorldMeta(buildMeta(worldId, seed, meta)),
  ]);
}
```

- [ ] **Step 4 : Run, expect PASS**

```bash
pnpm test src/tests/gameSave.test.ts
```

Expected: tests verts.

- [ ] **Step 5 : Commit**

```bash
git add src/gameSave.ts src/tests/gameSave.test.ts
git commit -m "perf: parallelize saveGame with Promise.all"
```

---

## Task 0.7 — Cache `getSettings()` hors hotpath de `Game.loop`

**Files:**

- Modify: `src/game.ts:193-215`
- Modify: `src/ui/settingsManager.ts`

**Contexte :** `getSettings()` appelé chaque frame (jusqu'à 144Hz) dans `loop()`. Récupère un objet sans memoization. Cache en local + invalidation sur event.

- [ ] **Step 1 : Ajouter écouteur de changement settings**

Dans `src/ui/settingsManager.ts`, vérifier qu'il existe un event `settings:changed`. Si non, ajouter :

```typescript
import { EventBus } from '../core/events/eventBus';
const settingsBus = new EventBus();
export const onSettingsChanged = (cb: () => void) => settingsBus.on('changed', cb);
export function notifySettingsChanged(): void {
  settingsBus.emit('changed', undefined);
}
```

Et appeler `notifySettingsChanged()` dans **toutes** ces fonctions précisément (les choke points qui modifient le state) :

- `updateSetting(key, value)`
- `resetToDefaults()`
- `loadSettings()` (pour invalider après lecture localStorage au boot)
- Tout setter direct exporté depuis `settingsManager.ts` (passer en revue tout `export function set*`).

Si une fonction de mutation est oubliée, le cache restera périmé silencieusement.

- [ ] **Step 2 : Cacher dans `Game`**

Dans `src/game.ts`, ajouter champ et init :

```typescript
private cachedSettings = getSettings();
// dans constructor (après initGameSubsystems):
onSettingsChanged(() => { this.cachedSettings = getSettings(); });
```

- [ ] **Step 3 : Modifier `loop()`**

Remplacer `const settings = getSettings();` par `const settings = this.cachedSettings;`.

- [ ] **Step 4 : Vérifier**

```bash
pnpm exec tsc --noEmit
pnpm test
pnpm dev # ouvrir, changer FPS limit dans settings, vérifier prise en compte
```

- [ ] **Step 5 : Commit**

```bash
git add src/game.ts src/ui/settingsManager.ts
git commit -m "perf: cache settings in Game render loop"
```

---

## Task 0.8 — Appeler `eventBus.clear()` dans `Game.stop()`

**Note :** `clear()` **existe déjà** dans `src/core/events/eventBus.ts:23-25` (le field interne s'appelle `listeners`, pas `handlers`). La méthode est aussi déjà testée dans `src/tests/core/eventBus.test.ts`. Il reste juste à l'**appeler** dans `Game.stop()`.

**Files:**

- Modify: `src/game.ts:97-115`

- [ ] **Step 1 : Modifier `Game.stop()` (`src/game.ts:97-115`)**

Ajouter `this.eventBus.clear();` après `this.chunkManager.clear();` :

```typescript
this.chunkManager.clear();
this.loader.pending.clear();
this.eventBus.clear();
cleanupPlayerEntity(this.ecsWorld, this.playerEntity);
```

- [ ] **Step 2 : Test régression**

Étendre `src/tests/core/eventBus.test.ts` si pas déjà couvert (vérifier d'abord) avec :

```typescript
it('clear() removes all handlers (regression)', () => {
  const bus = new EventBus();
  const fn = vi.fn();
  bus.on('foo', fn);
  bus.clear();
  bus.emit('foo', 'bar');
  expect(fn).not.toHaveBeenCalled();
});
```

- [ ] **Step 3 : Verify build**

```bash
pnpm exec tsc --noEmit && pnpm test
```

- [ ] **Step 4 : Commit**

```bash
git add src/game.ts src/tests/core/eventBus.test.ts
git commit -m "fix(game): clear EventBus on Game.stop to prevent listener leak"
```

---

## Task 0.9 — `boot().catch()` avec UI d'erreur

**Files:**

- Create: `src/ui/fatalError.ts`
- Modify: `src/main.ts:192`
- Modify: `index.html` (ajouter `<div id="fatal-error" hidden></div>` **juste avant la balise `</body>` fermante**, après tout le markup UI existant et avant le `<script type="module" src="/src/main.ts"></script>`)

- [ ] **Step 1 : Créer `src/ui/fatalError.ts`**

```typescript
export function showFatalError(err: unknown): void {
  console.error('[fatal]', err);
  const el = document.getElementById('fatal-error');
  if (!el) return;
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const stack = err instanceof Error && err.stack ? err.stack : '';
  el.removeAttribute('hidden');
  el.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = 'Erreur fatale au démarrage';
  const p = document.createElement('pre');
  p.textContent = msg + (stack ? '\n\n' + stack : '');
  const btn = document.createElement('button');
  btn.textContent = 'Recharger';
  btn.onclick = () => location.reload();
  el.append(h, p, btn);
}
```

- [ ] **Step 2 : Ajouter le markup dans `index.html`**

Chercher le tag `<body>` et ajouter en dernier enfant :

```html
<div
  id="fatal-error"
  hidden
  style="position:fixed;inset:0;background:#000a;color:#f44;
  padding:2rem;z-index:9999;font-family:monospace;overflow:auto"
></div>
```

- [ ] **Step 3 : Modifier `src/main.ts:192`**

```typescript
boot().catch(console.error);
```

→

```typescript
import { showFatalError } from './ui/fatalError';
// ...
boot().catch(showFatalError);
```

- [ ] **Step 4 : Vérifier en provoquant un fail**

Modifier temporairement `boot()` pour `throw new Error('test')`, run `pnpm dev`, vérifier overlay rouge. Annuler la modif test.

- [ ] **Step 5 : Commit**

```bash
git add src/ui/fatalError.ts src/main.ts index.html
git commit -m "feat: render fatal error overlay if boot() rejects"
```

---

## Task 0.10 — Limiter et sanitizer `CHAT_MESSAGE`

**Note importante :** Le rendu DOM de chat utilise déjà `line.textContent` (`src/ui/multiplayerUI.ts:173`) — donc **pas de surface XSS au render**. Cette tâche reste pertinente pour des **autres** raisons :

- Empêcher un peer malicieux d'envoyer des messages de plusieurs MB (DoS bandwidth/mémoire).
- Empêcher caractères de contrôle (`\x00`, `\x07` bell) qui font des choses surprenantes.
- Imposer une longueur de username sain.
- Garder une couche défense en profondeur même si `textContent` change un jour vers `innerHTML`.

**Files:**

- Modify: `src/network/protocol.ts`
- Modify: `src/network/multiplayerManager.ts:182-196`
- Modify: `src/network/hostSystem.ts` (validation incoming + rebroadcast côté host)
- Test: `src/tests/network/protocol.test.ts` (Create)
- (`src/ui/multiplayerUI.ts` ne nécessite **PAS** de changement render — déjà OK.)

- [ ] **Step 1 : Créer `src/tests/network/protocol.test.ts`**

```typescript
import { describe, it, expect } from 'vitest';
import { sanitizeChatText, MAX_CHAT_LENGTH } from '../../network/protocol';

describe('sanitizeChatText', () => {
  it('trims whitespace', () => {
    expect(sanitizeChatText('  hi  ')).toBe('hi');
  });
  it('rejects empty messages', () => {
    expect(sanitizeChatText('')).toBeNull();
    expect(sanitizeChatText('   ')).toBeNull();
  });
  it('truncates above MAX_CHAT_LENGTH', () => {
    const long = 'a'.repeat(MAX_CHAT_LENGTH + 50);
    expect(sanitizeChatText(long)?.length).toBe(MAX_CHAT_LENGTH);
  });
  it('strips control characters', () => {
    expect(sanitizeChatText('hi\x00\x07there')).toBe('hithere');
  });
});
```

- [ ] **Step 2 : Run, expect FAIL (function does not exist)**

```bash
pnpm test src/tests/network/protocol.test.ts
```

- [ ] **Step 3 : Implémenter dans `src/network/protocol.ts`**

Ajouter en bas du fichier :

```typescript
export const MAX_CHAT_LENGTH = 256;
export const MAX_PLAYER_NAME_LENGTH = 32;

const CONTROL_CHARS = /[\x00-\x1f\x7f]/g;

export function sanitizeChatText(raw: string): string | null {
  const trimmed = raw.trim().replace(CONTROL_CHARS, '');
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, MAX_CHAT_LENGTH);
}

export function sanitizePlayerName(raw: string): string {
  return raw.trim().replace(CONTROL_CHARS, '').slice(0, MAX_PLAYER_NAME_LENGTH) || 'Player';
}
```

- [ ] **Step 4 : Run, expect PASS**

- [ ] **Step 5 : Brancher dans `multiplayerManager.handleSendChat`**

```typescript
function handleSendChat(text: string): void {
  if (!net) return;
  const clean = sanitizeChatText(text);
  if (!clean) return;
  const msg = {
    type: MsgType.CHAT_MESSAGE as const,
    sender: sanitizePlayerName(playerName),
    text: clean,
  };
  // ... rest unchanged
}
```

- [ ] **Step 6 : Brancher côté réception host (rebroadcast)**

Dans `src/network/hostSystem.ts:84-86` (`case MsgType.CHAT_MESSAGE: net.broadcast(msg)`), valider via `sanitizeChatText` AVANT rebroadcast :

```typescript
case MsgType.CHAT_MESSAGE: {
  const clean = sanitizeChatText(msg.text);
  if (!clean) return;
  net.broadcast({ ...msg, sender: sanitizePlayerName(msg.sender), text: clean });
  break;
}
```

(`addChatMessage` dans `multiplayerUI.ts` est **déjà sain** — utilise `textContent` line 173, pas besoin de toucher.)

- [ ] **Step 7 : Run all tests + smoke test**

```bash
pnpm test
```

Démarrer 2 instances browser, créer host/guest, envoyer chat avec `<script>alert(1)</script>` → doit s'afficher en texte brut, pas exécuter.

- [ ] **Step 8 : Commit**

```bash
git add src/network/protocol.ts src/network/multiplayerManager.ts \
  src/network/hostSystem.ts src/ui/multiplayerUI.ts \
  src/tests/network/protocol.test.ts
git commit -m "fix(net): sanitize and length-limit chat messages"
```

---

## Task 0.11 — Retirer `window.__mpAcceptAnswer` (XSS surface)

**Files:**

- Modify: `src/network/multiplayerManager.ts:152-165`
- Modify: `src/ui/multiplayerUI.ts` (ajouter callback bouton)

**Contexte :** Le code expose une fonction sur `window` pour que l'UI puisse appeler `__mpAcceptAnswer(answer)`. Surface d'attaque, et couplage horrible. Remplacer par callback typé.

- [ ] **Step 1 : Étendre l'API `initMultiplayerUI`**

Dans `src/ui/multiplayerUI.ts`, ajouter au callback type :

```typescript
export interface MultiplayerUICallbacks {
  onHost: () => Promise<void>;
  onJoin: (offerSdp: string) => Promise<void>;
  onSendChat: (text: string) => void;
  onBack: () => void;
  onAcceptAnswer: (answerSdp: string) => Promise<void>; // NEW
}
```

Wirer un bouton/textarea dans la UI host : champ pour coller l'answer SDP, bouton "Accepter" qui appelle `cb.onAcceptAnswer(value)`.

- [ ] **Step 2 : Modifier `multiplayerManager.handleHost`**

Remplacer le bloc `(window as ...).__mpAcceptAnswer = ...` par : exposer la closure via le callback `onAcceptAnswer` passé à `initMultiplayerUI`.

```typescript
async function handleHost(): Promise<void> {
  net = createNetworkManager();
  isHost = true;
  isMultiplayer = true;
  const peerId = 'guest-' + Math.random().toString(36).slice(2, 6);
  const offer = await net.hostCreateOffer(peerId);
  setOfferSdp(offer);
  setStatus('host', 'En attente de la réponse...');
  pendingAcceptPeer = peerId; // module-level state
}

let pendingAcceptPeer: string | null = null;

async function handleAcceptAnswer(answer: string): Promise<void> {
  if (!net || !pendingAcceptPeer) return;
  await net.hostAcceptAnswer(pendingAcceptPeer, answer);
  setStatus('host', 'Connexion en cours...');
  showChat(true);
  pendingAcceptPeer = null;
}
```

Et dans `initMultiplayer` :

```typescript
initMultiplayerUI({ onHost: handleHost, onJoin: handleJoin, onSendChat: handleSendChat, onBack: ..., onAcceptAnswer: handleAcceptAnswer });
```

- [ ] **Step 3 : Vérifier qu'aucun callsite ne référence plus `__mpAcceptAnswer`**

```bash
grep -rn "__mpAcceptAnswer" src/ index.html
```

Expected: 0 résultat.

- [ ] **Step 4 : Smoke test**

```bash
pnpm dev
```

Tester host + guest end-to-end : copier offer, coller dans guest, copier answer, coller dans host → connexion établie.

- [ ] **Step 5 : Commit**

```bash
git add src/network/multiplayerManager.ts src/ui/multiplayerUI.ts
git commit -m "refactor(net): remove window.__mpAcceptAnswer global, use UI callback"
```

---

## Task 0.12 — Ouvrir PR + merger

- [ ] **Step 1 : Push final**

```bash
git push
```

- [ ] **Step 2 : Ouvrir PR via gh**

```bash
gh pr create --title "Phase 0 — Hygiène repo" --body "$(cat <<'EOF'
## Summary
- Lockfile cleanup (pnpm only)
- Node version pin (.nvmrc)
- GitHub Actions CI (lint+typecheck+test+build)
- saveGame parallelized
- Settings cache in render loop
- EventBus.clear() on Game.stop
- Fatal error overlay
- Chat sanitization + length limit
- Removed window.__mpAcceptAnswer XSS surface
- Regression tests added

## Test plan
- [x] CI passes
- [x] pnpm install works clean
- [x] Build OK
- [x] Multiplayer host+guest still connects
- [x] Chat XSS payload renders as text
- [x] Boot error overlay visible if boot() throws

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

- [ ] **Step 3 : Attendre CI verte, demander review, merger**

---

## Verification finale Phase 0

Avant Phase 1, vérifier tout :

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm build
```

Tout doit passer. CI sur main doit être verte.

---

## Estimation effort

| Task                       | Effort  | Risque               |
| -------------------------- | ------- | -------------------- |
| 0.1 — pnpm pin             | 10 min  | Faible               |
| 0.2 — dist/                | 2 min   | Faible               |
| 0.3 — .nvmrc               | 2 min   | Faible               |
| 0.4 — CI                   | 30 min  | Moyen (yaml syntax)  |
| 0.5 — entity boundary test | 10 min  | Faible               |
| 0.6 — Promise.all save     | 15 min  | Faible               |
| 0.7 — settings cache       | 20 min  | Moyen (event wiring) |
| 0.8 — eventBus.clear       | 10 min  | Faible               |
| 0.9 — fatal error UI       | 20 min  | Faible               |
| 0.10 — chat sanitize       | 30 min  | Moyen                |
| 0.11 — drop global         | 25 min  | Moyen (UI wiring)    |
| **Total**                  | **~3h** | —                    |

---

## Next phase

→ `2026-05-02-phase1-bugs-critiques.md` — memory leaks, bugs gameplay/world/network bloquants.
