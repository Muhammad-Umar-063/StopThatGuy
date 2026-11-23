import type { Vec3, WorldData } from '@stopthatguy/shared';

/** Render each physical street once, preserving every authored grade and lane corridor. */
export function citySurfaces(world: WorldData) {
  const seen = new Set<string>();
  return world.edges.flatMap(edge => {
    const key = [edge.from, edge.to].sort().join('/');
    if (seen.has(key)) return [];
    seen.add(key);
    const width = edge.laneOffsetsM.length === 1 ? 4 : 12;
    return edge.centerline.slice(1).map((b, i) => ({ id: edge.id, a: edge.centerline[i]!, b, width,
      foot: edge.allowedModes.length === 1, label: edge.label }));
  });
}

/** Visual placement only; authoritative movement still comes from server snapshots. */
export function spawnPose(world: WorldData, index: number) {
  const placement = world.spawns.filter(s => s.kind === 'player')[index]!.placement;
  const edge = world.edges.find(e => e.id === placement.edgeId)!;
  let distance = placement.distanceM;
  for (let i = 1; i < edge.centerline.length; i++) {
    const a = edge.centerline[i - 1]!, b = edge.centerline[i]!;
    const length = Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
    if (distance <= length || i === edge.centerline.length - 1) {
      const t = Math.min(1,distance/length), yaw = Math.atan2(b.x-a.x,b.z-a.z), lateral = edge.laneOffsetsM[placement.laneIndex]!;
      const position: Vec3 = {x:a.x+(b.x-a.x)*t+Math.cos(yaw)*lateral,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t-Math.sin(yaw)*lateral};
      return {pose:{position,yaw},route:{...placement,lateralOffsetM:lateral}};
    }
    distance -= length;
  }
  throw new Error('No playable spawn');
}
