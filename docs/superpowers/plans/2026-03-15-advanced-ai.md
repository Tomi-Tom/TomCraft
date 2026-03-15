# Advanced Mob AI Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Overhaul mob AI with independent head rotation, needs-based decisions (hunger/fatigue), predator-prey food chains, symbioses, territories, and smooth intelligent movement.

**Architecture:** Needs-priority system replaces simple state transitions. New `ecosystemSystem.ts` handles slow ticks (hunger/fatigue/scans). Existing `aiSystem.ts` refactored for priority evaluation. `foodChain.ts` holds data tables. Render system applies independent head yaw/pitch with lerp.

**Tech Stack:** TypeScript, Three.js, custom ECS

**Spec:** `docs/superpowers/specs/2026-03-15-advanced-ai-design.md`

---

## Chunk 1: Data Tables + Component Extensions

### Task 1: Create food chain data tables

**Files:**

- Create: `src/gameplay/data/foodChain.ts`

- [ ] **Step 1: Create file with all ecosystem data**

```typescript
import type { MobType } from '../components/mobTag';

/** Which mobs each predator hunts */
export const PREY_MAP: Partial<Record<MobType, MobType[]>> = {
  wolf: ['sheep', 'rabbit', 'chicken'],
  bear: ['fish', 'rabbit'],
  fox: ['chicken', 'rabbit', 'frog'],
  snake: ['frog', 'rabbit'],
  spider: ['bee', 'bird'],
};

/** Reverse lookup: for a given prey, which predators hunt it */
export const PREDATOR_MAP: Partial<Record<MobType, MobType[]>> = {};
for (const [pred, preys] of Object.entries(PREY_MAP)) {
  for (const prey of preys) {
    if (!PREDATOR_MAP[prey]) PREDATOR_MAP[prey] = [];
    PREDATOR_MAP[prey]!.push(pred as MobType);
  }
}

/** Hunt styles affect approach behavior */
export type HuntStyle = 'pack' | 'charge' | 'stealth' | 'ambush' | 'standard';
export const HUNT_STYLES: Partial<Record<MobType, HuntStyle>> = {
  wolf: 'pack',
  bear: 'charge',
  fox: 'stealth',
  snake: 'ambush',
  spider: 'standard',
};

/** Symbiosis definitions */
export interface SymbiosisEntry {
  mobA: MobType;
  targetType: 'mob' | 'block';
  targetMob?: MobType;
  targetBlocks?: number[]; // BlockType values for flower blocks
  behavior: 'ride' | 'pollinate' | 'aquatic' | 'school';
  duration: [number, number]; // min, max seconds
  hungerReduction: number;
}

export const SYMBIOSES: SymbiosisEntry[] = [
  {
    mobA: 'bird',
    targetType: 'mob',
    targetMob: 'cow',
    behavior: 'ride',
    duration: [10, 20],
    hungerReduction: 0,
  },
  {
    mobA: 'bee',
    targetType: 'block',
    targetBlocks: [],
    behavior: 'pollinate',
    duration: [5, 8],
    hungerReduction: 10,
  },
  {
    mobA: 'frog',
    targetType: 'block',
    targetBlocks: [],
    behavior: 'aquatic',
    duration: [4, 8],
    hungerReduction: 15,
  },
  {
    mobA: 'fish',
    targetType: 'mob',
    targetMob: 'fish',
    behavior: 'school',
    duration: [8, 15],
    hungerReduction: 0,
  },
];

/** Nocturnal mobs: fatigue rises during day */
export const NOCTURNAL = new Set<MobType>([
  'zombie',
  'skeleton',
  'spider',
  'ghost',
  'bat',
  'enderman',
]);

/** All other mobs are diurnal: fatigue rises during night */
export function isNocturnal(mt: MobType): boolean {
  return NOCTURNAL.has(mt);
}

/** Predator detection multiplier for prey — prey sees predators 1.5× further */
export const PREY_DETECTION_MULTIPLIER = 1.5;

/** Territory radii */
export function getTerritoryRadius(mt: MobType): number {
  if (mt === 'wolf' || mt === 'bear') return 30;
  if (mt === 'fox') return 25;
  return 20;
}

/** Is this mob a predator? */
export function isPredator(mt: MobType): boolean {
  return PREY_MAP[mt] !== undefined;
}

/** Hunger tick rate per minute */
export function getHungerRate(mt: MobType): number {
  return isPredator(mt) ? 2 : 1;
}
```

