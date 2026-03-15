# Advanced Mob AI — Design Spec

## Overview

Overhaul mob AI with independent head rotation, a needs-based decision system (hunger/fatigue), a predator-prey food chain with symbiotic relationships, defended territories, and intelligent movement with smooth body rotation.

---

## 1. Independent Head Rotation

### New AiState fields

- `headPitch: number` — vertical head angle, range [-0.5, 0.5] rad
- `lookTarget: { x: number; z: number } | null` — world-space point of interest the head aims at
- `targetRy: number` — desired body rotation, body lerps toward this

### Head behavior

- When `lookTarget` is set: compute yaw = angle from mob to target minus body ry, clamped to [-π/2, π/2]. Compute pitch from Y difference.
- When `lookTarget` is null: random yaw every 2-5 seconds, range [-0.6, 0.6].
- Head rotation applied with smooth lerp: `current = lerp(current, target, 8 * dt)`.
- Head yaw is **relative to body** — rendered as `head.rotation.y = headYaw`.

### Look target sources (priority order)

1. **Threat** — predator or player within detection range
2. **Prey** — when hunting, fixate on target
3. **Social** — nearby mob of same species (during socialize)
4. **Curiosity** — random points of interest, other passing mobs
5. **None** — random idle look-around

### Body rotation

- All movement functions set `ai.targetRy` instead of `tf.ry` directly.
- Each frame: `tf.ry = lerpAngle(tf.ry, ai.targetRy, 6 * dt)`.
- `lerpAngle` handles wrapping around ±π correctly.
- Result: mob turns head first, body follows smoothly.

### Render changes (mobRenderSystem.ts)

- `animateHead()` applies both `head.rotation.y = headYaw` and `head.rotation.x = headPitch` with lerp.
- Access `aiStates.get(entity)` to read headYaw/headPitch values.
- Body rotation lerp happens in the main update loop before setting `group.rotation.y`.

---

## 2. Needs-Based Decision System

### New fields on MobTag

| Field             | Type   | Default  | Description                                                                  |
| ----------------- | ------ | -------- | ---------------------------------------------------------------------------- |
| `hunger`          | number | 0        | 0-100, increases over time. Rate: ~1/min passives, ~2/min predators          |
| `fatigue`         | number | 0        | 0-100, increases during active period (day for diurnal, night for nocturnal) |
| `homeX`           | number | spawn X  | Territory center X                                                           |
| `homeZ`           | number | spawn Z  | Territory center Z                                                           |
| `territoryRadius` | number | 20 or 30 | 20 for passives, 30 for predators                                            |

### Nocturnal vs Diurnal

- **Nocturnal**: zombie, skeleton, spider, ghost, bat, enderman — fatigue rises during day
- **Diurnal**: all others — fatigue rises during night
- Fatigue rate: ~1.5/min during active period, resets slowly during rest period or sleep state

### New AI States

| State             | Description                                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `sleep`           | Mob lies down. Detection range ÷4. Wakes if damaged or entity within 3 blocks. Reduces fatigue by ~5/min. |
| `eat`             | Mob eats. Stationary, head pitch down. Reduces hunger by 30 over 3 seconds.                               |
| `hunt`            | Predator actively chasing a prey mob (targetEntity). Uses flanking approach.                              |
| `return_home`     | Navigate back toward homeX/homeZ. Triggers when distance > territoryRadius \* 1.5.                        |
| `guard_territory` | Predator patrols territory perimeter. Head scans frequently. Chases same-species intruders.               |
| `socialize`       | Face nearby same-species mob. Both look at each other. Duration 3-6 seconds.                              |
| `perch`           | Bird/frog sits still on surface. Legs hidden. Panoramic head scan.                                        |
| `symbiosis`       | Special interaction (bird on cow, bee near flower, etc).                                                  |

### Need Priority System

Each frame, the AI evaluates needs in priority order and transitions if a higher-priority need triggers:

1. **Survival** (highest) — flee from predator/player within detection range
2. **Combat** — retaliate if attacked (existing behavior)
3. **Sleep** — fatigue > 80 → enter `sleep`
4. **Hunger** — hunger > 60 → predators: `hunt`, passives: `eat` (find nearest food source)
5. **Territory** — distance from home > territoryRadius \* 1.5 → `return_home`. Same-species intruder in territory (predators only) → `guard_territory`
6. **Social** — 15% chance per evaluation when idle, nearby same-species mob → `socialize`. Symbiosis partner nearby → `symbiosis`.
7. **Exploration** (lowest) — `idle`/`wander` (existing default)

