import { ComponentStore } from '../../core/ecs/component';

export interface PlayerTag {
  creative: boolean;
  /** True for remote players controlled by network. */
  isRemote?: boolean;
  /** Network peer ID for remote players. */
  peerId?: string;
  /** Display name for nametag. */
  displayName?: string;
}

export const playerTags = new ComponentStore<PlayerTag>();
