import type { RouteProgress, VehicleRecord, ZoneId } from "@stopthatguy/shared";
import { sweepBody } from "../collision/index.js";
import { clonePlain } from "../copy.js";
import { poseOnRoute } from "../movement/geometry.js";
import { branchPath, makePolyline, nearestLane, projectDistance, samplePath, type Polyline } from "../movement/path.js";
import type { WorldIndex } from "../movement/world-index.js";
import { entersVolume } from "../robber/volume.js";
import type { InternalState } from "../state.js";

interface Segment { from: RouteProgress; to: RouteProgress; path: Polyline; stop: ZoneId | null }
export interface LiftMemory {
  segments: Segment[];
  cyclic: boolean;
  index: number;
  distanceM: number;
  dwellUntilTick: number | null;
  halted: boolean;
  started: boolean;
}
const EPS = 1e-8;

/** Compile only the explicitly authored lift route. Curves retain every collision-sweep vertex. */
export function initializeLift(world: WorldIndex, vehicle: VehicleRecord): LiftMemory | null {
  const spawn = vehicle.route;
  if (!spawn) return null;
  const routes = world.world.routes.filter(r => r.kind === "lift" && r.edgeIds.includes(spawn.edgeId));
  if (routes.length !== 1) return null; // Ambiguity must be resolved in content, never guessed.
  const ids = routes[0]!.edgeIds;
  if (new Set(ids).size !== ids.length) return null;
  const edges = ids.map(id => world.edges.get(id)?.edge);
  if (edges.some(e => !e?.allowedModes.includes("lift"))) return null;
  const cyclic = edges.at(-1)!.to === edges[0]!.from;
  const connectors = ids.map((id, i) => {
    if (!cyclic && i === ids.length - 1) return null;
    const next = ids[(i + 1) % ids.length]!;
    const junction = world.junctionsByFromEdge.get(id);
    const branch = junction?.branches.find(b => b.toEdgeId === next && b.allowedModes.includes("lift"));
    const edge = edges[i]!;
    if (!junction || !branch || edge.to !== world.edges.get(next)!.edge.from) return null;
    const laneIndex = nearestLane(edge.laneOffsetsM, 0);
    const from = { edgeId: id, distanceM: junction.window.startM, laneIndex, lateralOffsetM: edge.laneOffsetsM[laneIndex]! };
    return { from, ...branchPath(world, from, branch) };
  });
  if (connectors.some((c, i) => c === null && (cyclic || i < ids.length - 1))) return null;
  const segments: Segment[] = [];
  for (let i = 0; i < ids.length; i++) {
    const edge = edges[i]!;
    const incoming = connectors[(i + ids.length - 1) % ids.length];
    const laneIndex = nearestLane(edge.laneOffsetsM, 0);
    const start = incoming?.target ?? { edgeId: edge.id, distanceM: 0, laneIndex, lateralOffsetM: edge.laneOffsetsM[laneIndex]! };
    const end = connectors[i]?.from ?? { ...start, distanceM: edge.lengthM };
    // A lift stays on the authored lane; a connector requiring a lateral snap is unusable.
    if (start.distanceM > end.distanceM || start.lateralOffsetM !== end.lateralOffsetM) return null;
    const stops = world.world.zones.filter(z => z.kind === "liftStop").map(zone => {
      const distanceM = projectDistance(world, edge.id, zone.volume.center);
      const p = poseOnRoute(world, { ...start, distanceM }).position;
      return { distanceM, id: zone.id, inside: entersVolume(p, p, zone.volume) !== null };
    }).filter(z => z.inside && z.distanceM >= start.distanceM && z.distanceM <= end.distanceM);
    const cuts = [...new Set([start.distanceM, end.distanceM, ...world.edges.get(edge.id)!.cumulativeM,
      ...stops.map(z => z.distanceM)])].filter(d => d >= start.distanceM && d <= end.distanceM).sort((a, b) => a - b);
    for (let j = 1; j < cuts.length; j++) {
      const from = { ...start, distanceM: cuts[j - 1]! }, to = { ...start, distanceM: cuts[j]! };
      segments.push({ from, to, path: makePolyline([poseOnRoute(world, from).position, poseOnRoute(world, to).position]),
        stop: stops.find(z => Math.abs(z.distanceM - to.distanceM) < EPS)?.id ?? null });
    }
    const connector = connectors[i];
    if (connector) for (let j = 1; j < connector.path.points.length; j++) {
      segments.push({ from: connector.from, to: j === connector.path.points.length - 1 ? connector.target : connector.from,
        path: makePolyline([connector.path.points[j - 1]!, connector.path.points[j]!]), stop: null });
    }
  }
  const index = segments.findIndex(segment => segment.from.edgeId === spawn.edgeId && segment.to.edgeId === spawn.edgeId
    && segment.to.distanceM > segment.from.distanceM && spawn.distanceM >= segment.from.distanceM - EPS
    && spawn.distanceM < segment.to.distanceM - EPS && spawn.lateralOffsetM === segment.from.lateralOffsetM);
  if (index < 0 || !segments.some(segment => segment.stop !== null)) return null;
  const segment = segments[index]!;
  const distanceM = (spawn.distanceM - segment.from.distanceM) / (segment.to.distanceM - segment.from.distanceM) * segment.path.lengthM;
  return { segments, cyclic, index, distanceM, dwellUntilTick: null, halted: false, started: false };
}

