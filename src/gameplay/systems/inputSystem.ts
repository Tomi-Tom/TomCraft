import type { System } from '../../core/ecs/system';
import { inputState } from '../components/inputState';
import { requestPlace, setAttackHeld, setActiveHotbarSlot } from './blockInteraction';

let MOUSE_SENS = 0.002;
let invertY = false;

export function setMouseSensitivity(value: number): void {
  MOUSE_SENS = (value / 100) * 0.002;
}

export function setInvertMouseY(invert: boolean): void {
  invertY = invert;
}

let isLocked = false;
let wPressTime = 0;
let wWasUp = true;
let sprintActive = false;

const keysDown = new Set<string>();

function onKeyDown(e: KeyboardEvent): void {
  const fresh = !keysDown.has(e.code);
  keysDown.add(e.code);
  if (e.code === 'Space') e.preventDefault();

  if ((e.code === 'Digit0' || e.code === 'KeyV') && fresh)
    inputState.thirdPerson = !inputState.thirdPerson;
  if (e.code === 'KeyW' && fresh) {
    const now = performance.now();
    if (wWasUp && now - wPressTime < 300) sprintActive = true;
    wPressTime = now;
    wWasUp = false;
  }
}

function onKeyUp(e: KeyboardEvent): void {
  keysDown.delete(e.code);
  if (e.code === 'KeyW') {
    wWasUp = true;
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
  if (e.button === 0) inputState.attack = true;
  if (e.button === 2) requestPlace();
}

function onMouseUp(e: MouseEvent): void {
  if (e.button === 0) inputState.attack = false;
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
  inputState.forward = keysDown.has('KeyW');
  inputState.backward = keysDown.has('KeyS');
  inputState.left = keysDown.has('KeyA');
  inputState.right = keysDown.has('KeyD');
  inputState.jump = keysDown.has('Space');
  inputState.crouch = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
  inputState.sprint = sprintActive;

  // Sync attack and hotbar to block interaction module
  setAttackHeld(inputState.attack);

  for (let i = 0; i < 9; i++) {
    if (keysDown.has(`Digit${i + 1}`)) {
      inputState.hotbarSlot = i;
    }
  }
  setActiveHotbarSlot(inputState.hotbarSlot);
}
