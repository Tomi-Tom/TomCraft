/**
 * @file inputState.ts
 * @description Singleton input state: movement flags, mouse deltas, hotbar slot and view toggle
 * @author Tomi-Tom
 */

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
  attack: boolean;
  mouseX: number;
  mouseY: number;
  hotbarSlot: number;
  thirdPerson: boolean;
}

export const inputState: InputState = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
  sprint: false,
  crouch: false,
  attack: false,
  mouseX: 0,
  mouseY: 0,
  hotbarSlot: 0,
  thirdPerson: false,
};