The system runs a priority check every 0.5 seconds (not every frame) for performance. Current state is only interrupted by a **higher** priority need.

### Hunger effects

- hunger > 60: predators hunt more aggressively (detection range × 1.3)
- hunger > 80: predators attack prey they'd normally ignore (desperation)
- hunger < 20: predators are docile, won't chase unless provoked
- Passive mobs: hunger > 60 → enter `eat` state at current position (grazing)

### Fatigue effects

- fatigue > 60: movement speed × 0.8
- fatigue > 80: enter `sleep` state
- fatigue > 90: detection range ÷ 2
- During sleep: fatigue decreases at ~5/min

---

## 3. Predator-Prey Food Chain

### Predator → Prey relationships

| Predator | Prey                   | Hunt style                                                                                              |
| -------- | ---------------------- | ------------------------------------------------------------------------------------------------------- |
| Wolf     | Sheep, Rabbit, Chicken | Pack hunt — alerts nearby wolves. Flanking approach (±45° offset).                                      |
| Bear     | Fish, Rabbit           | Waits near water for fish. Direct charge for land prey.                                                 |
| Fox      | Chicken, Rabbit, Frog  | Stealth approach — slows to 30% speed within 8 blocks, then sprint burst at 150% speed within 4 blocks. |
| Snake    | Frog, Rabbit           | Ambush — stays still (`idle` visually), strikes when prey within 2 blocks.                              |
| Spider   | Bee, Bird              | Night only. Standard chase.                                                                             |

### Hunt mechanics

- Predators only hunt when `hunger > 40`.
- Hunt target selection: nearest valid prey within detection range.
- When prey is killed by predator: predator enters `eat` state, hunger -= 40.
- Prey awareness: prey mobs have a `predatorDetectionRange` equal to 1.5× their normal detection range for their predator species. A sheep sees a wolf at 12 blocks but a player at 8.
- Prey that sees its predator immediately enters `flee`, prioritizing direction toward home.

### Predator kill mechanics

- When predator is in `hunt` state and within 2 blocks of prey: deal attackDamage to prey each attack cycle (reusing existing combat cooldown system).
- Prey mob dies through normal HP system.
- On prey death: predator's `hunger` reduced by 40, predator enters `eat` state for 3 seconds.

---

## 4. Symbiotic Relationships

| Relation    | Mob A | Mob B / Block                             | Behavior                                                                                                                                                        |
| ----------- | ----- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Riding      | Bird  | Cow                                       | Bird positions on cow's back (cow.position.y + cow.height). Bird looks around independently. Cow ignores. Duration 10-20s, then bird flies off.                 |
| Pollination | Bee   | Flower blocks (yellow_flower, red_flower) | Bee navigates to nearest flower block within 16 blocks. Circles around it (orbit path). Duration 5-8s. Reduces bee hunger by 10.                                |
| Aquatic     | Frog  | Water blocks                              | Frog prefers positions within 8 blocks of water. Periodically jumps into water (hop toward water, swim briefly). Eats flies (visual animation, reduces hunger). |
| Schooling   | Fish  | Other Fish                                | Fish align direction with nearest same-species fish within 4 blocks. Swim in loose formation.                                                                   |

### Implementation

- `symbiosis` state stores a `symbiosisPartner: number | null` (entity ID) or `symbiosisBlock: { x, y, z } | null` (block position).
- The AI system checks for symbiosis opportunities during the social priority check (priority 6).
- Symbiosis ends after duration expires or partner moves too far / dies.

---

## 5. Territory System

### Territory assignment

- `homeX` and `homeZ` set to spawn position when mob is created.
- `territoryRadius`: 20 blocks for passives, 30 for wolves/bears, 25 for foxes.

### Return home

- Triggers when mob is > `territoryRadius * 1.5` from home.
- Uses `steerToward(home)` with existing pathfinding.
- Priority 5 — lower than survival/sleep/hunger but higher than social.

### Territory defense (predators only)

