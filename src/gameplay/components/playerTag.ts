/**
 * @file playerTag.ts
 * @description Player component: creative flag, remote peer identity and current dimension
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';
import { DimensionId } from '../../world/dimension/dimensionId';

export interface PlayerTag {
  creative: boolean;
  /** True for remote players controlled by network. */
  isRemote?: boolean;
  /** Network peer ID for remote players. */
  peerId?: string;
  /** Display name for nametag. */
  displayName?: string;
  /**
   * Dimension courante du joueur. Defaults to Overworld. Le dimension travel
   * (P0b) bascule cette valeur ; le `ChunkLoader` et le système de rendu
   * s'y synchronisent.
   */
  dimension?: DimensionId;
}

export const playerTags = new ComponentStore<PlayerTag>();
