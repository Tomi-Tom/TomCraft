export interface System {
  readonly name: string;
  update(dt: number): void;
}

export class SystemScheduler {
  private systems: System[] = [];

  register(system: System): void {
    this.systems.push(system);
  }

  update(dt: number): void {
    for (const system of this.systems) {
      system.update(dt);
    }
  }

  getAll(): readonly System[] {
    return this.systems;
  }
}