- [ ] **Step 2: Commit**

### Task 2: Extend AiState with new fields

**Files:**

- Modify: `src/gameplay/components/aiState.ts`

- [ ] **Step 1: Add all new fields to AiState interface**

Add to AiStateName union: `'sleep' | 'eat' | 'hunt' | 'return_home' | 'guard_territory' | 'socialize' | 'perch' | 'symbiosis'`

Add to AiState interface:

```typescript
  headPitch: number;
  lookTarget: { x: number; z: number } | null;
  targetRy: number;
  avoidSide: 'left' | 'right' | null;
  avoidTimer: number;
  nearestPrey: number | null;
  nearestPredator: number | null;
  territoryIntruder: number | null;
  symbiosisTarget: { type: string; entity: number | null; block: { x: number; y: number; z: number } | null } | null;
  symbiosisTimer: number;
```

- [ ] **Step 2: Commit**

### Task 3: Extend MobTag with needs fields

**Files:**

- Modify: `src/gameplay/components/mobTag.ts`

- [ ] **Step 1: Add hunger, fatigue, territory, packId fields**

Add to MobTag interface:

```typescript
hunger: number;
fatigue: number;
homeX: number;
homeZ: number;
territoryRadius: number;
packId: number;
```

- [ ] **Step 2: Commit**

### Task 4: Update spawnSystem to initialize new fields

**Files:**

- Modify: `src/gameplay/systems/spawnSystem.ts`

- [ ] **Step 1: Add packId counter and initialize new fields**

Add module-level: `let nextPackId = 0;`

In `spawnGroup`: increment `nextPackId` once per group call, pass to `spawnMob`.

In `spawnMob`, update aiStates.set to include:

```typescript
    headPitch: 0,
    lookTarget: null,
    targetRy: Math.random() * Math.PI * 2,
    avoidSide: null,
    avoidTimer: 0,
    nearestPrey: null,
    nearestPredator: null,
    territoryIntruder: null,
    symbiosisTarget: null,
    symbiosisTimer: 0,
```

Update mobTags.set to include:

```typescript
    hunger: Math.random() * 20,
    fatigue: Math.random() * 20,
    homeX: x,
    homeZ: z,
    territoryRadius: getTerritoryRadius(mobType),
    packId,
```

Import `getTerritoryRadius` from `../../gameplay/data/foodChain`.

- [ ] **Step 2: Commit**

---

## Chunk 2: Ecosystem System

### Task 5: Create ecosystem system

**Files:**

- Create: `src/gameplay/systems/ecosystemSystem.ts`

- [ ] **Step 1: Create the ecosystem tick system**

This system runs every 1 second (accumulates dt). It handles:

1. **Hunger tick**: For each mob, increment `hunger` by `getHungerRate(mob.mobType) / 60` (per-second rate). Clamp to 100.

2. **Fatigue tick**: Check `isNocturnal(mob.mobType)` vs current day/night. If in active period, increment fatigue by `1.5 / 60`. If in rest period or state === 'sleep', decrement by `5 / 60`. Clamp 0-100.

3. **Predator scan**: For each mob that `isPredator(mob.mobType)` and `hunger > 40`, find nearest entity whose mobType is in `PREY_MAP[mob.mobType]` within detection range. Set `ai.nearestPrey`.

4. **Prey scan**: For each mob that has predators (`PREDATOR_MAP[mob.mobType]`), find nearest predator entity within `detectionRange * PREY_DETECTION_MULTIPLIER`. Set `ai.nearestPredator`.

5. **Territory check**: For each wolf/bear, scan for same-species mobs with different `packId` within `territoryRadius`. Set `ai.territoryIntruder`.

6. **Symbiosis scan**: For idle/wander mobs matching SYMBIOSES entries, check if partner mob or block is nearby. Set `ai.symbiosisTarget` with details.

