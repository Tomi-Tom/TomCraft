/**
 * @file playerMovement.ts
 * @description Player look, wish-direction movement, jump/fly/swim handling and ladder climbing
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { WALK_SPEED, SPRINT_SPEED, CROUCH_SPEED, JUMP_VELOCITY } from '../../core/utils/constants';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { playerTags } from '../components/playerTag';
import { inputState } from '../components/inputState';
import { groundedMap } from './collisionSystem';
import { inFluidMap } from './fluidEffectsSystem';
import { onLadderMap } from './physicsSystem';
import { isInBoat, tryDismountBoat } from './boatSystem';
import type { EventBus } from '../../core/events/eventBus';

const LADDER_CLIMB_SPEED = 3;
const LADDER_DESCEND_SPEED = 2;

let movementBus: EventBus | null = null;

export function createPlayerMovementSystem(bus?: EventBus): System {
  if (bus) movementBus = bus;
  return {
    name: 'playerMovement',
    update(dt: number): void {
      const entities = queryEntities([transforms, velocities, playerTags]);
      for (const entity of entities) {
        // Skip remote players — their movement is network-driven
        const pt = playerTags.get(entity);
        if (pt?.isRemote) continue;
        updateRotation(entity, dt);
        if (isInBoat()) {
          if (inputState.crouch) tryDismountBoat();
          continue;
        }
        updateMovement(entity);
        updateJump(entity);
      }
    },
  };
}

function updateRotation(entity: number, _dt: number): void {
  const tf = transforms.get(entity);
  if (!tf) return;
  tf.ry -= inputState.mouseX;
  tf.rx -= inputState.mouseY;
  tf.rx = clampPitch(tf.rx);
  inputState.mouseX = 0;
  inputState.mouseY = 0;
}

function clampPitch(pitch: number): number {
  const limit = Math.PI / 2 - 0.01;
  return Math.max(-limit, Math.min(limit, pitch));
}

const LADDER_HORIZONTAL_FACTOR = 0.15;

function updateMovement(entity: number): void {
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!tf || !vel) return;

  const creative = playerTags.get(entity)?.creative === true;
  const onLadder = !creative && (onLadderMap.get(entity) ?? false);
  const speed = creative ? SPRINT_SPEED : resolveSpeed();
  const { wishX, wishZ } = computeWishDir(tf.ry);
  const len = Math.sqrt(wishX * wishX + wishZ * wishZ);

  if (len > 0) {
    const factor = onLadder ? LADDER_HORIZONTAL_FACTOR : 1;
    vel.dx = (wishX / len) * speed * factor;
    vel.dz = (wishZ / len) * speed * factor;
  } else {
    vel.dx = 0;
    vel.dz = 0;
  }
}

function resolveSpeed(): number {
  if (inputState.crouch) return CROUCH_SPEED;
  if (inputState.sprint && inputState.forward) return SPRINT_SPEED;
  return WALK_SPEED;
}

function computeWishDir(yaw: number): { wishX: number; wishZ: number } {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  let wishX = 0;
  let wishZ = 0;
  if (inputState.forward) {
    wishX += fwdX;
    wishZ += fwdZ;
  }
  if (inputState.backward) {
    wishX -= fwdX;
    wishZ -= fwdZ;
  }
  if (inputState.left) {
    wishX -= rightX;
    wishZ -= rightZ;
  }
  if (inputState.right) {
    wishX += rightX;
    wishZ += rightZ;
  }
  return { wishX, wishZ };
}

const FLY_SPEED = 8;

function updateJump(entity: number): void {
  const vel = velocities.get(entity);
  if (!vel) return;

  if (playerTags.get(entity)?.creative) {
    vel.dy = inputState.jump ? FLY_SPEED : inputState.crouch ? -FLY_SPEED : 0;
    return;
  }

  if (onLadderMap.get(entity)) {
    updateLadderClimb(vel);
    return;
  }

  const grounded = groundedMap.get(entity) ?? false;
  const inFluid = inFluidMap.get(entity);
  if (inFluid) {
    vel.dy = inputState.jump ? 3.0 : -1.5;
    return;
  }
  if (inputState.jump && grounded && !inputState.crouch) {
    vel.dy = JUMP_VELOCITY;
    movementBus?.emit('PlayerJump', {});
  }
}

function updateLadderClimb(vel: { dx: number; dy: number; dz: number }): void {
  if (inputState.forward || inputState.jump) {
    vel.dy = LADDER_CLIMB_SPEED;
  } else if (inputState.backward || inputState.crouch) {
    vel.dy = -LADDER_DESCEND_SPEED;
  } else {
    vel.dy = 0;
  }
}
