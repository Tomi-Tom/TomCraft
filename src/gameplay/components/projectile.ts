import { ComponentStore } from '../../core/ecs/component';

export interface Projectile {
  damage: number;
  lifetime: number;
  shooter: number;
}

export const projectiles = new ComponentStore<Projectile>();