```typescript
import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { mobTags } from '../components/mobTag';
import { aiStates } from '../components/aiState';
import { getIsNight } from './spawnSystem';
import {
  PREY_MAP,
  PREDATOR_MAP,
  isPredator,
  getHungerRate,
  isNocturnal,
  SYMBIOSES,
  getTerritoryRadius,
} from '../data/foodChain';

const TICK_INTERVAL = 1.0;
let tickAccum = 0;

export function createEcosystemSystem(): System {
  return {
    name: 'ecosystem',
    update(dt: number): void {
      tickAccum += dt;
      if (tickAccum < TICK_INTERVAL) return;
      tickAccum = 0;
      const mobs = queryEntities([transforms, mobTags, aiStates]);
      tickHungerFatigue(mobs);
      scanPredatorPrey(mobs);
      scanTerritories(mobs);
      scanSymbiosis(mobs);
    },
  };
}

function tickHungerFatigue(mobs: number[]): void {
  const night = getIsNight();
  for (const e of mobs) {
    const mob = mobTags.get(e);
    const ai = aiStates.get(e);
    if (!mob || !ai) continue;
    // Hunger
    mob.hunger = Math.min(100, mob.hunger + getHungerRate(mob.mobType) / 60);
    // Fatigue
    const nocturnal = isNocturnal(mob.mobType);
    const inActivePeriod = nocturnal ? !night : night;
    if (ai.state === 'sleep') {
      mob.fatigue = Math.max(0, mob.fatigue - 5 / 60);
    } else if (inActivePeriod) {
      mob.fatigue = Math.min(100, mob.fatigue + 1.5 / 60);
    } else {
      mob.fatigue = Math.max(0, mob.fatigue - 2 / 60);
    }
  }
}

function hDist(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

function scanPredatorPrey(mobs: number[]): void {
  for (const e of mobs) {
    const mob = mobTags.get(e);
    const ai = aiStates.get(e);
    const tf = transforms.get(e);
    if (!mob || !ai || !tf) continue;
    // Clear previous scan results
    ai.nearestPrey = null;
    ai.nearestPredator = null;
    // Predator looking for prey
    const preyTypes = PREY_MAP[mob.mobType];
    if (preyTypes && mob.hunger > 40) {
      let bestDist = Infinity;
      for (const o of mobs) {
        if (o === e) continue;
        const om = mobTags.get(o);
        const ot = transforms.get(o);
        if (!om || !ot) continue;
        if (!preyTypes.includes(om.mobType)) continue;
        const d = hDist(tf, ot);
        if (d < mob.detectionRange && d < bestDist) {
          bestDist = d;
          ai.nearestPrey = o;
        }
      }
    }
    // Prey looking for predators
    const predTypes = PREDATOR_MAP[mob.mobType];
    if (predTypes) {
      let bestDist = Infinity;
      const predRange = mob.detectionRange * 1.5;
      for (const o of mobs) {
        if (o === e) continue;
        const om = mobTags.get(o);
        const ot = transforms.get(o);
        if (!om || !ot) continue;
        if (!predTypes.includes(om.mobType)) continue;
        const d = hDist(tf, ot);
        if (d < predRange && d < bestDist) {
          bestDist = d;
          ai.nearestPredator = o;
        }
      }
    }
  }
}

function scanTerritories(mobs: number[]): void {
  for (const e of mobs) {
    const mob = mobTags.get(e);
    const ai = aiStates.get(e);
    const tf = transforms.get(e);
    if (!mob || !ai || !tf) continue;
    ai.territoryIntruder = null;
    if (mob.mobType !== 'wolf' && mob.mobType !== 'bear') continue;
    for (const o of mobs) {
      if (o === e) continue;
      const om = mobTags.get(o);
      const ot = transforms.get(o);
      if (!om || !ot) continue;
      if (om.mobType !== mob.mobType) continue;
      if (om.packId === mob.packId) continue;
      const d = hDist({ x: mob.homeX, z: mob.homeZ }, ot);
      if (d < mob.territoryRadius) {
        ai.territoryIntruder = o;
        break;
      }
    }
  }
}

function scanSymbiosis(mobs: number[]): void {
  for (const e of mobs) {
    const mob = mobTags.get(e);
    const ai = aiStates.get(e);
    const tf = transforms.get(e);
    if (!mob || !ai || !tf) continue;
    ai.symbiosisTarget = null;
    if (ai.state !== 'idle' && ai.state !== 'wander') continue;
    for (const sym of SYMBIOSES) {
      if (sym.mobA !== mob.mobType) continue;
      if (sym.targetType === 'mob' && sym.targetMob) {
        for (const o of mobs) {
          if (o === e) continue;
          const om = mobTags.get(o);
          const ot = transforms.get(o);
          if (!om || !ot || om.mobType !== sym.targetMob) continue;
          if (hDist(tf, ot) < 12) {
            ai.symbiosisTarget = { type: sym.behavior, entity: o, block: null };
            break;
          }
        }
      }
      // Block-based symbiosis (bee flowers, frog water) — check nearby blocks
      // Simplified: use a random nearby position as target
      if (sym.targetType === 'block' && !ai.symbiosisTarget) {
        ai.symbiosisTarget = {
          type: sym.behavior,
          entity: null,
          block: {
            x: tf.x + (Math.random() - 0.5) * 8,
            y: tf.y,
            z: tf.z + (Math.random() - 0.5) * 8,
          },
        };
      }
      if (ai.symbiosisTarget) break;
    }
  }
}
```

