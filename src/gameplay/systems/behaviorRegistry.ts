/**
 * Behavior dispatch registry — extracted from the switch monolith in
 * aiSystem.execBehavior in Phase 2.12.
 *
 * Adapter functions wrap each `do*` behavior so they all conform to a
 * single (ctx) => void signature. Adding a new state is now a one-line
 * `BEHAVIORS.set('newState', (ctx) => doNewState(...))` instead of a new
 * switch case (which forced you to touch a 70-line function and risk
 * breaking the existing dispatch).
 *
 * @author Tomi-Tom
 */

import type { AiStateName, AiState } from '../components/aiState';
import type { MobTag } from '../components/mobTag';
import {
  doIdle,
  doWander,
  doChase,
  doAttack,
  doFlee,
  doCurious,
  doHop,
  doTeleport,
  doDefend,
  doSleep,
  doEat,
  doHunt,
  doReturnHome,
  doGuardTerritory,
  doSocialize,
  doPerch,
  doSymbiosis,
} from './aiBehaviors';
import { doVillagerWork, doGoHomeVillager, doVillagerTrade, doVillagerBreed } from './villagerAI';

type Pos = { x: number; y: number; z: number };
type Vel = { dx: number; dy: number; dz: number };

/** Bag of params any behavior might need. Behaviors only read what's
 *  relevant — type-narrowing is handled inside each adapter. */
export interface BehaviorContext {
  ai: AiState;
  mob: MobTag;
  tf: Pos & { ry: number };
  vel: Vel;
  pp: Pos | null;
  dist: number;
  entity: number;
  dt: number;
}

type BehaviorFn = (ctx: BehaviorContext) => void;

const BEHAVIORS = new Map<AiStateName, BehaviorFn>([
  ['idle', (c) => doIdle(c.ai, c.vel, c.mob)],
  ['wander', (c) => doWander(c.ai, c.tf, c.vel, c.mob, c.entity, c.dt)],
  ['chase', (c) => doChase(c.tf, c.vel, c.mob, c.pp, c.dist, c.ai)],
  // 'retaliate' and 'chase' use the same behavior in the original switch.
  ['retaliate', (c) => doChase(c.tf, c.vel, c.mob, c.pp, c.dist, c.ai)],
  ['attack', (c) => doAttack(c.ai, c.tf, c.vel, c.pp, c.dist)],
  ['flee', (c) => doFlee(c.ai, c.tf, c.vel, c.mob, c.pp, c.dist)],
  ['curious', (c) => doCurious(c.tf, c.vel, c.mob, c.pp, c.dist, c.ai)],
  ['hop', (c) => doHop(c.ai, c.tf, c.vel, c.mob)],
  ['teleport', (c) => doTeleport(c.ai, c.tf)],
  ['defend', (c) => doDefend(c.ai, c.tf, c.vel, c.mob, c.entity)],
  ['sleep', (c) => doSleep(c.ai, c.vel, c.mob)],
  ['eat', (c) => doEat(c.ai, c.vel, c.mob, c.dt)],
  ['hunt', (c) => doHunt(c.ai, c.tf, c.vel, c.mob, c.entity, c.dt)],
  ['return_home', (c) => doReturnHome(c.ai, c.tf, c.vel, c.mob)],
  ['guard_territory', (c) => doGuardTerritory(c.ai, c.tf, c.vel, c.mob)],
  ['socialize', (c) => doSocialize(c.ai, c.tf, c.vel)],
  ['perch', (c) => doPerch(c.ai, c.vel)],
  ['symbiosis', (c) => doSymbiosis(c.ai, c.tf, c.vel, c.dt)],
  ['work', (c) => doVillagerWork(c.entity, c.dt)],
  ['go_home', (c) => doGoHomeVillager(c.entity, c.dt)],
  ['trade', (c) => doVillagerTrade(c.entity, c.dt)],
  ['breed', (c) => doVillagerBreed(c.entity, c.ai, c.dt)],
]);

/** Dispatch the behavior for ai.state. No-op if state has no registered
 *  handler (defensive: AiStateName is exhaustive in TS but a future
 *  addition would just silently skip until registered). */
export function dispatchBehavior(ctx: BehaviorContext): void {
  BEHAVIORS.get(ctx.ai.state)?.(ctx);
}

/** Register or override a behavior. Returns the previous handler if any. */
export function registerBehavior(state: AiStateName, fn: BehaviorFn): BehaviorFn | undefined {
  const prev = BEHAVIORS.get(state);
  BEHAVIORS.set(state, fn);
  return prev;
}