- Wolves and bears enter `guard_territory` when another wolf/bear (not in their "pack") enters their territory.
- Pack = mobs spawned in the same `spawnGroup` call. Store a `packId: number` on MobTag (incrementing counter per spawn group).
- Guard behavior: chase intruder, attack if within range. Intruder flees when damaged.
- Head frequently scans (lookTarget changes every 1-2s in guard state, wide yaw range).

---

## 6. Intelligent Movement

### Smooth body rotation

- All behavior functions set `ai.targetRy` instead of `tf.ry`.
- Main AI update applies: `tf.ry = lerpAngle(tf.ry, ai.targetRy, 6 * dt)`.
- `lerpAngle(a, b, t)`: handles angle wrapping. `delta = ((b - a + π) % 2π) - π; return a + delta * min(t, 1)`.

### Improved obstacle avoidance

- Current: test 8 directions, pick first safe one.
- New: when obstacle detected, remember which side (left/right) was chosen. Continue along that side for 1-2 seconds (`avoidSide: 'left' | 'right' | null`, `avoidTimer: number` on AiState).
- Result: mobs walk along walls instead of bouncing off them.

### Predator flanking

- In `hunt` state, wolves and foxes add a lateral offset to their approach angle.
- Offset: ±45° (random per hunt), gradually reducing to 0° as they close within 4 blocks.
- Creates a curved approach path instead of beeline.

### Intelligent fleeing

- Instead of `angle = opposite_of_threat`:
  1. Compute 8 candidate directions (45° apart)
  2. Score each: distance_gain × safety_score (no cliff, no wall, biased toward home direction)
  3. Pick highest-scoring direction
- Prey prefer fleeing toward their home position (bonus 1.5× weight for home direction).

---

## 7. New Ecosystem System

### New file: `src/gameplay/systems/ecosystemSystem.ts`

Runs once per second (not every frame) for performance. Handles:

1. **Hunger tick**: increment hunger for all mobs based on type
2. **Fatigue tick**: increment/decrement based on time of day and mob's diurnal/nocturnal nature
3. **Predator scan**: for each predator with hunger > 40, find nearest valid prey
4. **Symbiosis scan**: find symbiosis opportunities for idle mobs
5. **Territory check**: detect intruders in predator territories

This system sets flags/targets that the main AI system reads during its priority evaluation. It does NOT change AI states directly — it provides information that the priority system uses.

### Output fields (stored on AiState or MobTag)

- `nearestPrey: number | null` — entity ID of nearest valid prey (set by ecosystem scan)
- `nearestPredator: number | null` — entity ID of nearest predator that hunts this mob
- `territoryIntruder: number | null` — entity ID of same-species intruder in territory
- `symbiosisOpportunity: { type: string; target: number | { x: number; y: number; z: number } } | null`

---

## 8. Files to Modify/Create

### Modify

- `src/gameplay/components/aiState.ts` — Add: headPitch, lookTarget, targetRy, avoidSide, avoidTimer, nearestPrey, nearestPredator, territoryIntruder, symbiosisOpportunity
- `src/gameplay/components/mobTag.ts` — Add: hunger, fatigue, homeX, homeZ, territoryRadius, packId
- `src/gameplay/systems/aiSystem.ts` — Refactor transitions into need-priority system, add body rotation lerp, add lookTarget computation
- `src/gameplay/systems/aiBehaviors.ts` — Add: doSleep, doEat, doHunt, doReturnHome, doGuardTerritory, doSocialize, doPerch, doSymbiosis. Modify all movement functions to set targetRy instead of tf.ry. Improve flee scoring.
- `src/gameplay/systems/spawnSystem.ts` — Set homeX/homeZ/territoryRadius/packId on spawn
- `src/gameplay/systems/combatSystem.ts` — Handle predator-kills-prey (hunger reduction, eat transition)
- `src/render/systems/mobRenderSystem.ts` — Apply head yaw+pitch from aiState, body rotation lerp, sleep/eat/perch animations

### Create

- `src/gameplay/systems/ecosystemSystem.ts` — Hunger/fatigue ticks, predator-prey scanning, territory checks, symbiosis detection
- `src/gameplay/data/foodChain.ts` — Predator-prey tables, symbiosis definitions, nocturnal/diurnal sets, prey detection multipliers

### Not In Scope

- Mob reproduction / breeding
- Actual block interactions (eating grass blocks, etc.)
- Sound effects for new behaviors
- Visual indicators (hunger/fatigue bars above mobs)