- [ ] **Step 2: Register ecosystem system in registerSystems.ts**

Add import and registration call after the AI system, before combat:

```typescript
import { createEcosystemSystem } from './systems/ecosystemSystem';
// ...
w.registerSystem(createEcosystemSystem());
```

- [ ] **Step 3: Commit**

---

## Chunk 3: AI System Refactor — Priority-Based Transitions

### Task 6: Refactor aiSystem.ts with need priorities and smooth rotation

**Files:**

- Modify: `src/gameplay/systems/aiSystem.ts`

- [ ] **Step 1: Replace updateTransitions with evaluateNeeds priority system**

The new function checks needs in priority order and only transitions to a higher-priority state:

```typescript
const NEED_PRIORITY: Record<string, number> = {
  flee: 100,
  attack: 90,
  retaliate: 90,
  chase: 85,
  teleport: 85,
  sleep: 70,
  hunt: 60,
  eat: 60,
  return_home: 50,
  guard_territory: 50,
  socialize: 30,
  symbiosis: 30,
  perch: 30,
  hop: 20,
  defend: 20,
  wander: 10,
  idle: 0,
};

function currentPriority(state: AiStateName): number {
  return NEED_PRIORITY[state] ?? 0;
}
```

The `evaluateNeeds` function:

1. If `ai.nearestPredator !== null` → flee (priority 100)
2. If mob is retaliating → retaliate/attack
3. If `fatigue > 80` and not in combat → sleep
4. If `hunger > 60` → predators: hunt (using nearestPrey), passives: eat
5. If distance from home > territoryRadius \* 1.5 → return_home
6. If `territoryIntruder !== null` → guard_territory
7. If `symbiosisTarget !== null` and 15% random check → symbiosis
8. If nearby same-species and 15% random → socialize
9. For birds/frogs with low needs → perch (random chance)
10. Default: wander/idle

Only transition if new state has higher priority than current.

- [ ] **Step 2: Add smooth body rotation**

In `updateMobAI`, after `execBehavior`, add body rotation lerp:

```typescript
// Smooth body rotation
const delta = ((ai.targetRy - tf.ry + Math.PI) % (Math.PI * 2)) - Math.PI;
tf.ry += delta * Math.min(6 * dt, 1);
```

- [ ] **Step 3: Add lookTarget computation**

New function `updateLookTarget` called each frame:

```typescript
function updateLookTarget(ai, mob, tf, allMobs): void {
  // Priority: predator > prey > social > random
  if (ai.nearestPredator !== null) {
    const pt = transforms.get(ai.nearestPredator);
    if (pt) {
      ai.lookTarget = { x: pt.x, z: pt.z };
      return;
    }
  }
  if (ai.nearestPrey !== null && (ai.state === 'hunt' || ai.state === 'chase')) {
    const pt = transforms.get(ai.nearestPrey);
    if (pt) {
      ai.lookTarget = { x: pt.x, z: pt.z };
      return;
    }
  }
  if (ai.state === 'socialize' && ai.targetEntity !== null) {
    const pt = transforms.get(ai.targetEntity);
    if (pt) {
      ai.lookTarget = { x: pt.x, z: pt.z };
      return;
    }
  }
  // Random look-around (existing headYaw logic)
  ai.lookTimer -= 0.016;
  if (ai.lookTimer <= 0) {
    ai.lookTimer = 2 + Math.random() * 4;
    ai.lookTarget = null; // triggers random head movement in render
    ai.headYaw = (Math.random() - 0.5) * 1.2;
  }
}
```

- [ ] **Step 4: Update execBehavior switch with all new states**

Add cases: `sleep`, `eat`, `hunt`, `return_home`, `guard_territory`, `socialize`, `perch`, `symbiosis`.

- [ ] **Step 5: Apply fatigue/hunger effects on detection and speed**

