/**
 * @file system.ts
 * @description System interface and scheduler running init, update and cleanup hooks in registration order
 * @author Tomi-Tom
 */

export interface System {
  readonly name: string;
  update(dt: number): void;
  /** Optional one-time setup hook fired when the system is registered. */
  init?(): void;
  /** Optional teardown hook fired when the world is cleared (e.g. on Game.stop). */
  cleanup?(): void;
}

export class SystemScheduler {
  private systems: System[] = [];

  register(system: System): void {
    this.systems.push(system);
    system.init?.();
  }

  update(dt: number): void {
    for (const system of this.systems) {
      system.update(dt);
    }
  }

  /**
   * Run all cleanup() hooks (best-effort: a throw in one does not skip the rest)
   * then drop every registered system. Used by Game.stop() to release event
   * subscriptions and timers.
   */
  clear(): void {
    for (const system of this.systems) {
      try {
        system.cleanup?.();
      } catch (e) {
        console.warn(`[ecs] cleanup failed for system "${system.name}":`, e);
      }
    }
    this.systems = [];
  }

  getAll(): readonly System[] {
    return this.systems;
  }
}
