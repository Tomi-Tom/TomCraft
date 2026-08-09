/**
 * @file inputSystem.ts
 * @description Keyboard/mouse listeners feeding shared input state, pointer lock, and hotbar selection
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import { inputState } from '../components/inputState';
import { requestPlace, setAttackHeld, setActiveHotbarSlot } from './blockInteraction';
import { getKeyForAction } from '../../ui/settingsUI';
import { releaseBow, isBowCharging } from './bowSystem';
import type { EcsWorld } from '../../core/ecs/world';

let ecsRef: EcsWorld | null = null;

export function setEcsRef(ecs: EcsWorld): void {
  ecsRef = ecs;
}

let MOUSE_SENS = 0.002;
let invertY = false;

export function setMouseSensitivity(value: number): void {
  MOUSE_SENS = (value / 100) * 0.002;
}

export function setInvertMouseY(invert: boolean): void {
  invertY = invert;
}

let isLocked = false;
let forwardPressTime = 0;
let forwardWasUp = true;
let sprintActive = false;

const keysDown = new Set<string>();

function onKeyDown(e: KeyboardEvent): void {
  const fresh = !keysDown.has(e.code);
  keysDown.add(e.code);
  if (e.code === 'Space') e.preventDefault();

  if ((e.code === 'Digit0' || e.code === 'KeyV') && fresh)
    inputState.thirdPerson = !inputState.thirdPerson;

  const fwdKey = getKeyForAction('forward');
  if (e.code === fwdKey && fresh) {
    const now = performance.now();
    if (forwardWasUp && now - forwardPressTime < 300) sprintActive = true;
    forwardPressTime = now;
    forwardWasUp = false;
  }
}

function onKeyUp(e: KeyboardEvent): void {
  keysDown.delete(e.code);
  if (e.code === getKeyForAction('forward')) {
    forwardWasUp = true;
    sprintActive = false;
  }
}

function onMouseMove(e: MouseEvent): void {
  if (!isLocked) return;
  inputState.mouseX += e.movementX * MOUSE_SENS;
  inputState.mouseY += e.movementY * MOUSE_SENS * (invertY ? -1 : 1);
}

function onPointerLockChange(): void {
  isLocked = document.pointerLockElement !== null;
}

function onMouseDown(e: MouseEvent): void {
  if (!isLocked) return;
  const mouseCode = `Mouse${e.button}`;
  if (mouseCode === getKeyForAction('attack')) inputState.attack = true;
  if (mouseCode === getKeyForAction('place')) requestPlace();
}

function onMouseUp(e: MouseEvent): void {
  if (`Mouse${e.button}` === getKeyForAction('attack')) inputState.attack = false;
  if (`Mouse${e.button}` === getKeyForAction('place') && isBowCharging() && ecsRef) {
    releaseBow(ecsRef);
  }
}

let listenersRegistered = false;

function registerListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('pointerlockchange', onPointerLockChange);
}

export function createInputSystem(): System {
  registerListeners();
  return {
    name: 'input',
    update(_dt: number): void {
      syncKeysToState();
    },
  };
}

function syncKeysToState(): void {
  inputState.forward = keysDown.has(getKeyForAction('forward'));
  inputState.backward = keysDown.has(getKeyForAction('backward'));
  inputState.left = keysDown.has(getKeyForAction('left'));
  inputState.right = keysDown.has(getKeyForAction('right'));
  inputState.jump = keysDown.has(getKeyForAction('jump'));
  const crouchKey = getKeyForAction('crouch');
  inputState.crouch = keysDown.has(crouchKey) || keysDown.has('ShiftRight');
  inputState.sprint = sprintActive;

  setAttackHeld(inputState.attack);

  for (let i = 0; i < 9; i++) {
    if (keysDown.has(`Digit${i + 1}`)) inputState.hotbarSlot = i;
  }
  setActiveHotbarSlot(inputState.hotbarSlot);
}