In `effDetection`: if fatigue > 90, divide range by 2.
In movement behaviors: if fatigue > 60, multiply speed by 0.8.
In predator detection for hunt: if hunger > 60, multiply range by 1.3.

- [ ] **Step 6: Commit**

---

## Chunk 4: New AI Behaviors

### Task 7: Add new behavior functions to aiBehaviors.ts

**Files:**

- Modify: `src/gameplay/systems/aiBehaviors.ts`

- [ ] **Step 1: Change all movement functions to set targetRy instead of tf.ry**

Replace every `tf.ry = Math.atan2(-vel.dx, -vel.dz)` with `ai.targetRy = Math.atan2(-vel.dx, -vel.dz)`.

This affects: `doWander`, `steerToward`, `doFlee`, `doHop`, `doDefend`, `doAttack`.

The `ai` parameter type needs to include `targetRy: number` — update the AiTimer type alias:

```typescript
type AiTimer = {
  state: AiStateName;
  timer: number;
  wanderChangeTimer: number;
  target: number;
  targetRy: number;
};
```

- [ ] **Step 2: Add doSleep behavior**

```typescript
export function doSleep(ai: AiTimer, vel: { dx: number; dz: number }, mob: MobTag): void {
  vel.dx = 0;
  vel.dz = 0;
  // Wake up if fatigue drops below 20
  if (mob.fatigue < 20) {
    enterIdle(ai);
  }
}
```

- [ ] **Step 3: Add doEat behavior**

```typescript
export function doEat(ai: AiTimer, vel: { dx: number; dz: number }, mob: MobTag): void {
  vel.dx = 0;
  vel.dz = 0;
  ai.timer -= 0.016;
  if (ai.timer <= 0) {
    mob.hunger = Math.max(0, mob.hunger - 30);
    enterIdle(ai);
  }
}
```

- [ ] **Step 4: Add doHunt behavior with hunt styles**

```typescript
export function doHunt(
  ai: AiTimer & { nearestPrey: number | null; targetRy: number },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
): void {
  if (ai.nearestPrey === null) {
    enterIdle(ai);
    return;
  }
  const pt = transforms.get(ai.nearestPrey);
  if (!pt) {
    ai.nearestPrey = null;
    enterIdle(ai);
    return;
  }
  const dist = hDist(tf, pt);
  if (dist < 2.0) {
    ai.state = 'attack';
    ai.targetEntity = ai.nearestPrey;
    return;
  }
  const huntStyle = HUNT_STYLES[mob.mobType] ?? 'standard';
  let angle = Math.atan2(pt.z - tf.z, pt.x - tf.x);
  if (huntStyle === 'stealth') {
    // Slow approach, sprint when close
    const speed = dist < 4 ? mob.moveSpeed * 1.5 : mob.moveSpeed * 0.3;
    angle = findSafeAngle(tf, angle);
    vel.dx = Math.cos(angle) * speed;
    vel.dz = Math.sin(angle) * speed;
  } else if (huntStyle === 'pack') {
    // Flanking: offset angle by ±45° when far, reduce when close
    const flankOffset = dist > 4 ? (Math.PI / 4) * (entity % 2 === 0 ? 1 : -1) : 0;
    angle += flankOffset;
    angle = findSafeAngle(tf, angle);
    vel.dx = Math.cos(angle) * mob.moveSpeed;
    vel.dz = Math.sin(angle) * mob.moveSpeed;
    // Alert nearby wolves
    alertPack(entity);
  } else if (huntStyle === 'ambush') {
    // Stay still until prey is very close
    if (dist > 2.5) {
      vel.dx = 0;
      vel.dz = 0;
    } else {
      angle = findSafeAngle(tf, angle);
      vel.dx = Math.cos(angle) * mob.moveSpeed * 1.5;
      vel.dz = Math.sin(angle) * mob.moveSpeed * 1.5;
    }
  } else {
    // charge / standard
    angle = findSafeAngle(tf, angle);
    vel.dx = Math.cos(angle) * mob.moveSpeed;
    vel.dz = Math.sin(angle) * mob.moveSpeed;
  }
  ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
}
```

Import `HUNT_STYLES` from `../data/foodChain`.

- [ ] **Step 5: Add doReturnHome behavior**

