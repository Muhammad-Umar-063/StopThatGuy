import type { AuthoritativeSnapshot, Pose, RouteProgress } from '@stopthatguy/shared';

export interface PresentedEntity { id: string; pose: Pose; source: 'authoritative' | 'interpolated' | 'extrapolated'; }
export interface RemotePresentation { players: PresentedEntity[]; robber: PresentedEntity | null; vehicles: PresentedEntity[]; stale: boolean; }
export type Entity = { body: 'onFoot' | 'bicycle' | 'scooter' | 'lift'; id: string; pose: Pose; route: RouteProgress | null; mode: string };
type Sample = { snapshot: AuthoritativeSnapshot; receivedAt: number };
export const copyPose = (pose: Pose): Pose => ({ position: { ...pose.position }, yaw: pose.yaw });
export function blendPose(a: Pose, b: Pose, t: number): Pose {
  const deltaYaw = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  return { position: { x: a.position.x + (b.position.x - a.position.x) * t,
    y: a.position.y + (b.position.y - a.position.y) * t, z: a.position.z + (b.position.z - a.position.z) * t }, yaw: a.yaw + deltaYaw * t };
}
const entities = (s: AuthoritativeSnapshot): Record<'players' | 'robber' | 'vehicles', Entity[]> => ({
  players: s.players.map(p => ({ body: p.locomotion === 'bicycle' || p.locomotion === 'scooter' ? p.locomotion : p.locomotion === 'passenger' ? 'lift' : 'onFoot', id: p.id as string, pose: p.pose, route: p.route,
    mode: JSON.stringify([p.locomotion, p.participation, p.connection, p.vehicleId, p.seatIndex, p.status.stunnedUntilTick]) })),
  robber: s.robber ? [{ body: s.robber.locomotion === 'scooter' ? 'scooter' : 'onFoot', id: 'robber', pose: s.robber.pose, route: s.robber.route, mode: `${s.robber.locomotion}:${s.robber.aiState}` }] : [],
  vehicles: s.vehicles.map(v => ({ body: v.type, id: v.id as string, pose: v.pose, route: v.route,
    mode: JSON.stringify([v.type, v.availability, v.ownerId, v.passengerIds, v.stolen]) })),
});
const sameRoute = (a: Entity, b: Entity) => a.mode === b.mode && !!a.route && a.route.edgeId === b.route?.edgeId;

/** Render history only. Explicit caller time; owns no clocks/listeners and never changes snapshots. */
export class RemoteHistory {
  private samples: Sample[] = [];
  constructor(private readonly stepMs: number, private readonly safe: (from: Pose, to: Pose, entity: Entity) => boolean,
    private readonly routePose: (a: Entity, b: Entity, t: number) => Pose | null = (a, b, t) => blendPose(a.pose, b.pose, t)) {
    if (!Number.isFinite(stepMs) || stepMs <= 0) throw new RangeError('Invalid simulation step');
  }
  push(snapshot: AuthoritativeSnapshot, receivedAt: number): boolean {
    if (!Number.isFinite(receivedAt)) return false;
    const last = this.samples.at(-1);
    if (last && snapshot.match.roomCode === last.snapshot.match.roomCode && snapshot.match.seed === last.snapshot.match.seed
      && snapshot.match.phase !== 'lobby' && snapshot.match.tick < last.snapshot.match.tick) return false;
    if (last && (snapshot.match.roomCode !== last.snapshot.match.roomCode || snapshot.match.seed !== last.snapshot.match.seed
      || snapshot.match.phase !== last.snapshot.match.phase || snapshot.match.mode !== last.snapshot.match.mode)) this.clear();
    else if (last && (snapshot.match.tick < last.snapshot.match.tick || receivedAt < last.receivedAt)) return false;
    else if (last && snapshot.match.tick === last.snapshot.match.tick) {
      if (JSON.stringify(snapshot) === JSON.stringify(last.snapshot)) return false;
      // Forfeit/ownership changes may publish without stepping. Replace without
      // refreshing simulation time, so repeated state cannot extend extrapolation.
      last.snapshot = structuredClone(snapshot); return true;
    }
    this.samples.push({ snapshot: structuredClone(snapshot), receivedAt });
    if (this.samples.length > 32) this.samples.shift();
    return true;
  }
  sample(now: number): RemotePresentation | null {
    const latest = this.samples.at(-1); if (!latest) return null;
    const age = Number.isFinite(now) ? Math.max(0, now - latest.receivedAt) : Infinity;
    const current = entities(latest.snapshot);
    const target = latest.snapshot.match.tick + (age - 100) / this.stepMs;
    const before = [...this.samples].reverse().find(s => s.snapshot.match.tick <= target) ?? this.samples[0]!;
    const after = this.samples.find(s => s.snapshot.match.tick >= target) ?? latest;
    const past = entities(before.snapshot), future = entities(after.snapshot);
    const previous = this.samples.at(-2);
    const extrapolateFrom = previous && entities(previous.snapshot);
    const read = (group: keyof typeof current, safe: (a: Pose, b: Pose, entity: Entity) => boolean, stepMs: number): PresentedEntity[] => {
      return current[group].map(entity => {
        let pose = entity.pose, source: PresentedEntity['source'] = 'authoritative';
        const a = past[group].find(e => e.id === entity.id), b = future[group].find(e => e.id === entity.id);
        if (latest.snapshot.match.phase === 'chase' && a && b && sameRoute(a, b) && sameRoute(b, entity)) {
          const span = (after.snapshot.match.tick - before.snapshot.match.tick) * stepMs;
          if (span > 0 && span <= 250 && safe(a.pose, b.pose, entity)) {
            const candidate = this.routePose(a, b, Math.max(0, Math.min(1, (target - before.snapshot.match.tick) * stepMs / span)));
            if (candidate) { pose = candidate; source = 'interpolated'; }
          } else if (target <= latest.snapshot.match.tick && sameRoute(a, entity)) pose = a.pose;
          const previousEntity = extrapolateFrom?.[group].find(e => e.id === entity.id);
          if (target > latest.snapshot.match.tick && previous && previousEntity && sameRoute(previousEntity, entity)) {
            const elapsed = (latest.snapshot.match.tick - previous.snapshot.match.tick) * stepMs;
            const aheadMs = Math.min(100, (target - latest.snapshot.match.tick) * stepMs);
            const distance = Math.hypot(entity.pose.position.x - previousEntity.pose.position.x,
              entity.pose.position.y - previousEntity.pose.position.y, entity.pose.position.z - previousEntity.pose.position.z);
            if (elapsed > 0 && elapsed <= 250 && distance / (elapsed / 1000) <= 50) {
              const candidate = this.routePose(previousEntity, entity, 1 + aheadMs / elapsed);
              if (candidate && safe(entity.pose, candidate, entity)) { pose = candidate; source = 'extrapolated'; }
            }
          }
        }
        return { id: entity.id, pose: copyPose(pose), source };
      });
    };
    return { players: read('players', this.safe, this.stepMs), robber: read('robber', this.safe, this.stepMs)[0] ?? null,
      vehicles: read('vehicles', this.safe, this.stepMs), stale: age > 250 };
  }
  clear(): void { this.samples = []; }
  get size(): number { return this.samples.length; }
}
