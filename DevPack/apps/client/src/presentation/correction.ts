import type { Pose } from '@stopthatguy/shared';
import { copyPose } from './interpolation.js';

/** Cosmetic offset only; every candidate is swept. Route changes and large errors snap. */
export class PoseCorrection {
  private offset = { x: 0, y: 0, z: 0, yaw: 0 };
  private previous: Pose | null = null;
  private edge: string | null = null;
  constructor(private readonly safe: (a: Pose, b: Pose) => boolean) {}
  rebase(target: Pose, edge: string | null): void {
    const previous = this.previous;
    this.offset = { x: 0, y: 0, z: 0, yaw: 0 };
    if (previous && edge && edge === this.edge) {
      const delta = { x: previous.position.x - target.position.x, y: previous.position.y - target.position.y,
        z: previous.position.z - target.position.z, yaw: Math.atan2(Math.sin(previous.yaw - target.yaw), Math.cos(previous.yaw - target.yaw)) };
      if (Math.hypot(delta.x, delta.y, delta.z) <= 1.5 && this.safe(target, previous)) this.offset = delta;
    }
    this.edge = edge;
  }
  apply(target: Pose, edge: string | null, dtMs: number, reducedMotion = false): Pose {
    if (this.edge !== edge || !Number.isFinite(dtMs) || dtMs < 0 || dtMs > 250 || reducedMotion) this.clear();
    this.edge = edge;
    const decay = Math.exp(-(Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0) / 100);
    for (const key of ['x', 'y', 'z', 'yaw'] as const) this.offset[key] *= decay;
    const candidate = { position: { x: target.position.x + this.offset.x, y: target.position.y + this.offset.y,
      z: target.position.z + this.offset.z }, yaw: target.yaw + this.offset.yaw };
    if (!this.safe(target, candidate) || this.previous && !this.safe(this.previous, candidate)) {
      this.offset = { x: 0, y: 0, z: 0, yaw: 0 }; this.previous = copyPose(target);
    } else this.previous = candidate;
    return copyPose(this.previous);
  }
  clear(): void { this.offset = { x: 0, y: 0, z: 0, yaw: 0 }; this.previous = null; this.edge = null; }
}