```typescript
export function doReturnHome(
  ai: AiTimer & { targetRy: number },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  const dx = mob.homeX - tf.x,
    dz = mob.homeZ - tf.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  if (dist < mob.territoryRadius * 0.5) {
    enterIdle(ai);
    return;
  }
  let angle = Math.atan2(dz, dx);
  angle = findSafeAngle(tf, angle);
  vel.dx = Math.cos(angle) * mob.moveSpeed * 0.6;
  vel.dz = Math.sin(angle) * mob.moveSpeed * 0.6;
  ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
}
```

- [ ] **Step 6: Add doGuardTerritory behavior**

```typescript
export function doGuardTerritory(
  ai: AiTimer & { territoryIntruder: number | null; targetRy: number },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  if (ai.territoryIntruder === null) {
    enterIdle(ai);
    return;
  }
  const it = transforms.get(ai.territoryIntruder);
  if (!it) {
    ai.territoryIntruder = null;
    enterIdle(ai);
    return;
  }
  const dist = hDist(tf, it);
  if (dist < 2.0) {
    ai.state = 'attack';
    ai.targetEntity = ai.territoryIntruder;
    return;
  }
  steerToward(tf, vel, it, mob.moveSpeed * 1.2);
  ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
}
```

- [ ] **Step 7: Add doSocialize, doPerch, doSymbiosis behaviors**

```typescript
export function doSocialize(
  ai: AiTimer & { targetEntity: number | null; targetRy: number },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.targetEntity !== null) {
    const ot = transforms.get(ai.targetEntity);
    if (ot) ai.targetRy = Math.atan2(-(ot.x - tf.x), -(ot.z - tf.z));
  }
  ai.timer -= 0.016;
  if (ai.timer <= 0) enterIdle(ai);
}

export function doPerch(ai: AiTimer, vel: { dx: number; dz: number }): void {
  vel.dx = 0;
  vel.dz = 0;
  ai.timer -= 0.016;
  if (ai.timer <= 0) enterIdle(ai);
}

export function doSymbiosis(
  ai: AiTimer & { symbiosisTarget: any; symbiosisTimer: number; targetRy: number },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  ai.symbiosisTimer -= 0.016;
  if (ai.symbiosisTimer <= 0 || !ai.symbiosisTarget) {
    ai.symbiosisTarget = null;
    enterIdle(ai);
    return;
  }
  const target = ai.symbiosisTarget;
  if (target.type === 'ride' && target.entity !== null) {
    // Follow the partner mob position
    const pt = transforms.get(target.entity);
    if (pt) {
      tf.x = pt.x;
      tf.z = pt.z;
      tf.y = pt.y + 1.0; // sit on top
      vel.dx = 0;
      vel.dz = 0;
    }
  } else if (target.type === 'pollinate' && target.block) {
    // Orbit around target block
    const angle = (Date.now() / 1000) * 2;
    const tx = target.block.x + Math.cos(angle) * 1.5;
    const tz = target.block.z + Math.sin(angle) * 1.5;
    steerToward(tf, vel, { x: tx, z: tz }, mob.moveSpeed * 0.5);
    ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
  } else if (target.type === 'school' && target.entity !== null) {
    // Align with nearest fish direction
    const pt = transforms.get(target.entity);
    if (pt) {
      steerToward(tf, vel, pt, mob.moveSpeed * 0.8);
      ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
    }
  } else {
    // Aquatic / default
    vel.dx = 0;
    vel.dz = 0;
  }
}
```

- [ ] **Step 8: Improve doFlee with scored directions**

Replace the simple opposite-direction flee with scored flee:

```typescript
export function doFlee(
  ai: AiTimer & { targetRy: number },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
): void {
  if (!pp || dist < 0.001) return;
  const fm = mob.personality === 'timid' ? 1.3 : 1.0;
  // Score 8 candidate directions
  const threatAngle = Math.atan2(pp.z - tf.z, pp.x - tf.x);
  const homeAngle = Math.atan2(mob.homeZ - tf.z, mob.homeX - tf.x);
  let bestAngle = threatAngle + Math.PI;
  let bestScore = -Infinity;
  for (let i = 0; i < 8; i++) {
    const candidate = (i * Math.PI) / 4;
    // Score: how far from threat + bonus for home direction + penalty for cliffs
    const awayFromThreat = Math.cos(candidate - threatAngle - Math.PI);
    const towardHome = Math.cos(candidate - homeAngle) * 0.5;
    const safe = !hasCliffAhead(tf, candidate) && !hasBlockAhead(tf, candidate) ? 1 : -2;
    const score = awayFromThreat + towardHome + safe;
    if (score > bestScore) {
      bestScore = score;
      bestAngle = candidate;
    }
  }
  vel.dx = Math.cos(bestAngle) * mob.moveSpeed * 1.3 * fm;
  vel.dz = Math.sin(bestAngle) * mob.moveSpeed * 1.3 * fm;
  ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
}
```

