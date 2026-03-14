// ─── DayNight ─────────────────────────────────────────────────────────────────
//
// Tracks world time as a normalised value [0, 1]:
//   0.00 = noon  (sun zenith)
//   0.25 = dusk
//   0.50 = midnight (moon zenith)
//   0.75 = dawn

export class DayNight {
  private _time = 0.0;

  constructor(readonly dayDuration = 600) {}  // seconds per full cycle (10 min)

  update(dt: number): void {
    this._time = (this._time + dt / this.dayDuration) % 1;
  }

  /** Normalised [0, 1] time within the cycle. */
  get time(): number { return this._time; }

  /**
   * Daylight factor [0, 1].
   *   1 = full daylight (noon)
   *   0 = full night   (midnight)
   * Uses a smooth cosine ramp with a minimum floor of 0.
   */
  get daylight(): number {
    const cos = Math.cos(this._time * Math.PI * 2); // 1 at noon, -1 at midnight
    return Math.max(0, cos * 0.55 + 0.55);
  }

  /** True while the sun is below the horizon (time ∈ (0.25, 0.75)). */
  get isNight(): boolean {
    return this._time > 0.26 && this._time < 0.74;
  }
}
