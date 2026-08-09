/**
 * @file constants.ts
 * @description Global constants: chunk dimensions, tick rate, gravity, player size, speeds and reach
 * @author Tomi-Tom
 */

export const CHUNK_WIDTH = 16;
export const CHUNK_DEPTH = 16;
export const CHUNK_HEIGHT = 64;
export const CHUNK_VOLUME = CHUNK_WIDTH * CHUNK_DEPTH * CHUNK_HEIGHT;

export const TICK_RATE = 1 / 60;
export const SEA_LEVEL = 18;
export const GRAVITY = 22;
export const JUMP_VELOCITY = 7.5;

export const PLAYER_WIDTH = 0.6;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_CROUCH_HEIGHT = 1.5;

export const WALK_SPEED = 5;
export const SPRINT_SPEED = 8;
export const CROUCH_SPEED = 2.2;

export const REACH_DISTANCE = 6;
export const DAY_CYCLE_DURATION = 600;