Note: `hasCliffAhead` and `hasBlockAhead` need to be accessible. They're already defined in this file.

- [ ] **Step 9: Improve obstacle avoidance with side memory**

Update `findSafeAngle` to use `avoidSide` from AiState:

```typescript
function findSafeAngleWithMemory(
  tf: Pos,
  preferred: number,
  ai: { avoidSide: 'left' | 'right' | null; avoidTimer: number },
  dt: number,
): number {
  if (ai.avoidTimer > 0) ai.avoidTimer -= dt;
  if (!hasCliffAhead(tf, preferred) && !hasBlockAhead(tf, preferred)) {
    if (ai.avoidTimer <= 0) ai.avoidSide = null;
    return preferred;
  }
  // Remember which side we chose
  if (!ai.avoidSide) ai.avoidSide = Math.random() < 0.5 ? 'left' : 'right';
  ai.avoidTimer = 1.5;
  const dir = ai.avoidSide === 'left' ? 1 : -1;
  for (let i = 1; i <= 4; i++) {
    const a = preferred + (dir * (i * Math.PI)) / 4;
    if (!hasCliffAhead(tf, a) && !hasBlockAhead(tf, a)) return a;
  }
  // Fallback: try other side
  for (let i = 1; i <= 4; i++) {
    const a = preferred - (dir * (i * Math.PI)) / 4;
    if (!hasCliffAhead(tf, a) && !hasBlockAhead(tf, a)) return a;
  }
  return preferred + Math.PI;
}
```

Behaviors that call `findSafeAngle` should be updated to call `findSafeAngleWithMemory` passing the ai object.

- [ ] **Step 10: Commit**

---

## Chunk 5: Render System — Head Rotation + State Animations

### Task 8: Update mobRenderSystem with independent head rotation and state animations

**Files:**

- Modify: `src/render/systems/mobRenderSystem.ts`

- [ ] **Step 1: Rewrite animateHead to apply yaw + pitch with lerp**

```typescript
function animateHead(
  group: THREE.Group,
  entity: Entity,
  mobType: MobType,
  playerPos: THREE.Vector3 | null,
  dt: number,
): void {
  const head = group.getObjectByName('head');
  if (!head) return;
  const ai = aiStates.get(entity);
  const vel = velocities.get(entity);
  const speed = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;

  // Walk bob
  const bobPhase = (group.userData.walkPhase ?? 0) * 1.2;
  const bob = speed > 0.1 ? Math.sin(bobPhase) * 0.06 : 0;

  // Compute target yaw and pitch
  let targetYaw = ai ? ai.headYaw : 0;
  let targetPitch = bob;

  if (ai && ai.lookTarget) {
    // Compute yaw toward lookTarget relative to body rotation
    const dx = ai.lookTarget.x - group.position.x;
    const dz = ai.lookTarget.z - group.position.z;
    const worldAngle = Math.atan2(-dx, -dz);
    let relativeYaw = worldAngle - group.rotation.y;
    // Normalize to [-π, π]
    relativeYaw = ((relativeYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    targetYaw = THREE.MathUtils.clamp(relativeYaw, -Math.PI / 2, Math.PI / 2);
  } else if (playerPos) {
    // Fallback: look at player when nearby
    const dx = playerPos.x - group.position.x;
    const dz = playerPos.z - group.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < HEAD_LOOK_RANGE && dist > 0.5) {
      const worldAngle = Math.atan2(-dx, -dz);
      let relativeYaw = worldAngle - group.rotation.y;
      relativeYaw = ((relativeYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      targetYaw = THREE.MathUtils.clamp(relativeYaw, -Math.PI / 2, Math.PI / 2);
      const dy = playerPos.y - (group.position.y + head.position.y);
      const pitch = Math.atan2(-dy, dist);
      targetPitch += THREE.MathUtils.clamp(pitch, -0.4, 0.4) * 0.3;
    }
  }

  if (ai) targetPitch += ai.headPitch;

  // Smooth lerp
  const lerpSpeed = 8 * dt;
  const currentYaw = head.rotation.y ?? 0;
  const currentPitch = head.rotation.x ?? 0;
  const yawDelta = ((targetYaw - currentYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
  head.rotation.y = currentYaw + yawDelta * Math.min(lerpSpeed, 1);
  head.rotation.x = currentPitch + (targetPitch - currentPitch) * Math.min(lerpSpeed, 1);
}
```