export function atLiftStop(s: InternalState, vehicle: VehicleRecord): boolean {
  return vehicle.type === "lift" && vehicle.speedMps <= s.tuning.vehicles.liftBoardSpeedMps
    && s.world.world.zones.some(z => z.kind === "liftStop" && entersVolume(vehicle.pose.position, vehicle.pose.position, z.volume) !== null);
}

export function advanceLifts(s: InternalState): void {
  for (const vehicle of s.vehicles) {
    if (vehicle.type !== "lift") continue;
    const memory = s.lifts.get(vehicle.id);
    if (!memory || memory.halted) { vehicle.speedMps = 0; continue; }
    if (!memory.started) {
      memory.started = true;
      if (atLiftStop(s, vehicle)) memory.dwellUntilTick = s.match.tick + Math.ceil(s.tuning.vehicles.liftStopMs / s.fixedDeltaMs);
    }
    if (memory.dwellUntilTick !== null && s.match.tick < memory.dwellUntilTick) { vehicle.speedMps = 0; continue; }
    memory.dwellUntilTick = null;
    const speed = Math.min(s.tuning.vehicles.liftSpeedMps,
      s.world.edges.get(vehicle.route!.edgeId)!.edge.speedLimitMps ?? Infinity);
    let remaining = speed * s.fixedDeltaMs / 1000;
    vehicle.speedMps = speed;
    // A bounded loop also fails closed for malformed zero-length routes.
    for (let count = 0; remaining > EPS && count <= memory.segments.length; count++) {
      const segment = memory.segments[memory.index]!;
      const distance = Math.min(segment.path.lengthM, memory.distanceM + remaining);
      const from = samplePath(segment.path, memory.distanceM), to = samplePath(segment.path, distance);
      const hit = sweepBody(from.position, to.position, s.world.world.colliders, {
        radiusM: s.tuning.vehicles.liftBodyRadiusM, heightM: s.tuning.movement.bodyHeightM, skinM: s.tuning.movement.collisionSkinM,
      });
      const moved = (distance - memory.distanceM) * hit.fraction;
      memory.distanceM += moved; remaining -= moved;
      vehicle.pose = samplePath(segment.path, memory.distanceM);
      const fraction = segment.path.lengthM > EPS ? memory.distanceM / segment.path.lengthM : 1;
      vehicle.route = segment.from.edgeId === segment.to.edgeId
        ? { ...segment.from, distanceM: segment.from.distanceM + (segment.to.distanceM - segment.from.distanceM) * fraction }
        : clonePlain(fraction >= 1 - EPS ? segment.to : segment.from);
      if (hit.fraction < 1) { vehicle.speedMps = 0; break; }
      if (memory.distanceM < segment.path.lengthM - EPS) break;
      memory.index++;
      memory.distanceM = 0;
      if (memory.index === memory.segments.length) {
        if (memory.cyclic) memory.index = 0;
        else { memory.index--; memory.distanceM = segment.path.lengthM; memory.halted = true; vehicle.speedMps = 0; }
      }
      if (segment.stop !== null) {
        memory.dwellUntilTick = s.match.tick + Math.ceil(s.tuning.vehicles.liftStopMs / s.fixedDeltaMs);
        vehicle.speedMps = 0; break;
      }
      if (memory.halted) break;
    }
  }
  syncPassengers(s);
}

export function syncPassengers(s: InternalState): void {
  for (const vehicle of s.vehicles) for (const id of vehicle.passengerIds) {
    const player = id === null ? undefined : s.playersById.get(id);
    if (player) { player.pose = clonePlain(vehicle.pose); player.speedMps = vehicle.speedMps; }
  }
}
