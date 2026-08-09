/**
 * @file gameplayConstants.ts
 * @description Tunable constants for combat, hunger, mob spawning, crops, item pickup and AI throttling
 * @author Tomi-Tom
 */

// ============================================================
// Combat
// ============================================================
export const ATTACK_RANGE = 3.0;
export const KNOCKBACK_STRENGTH = 6.0;
export const PLAYER_ATTACK_DAMAGE = 1;
export const PLAYER_ATTACK_COOLDOWN = 0.4;

// ============================================================
// Hunger / exhaustion
// ============================================================
export const EXHAUSTION_SPRINT = 0.04;
export const EXHAUSTION_JUMP = 0.02;
export const EXHAUSTION_MINE = 0.002;
export const EXHAUSTION_THRESHOLD = 4;
export const REGEN_FOOD_MIN = 18;
export const REGEN_INTERVAL = 80;

// ============================================================
// Mob spawning
// ============================================================
export const MIN_SPAWN_DIST = 16;
export const MAX_SPAWN_DIST = 48;

// ============================================================
// Spawner block
// ============================================================
export const SPAWNER_RANGE = 16;

// ============================================================
// Crop growth
// ============================================================
export const CROP_GROWTH_CHANCE = 0.05;

// ============================================================
// Item pickup
// ============================================================
export const ITEM_PICKUP_DELAY = 0.5;
export const ITEM_ATTRACT_DIST = 3.0;
export const ITEM_PICKUP_DIST = 0.5;

// ============================================================
// AI / pack alerting
// ============================================================
export const PACK_ALERT_RANGE = 16;
export const AI_SLEEP_DISTANCE = 48;