Import `aiStates` from the gameplay components.

- [ ] **Step 2: Add sleep animation**

In the main update loop, after setting position/rotation, check for sleep state:

```typescript
// Sleep animation
if (ai && ai.state === 'sleep') {
  group.scale.y = 0.6; // lie down
  // Close eyes by scaling eye meshes
  group.traverse((obj) => {
    if (obj.name === 'eyeL' || obj.name === 'eyeR') {
      obj.scale.y = 0.1;
    }
  });
} else {
  group.scale.y = 1.0;
  group.traverse((obj) => {
    if (obj.name === 'eyeL' || obj.name === 'eyeR') {
      obj.scale.y = 1.0;
    }
  });
}
```

Note: eyes won't have names yet in current meshes. This provides the hook — eye naming can be added to mesh builders later. For now, the scale.y on the group gives the lying-down visual.

- [ ] **Step 3: Add eat animation (head pitch down)**

```typescript
if (ai && ai.state === 'eat') {
  const head = group.getObjectByName('head');
  if (head) head.rotation.x = -0.5 + Math.sin(state.time * 8) * 0.1; // nibble
}
```

- [ ] **Step 4: Add perch animation (hide legs)**

```typescript
if (ai && ai.state === 'perch') {
  // Hide legs for perched birds/frogs
  for (const name of ['legL', 'legR', 'legFL', 'legFR', 'legBL', 'legBR']) {
    const leg = group.getObjectByName(name);
    if (leg) leg.visible = false;
  }
} else {
  for (const name of ['legL', 'legR', 'legFL', 'legFR', 'legBL', 'legBR']) {
    const leg = group.getObjectByName(name);
    if (leg) leg.visible = true;
  }
}
```

- [ ] **Step 5: Add guard territory head scanning**

When in guard_territory state, override head yaw with rapid scanning:

```typescript
if (ai && ai.state === 'guard_territory') {
  // Fast head scanning
  const scanPhase = state.time * 3;
  const head = group.getObjectByName('head');
  if (head) head.rotation.y = Math.sin(scanPhase) * 0.8;
}
```

- [ ] **Step 6: Commit**

---

## Chunk 6: Combat Integration + Registration

### Task 9: Update combat system for predator kills

**Files:**

- Modify: `src/gameplay/systems/combatSystem.ts`

- [ ] **Step 1: Handle predator-kills-prey**

In `applyDamage`, when a mob dies, check if the attacker (entity that dealt damage) is a predator hunting this mob. This requires knowing who attacked. We can check the `hunt` state:

After the death check in `applyDamage`, before despawn, check all mobs for one in `hunt` state targeting this entity:

```typescript
if (hp.current <= 0) {
  // Check if a predator killed this mob
  for (const [hunterId, hunterAi] of aiStates.entries()) {
    if (hunterAi.state === 'hunt' && hunterAi.nearestPrey === entity) {
      const hunterMob = mobTags.get(hunterId);
      if (hunterMob) {
        hunterMob.hunger = Math.max(0, hunterMob.hunger - 40);
        hunterAi.state = 'eat';
        hunterAi.timer = 3;
        hunterAi.nearestPrey = null;
      }
    }
  }
  bus.emit('EntityDied', { entity });
  world.despawn(entity);
  cleanupComponents(entity);
}
```

- [ ] **Step 2: Commit**

### Task 10: Final integration — register system, verify compilation

**Files:**

- Modify: `src/gameplay/registerSystems.ts`

- [ ] **Step 1: Register ecosystem system**

Add import and register call in the correct order (after AI, before combat).

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Fix any type errors**

- [ ] **Step 4: Test in browser**

Run: `npm run dev`

Visual verification:

- Mobs turn their heads independently from body
- Body rotation is smooth (no snapping)
- Wolves chase sheep when hungry
- Foxes sneak toward chickens
- Mobs sleep at night (diurnal) or day (nocturnal)
- Mobs return to their spawn area when wandering too far
- Birds sit on cows periodically
- Bees orbit near their position
- Fish swim in loose groups
- Predators eat after killing prey
- Prey flee toward home when chased
- Mobs look at each other during socializing

- [ ] **Step 5: Commit**
