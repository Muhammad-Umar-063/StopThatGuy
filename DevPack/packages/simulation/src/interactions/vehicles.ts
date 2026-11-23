import { brandId, type InteractableId, type InteractOption, type PlayerId, type PlayerRecord, type RouteProgress,
  type VehicleId, type VehicleRecord } from "@stopthatguy/shared";
import { cancelCapture } from "../capture/capture.js";
import { sweepBody } from "../collision/index.js";
import { clonePlain } from "../copy.js";
import { emit } from "../match/progression.js";
import { poseOnRoute } from "../movement/geometry.js";
import { validMovementMemory } from "../movement/memory.js";
import { samplePath } from "../movement/path.js";
import { copyMovementMemory } from "../movement/kernel.js";
import { movementBody } from "../movement/road.js";
import { entersVolume } from "../robber/volume.js";
import type { InternalState } from "../state.js";
import { atLiftStop } from "../vehicles/lift.js";

export interface BorrowClaim { playerId: PlayerId; startedAtTick: number; completesAtTick: number }
export const borrowId = (vehicle: VehicleRecord) => brandId<InteractableId>(vehicle.id);
const distance = (a: PlayerRecord["pose"]["position"], b: PlayerRecord["pose"]["position"]) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const active = (s: InternalState, p: PlayerRecord) => s.match.phase === "chase" && s.match.result === null
  && p.connection === "connected" && p.participation === "active" && (p.status.stunnedUntilTick ?? 0) <= s.match.tick;
const footBody = (s: InternalState) => movementBody({ world: s.world, tuning: s.tuning, dtMs: s.fixedDeltaMs });
const vehicleRadius = (s: InternalState, v: VehicleRecord) => v.type === "lift" ? s.tuning.vehicles.liftBodyRadiusM : s.tuning.vehicles.bodyRadiusM;

function reachable(s: InternalState, player: PlayerRecord, vehicle: VehicleRecord): boolean {
  if (distance(player.pose.position, vehicle.pose.position) > s.tuning.vehicles.interactionRangeM + 1e-9) return false;
  const torso = (p: PlayerRecord["pose"]["position"]) => ({ ...p, y: p.y + s.tuning.movement.bodyHeightM / 2 });
  return !s.world.world.colliders.some(c => entersVolume(torso(player.pose.position), torso(vehicle.pose.position), c) !== null)
    && sweepBody(player.pose.position, vehicle.pose.position, s.world.world.colliders, footBody(s)).fraction === 1;
}
function sameStop(s: InternalState, vehicle: VehicleRecord, point: PlayerRecord["pose"]["position"]): boolean {
  return s.world.world.zones.some(z => z.kind === "liftStop"
    && entersVolume(vehicle.pose.position, vehicle.pose.position, z.volume) !== null && entersVolume(point, point, z.volume) !== null);
}
function validParkedGeometry(s: InternalState, vehicle: VehicleRecord): boolean {
  if (!vehicle.route || vehicle.type === "lift") return false;
  const memory = s.parkedVehicleMotion.get(vehicle.id);
  if (!validMovementMemory(memory, { world: s.world, tuning: s.tuning, dtMs: s.fixedDeltaMs })) return false;
  const turn = memory?.turn;
  if (!turn) return distance(poseOnRoute(s.world, vehicle.route).position, vehicle.pose.position) < 1e-6;
  const junction = s.world.junctionsByFromEdge.get(vehicle.route.edgeId);
  if (junction?.id !== turn.junctionId || !junction.branches.some(branch => branch.toEdgeId === turn.target.edgeId
    && branch.allowedModes.includes(vehicle.type)) || !s.world.edges.get(turn.target.edgeId)?.edge.allowedModes.includes(vehicle.type)) return false;
  return distance(samplePath(turn.path, turn.distanceM).position, vehicle.pose.position) < 1e-6
    && distance(samplePath(turn.path, turn.path.lengthM).position, poseOnRoute(s.world, turn.target).position) < 1e-6;
}
function canMount(s: InternalState, player: PlayerRecord, vehicle: VehicleRecord): boolean {
  if (vehicle.type === "lift" || !vehicle.route || vehicle.ownerId !== null || vehicle.availability !== "available"
    || vehicle.access === "shop" || player.speedMps > s.tuning.vehicles.interactionMaxSpeedMps
    || vehicle.speedMps > s.tuning.vehicles.interactionMaxSpeedMps || !reachable(s, player, vehicle) || !validParkedGeometry(s, vehicle)) return false;
  if (!s.world.edges.get(vehicle.route.edgeId)?.edge.allowedModes.includes(vehicle.type)) return false;
  return sweepBody(vehicle.pose.position, vehicle.pose.position, s.world.world.colliders,
    { ...footBody(s), radiusM: vehicleRadius(s, vehicle) }).fraction === 1;
}

/** Deterministic route-space candidates, checked against static sweeps and occupied landing space. */
export function safeDismount(s: InternalState, player: PlayerRecord, vehicle: VehicleRecord): RouteProgress | null {
  const route = vehicle.route;
  if (!route) return null;
  const edge = s.world.edges.get(route.edgeId)!.edge;
  if (!edge.allowedModes.includes("foot")) return null;
  // A connector's pose is deliberately not represented by an edge distance. Exit only on grounded road.
  if (distance(poseOnRoute(s.world, route).position, vehicle.pose.position) > 1e-6) return null;
  const separation = vehicleRadius(s, vehicle) + s.tuning.movement.bodyRadiusM + 2 * s.tuning.movement.collisionSkinM;
  const candidates: RouteProgress[] = [];
  for (const sign of [-1, 1]) {
    const offset = route.lateralOffsetM + sign * separation;
    if (offset >= edge.laneOffsetsM[0]! && offset <= edge.laneOffsetsM.at(-1)!) {
      candidates.push({ ...route, lateralOffsetM: offset });
    }
  }
  for (const gap of [separation, s.tuning.vehicles.interactionRangeM]) for (const sign of [-1, 1]) {
    const distanceM = route.distanceM + sign * gap;
    if (distanceM >= 0 && distanceM <= edge.lengthM) candidates.push({ ...route, distanceM });
  }
  for (const candidate of candidates) {
    const pose = poseOnRoute(s.world, candidate), point = pose.position;
    if (distance(point, vehicle.pose.position) > s.tuning.vehicles.interactionRangeM + 1e-9
      || vehicle.type === "lift" && !sameStop(s, vehicle, point)) continue;
    if (sweepBody(vehicle.pose.position, point, s.world.world.colliders, footBody(s)).fraction < 1) continue;
    const overlaps = (other: typeof point, radiusM: number) => Math.abs(point.y - other.y) < s.tuning.movement.bodyHeightM
      && Math.hypot(point.x - other.x, point.z - other.z) < radiusM + s.tuning.movement.bodyRadiusM + s.tuning.movement.collisionSkinM;
    if (s.vehicles.some(v => overlaps(v.pose.position, vehicleRadius(s, v)))) continue;
    if (s.players.some(p => p.id !== player.id && p.participation === "active" && p.locomotion !== "passenger"
      && overlaps(p.pose.position, s.tuning.movement.bodyRadiusM))) continue;
    // The nearest lane index remains consistent with a lateral landing between lane centers.
    candidate.laneIndex = edge.laneOffsetsM.reduce((best, offset, index) =>
      Math.abs(offset - candidate.lateralOffsetM) < Math.abs(edge.laneOffsetsM[best]! - candidate.lateralOffsetM) ? index : best, 0);
    return candidate;
  }
  return null;
}

/** One shared predicate drives both contextual E and execution. Own vehicle exits take priority. */
export function queryVehicleInteraction(s: InternalState, player: PlayerRecord): InteractOption | null {
  if (!active(s, player)) return null;
  if (player.vehicleId !== null) {
    const vehicle = s.vehicles.find(v => v.id === player.vehicleId);
    if (!vehicle) return null;
    if (player.locomotion === "passenger") return atLiftStop(s, vehicle) && safeDismount(s, player, vehicle)
      ? { kind: "exitLift", vehicleId: vehicle.id } : null;
    const motion = s.movementByPlayer.get(player.id);
    return vehicle.ownerId === player.id && player.speedMps <= s.tuning.vehicles.interactionMaxSpeedMps
      && !motion?.turn && !motion?.laneShift && safeDismount(s, player, vehicle)
      ? { kind: "dismount", vehicleId: vehicle.id } : null;
  }
  if (player.locomotion !== "onFoot" || !player.route || s.movementByPlayer.get(player.id)?.turn) return null;
  const pending = [...s.borrowClaims].find(([, claim]) => claim.playerId === player.id);
  if (pending) return { kind: "borrow", interactableId: borrowId(s.vehicles.find(v => v.id === pending[0])!) };
  const candidates = [...s.vehicles].sort((a, b) => distance(player.pose.position, a.pose.position) - distance(player.pose.position, b.pose.position)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const vehicle of candidates) {
    if (vehicle.type === "lift") {
      if (vehicle.availability !== "unavailable" && vehicle.passengerIds.includes(null) && atLiftStop(s, vehicle)
        && player.speedMps <= s.tuning.vehicles.interactionMaxSpeedMps && sameStop(s, vehicle, player.pose.position) && reachable(s, player, vehicle)) {
        return { kind: "boardLift", vehicleId: vehicle.id };
      }
    } else if (canMount(s, player, vehicle) && !s.borrowClaims.has(vehicle.id)) {
      if (vehicle.access === "public") return { kind: "mount", vehicleId: vehicle.id };
      const item = s.interactables.find(i => i.type === "borrowPoint" && i.id === borrowId(vehicle));
      if (item) return item.state === "used" ? { kind: "mount", vehicleId: vehicle.id }
        : { kind: "borrow", interactableId: item.id };
    }
  }
  return null;
}

function resetMotion(s: InternalState, player: PlayerRecord): void {
  s.movementByPlayer.set(player.id, copyMovementMemory());
  cancelCapture(s, player.id, "ineligible");
  player.speedMps = 0;
}
function mount(s: InternalState, player: PlayerRecord, vehicle: VehicleRecord): void {
  if (vehicle.type === "lift") return;
  resetMotion(s, player);
  const parked = s.parkedVehicleMotion.get(vehicle.id);
  if (parked) {
    // Keep only geometry across riders; stale input buffers/stamina timers must not transfer.
    const memory = copyMovementMemory();
    memory.turn = copyMovementMemory(parked).turn;
    memory.laneShift = copyMovementMemory(parked).laneShift;
    s.movementByPlayer.set(player.id, memory);
    s.parkedVehicleMotion.delete(vehicle.id);
  }
  vehicle.ownerId = player.id; vehicle.availability = "inUse"; vehicle.speedMps = 0;
  player.vehicleId = vehicle.id; player.seatIndex = null; player.locomotion = vehicle.type;
  player.route = clonePlain(vehicle.route); player.pose = clonePlain(vehicle.pose);
  emit(s, { type: "mounted", playerId: player.id, vehicleId: vehicle.id });
}
function cancelBorrow(s: InternalState, vehicleId: VehicleId): void {
  s.borrowClaims.delete(vehicleId);
  const item = s.interactables.find(i => i.id === brandId<InteractableId>(vehicleId) && i.type === "borrowPoint");
  if (item?.state === "inProgress") { item.state = "idle"; item.actorId = null; item.progress = 0; }
}

/** Existing claims are revalidated before completion; fresh claims resolve in stable join order. */
export function advanceVehicleInteractions(s: InternalState, presses: ReadonlySet<PlayerId>): void {
  for (const [vehicleId, claim] of s.borrowClaims) {
    const player = s.playersById.get(claim.playerId)!, vehicle = s.vehicles.find(v => v.id === vehicleId)!;
    const item = s.interactables.find(i => i.type === "borrowPoint" && i.id === borrowId(vehicle))!;
    if (!active(s, player) || player.locomotion !== "onFoot" || !canMount(s, player, vehicle)) { cancelBorrow(s, vehicleId); continue; }
    if (s.match.tick >= claim.completesAtTick) {
      s.borrowClaims.delete(vehicleId); item.state = "used"; item.actorId = null; item.progress = 0;
      mount(s, player, vehicle);
    } else item.progress = (s.match.tick - claim.startedAtTick) / (claim.completesAtTick - claim.startedAtTick);
  }
  for (const player of s.players) {
    if (!presses.has(player.id)) continue;
    const option = queryVehicleInteraction(s, player);
    if (!option) continue;
    if (option.kind === "borrow") {
      const vehicle = s.vehicles.find(v => borrowId(v) === option.interactableId)!;
      if (s.borrowClaims.has(vehicle.id)) continue;
      s.borrowClaims.set(vehicle.id, { playerId: player.id, startedAtTick: s.match.tick,
        completesAtTick: s.match.tick + Math.ceil(s.tuning.vehicles.borrowMs / s.fixedDeltaMs) });
      const item = s.interactables.find(i => i.id === option.interactableId)!;
      item.state = "inProgress"; item.actorId = player.id; item.progress = 0;
    } else if ("vehicleId" in option) {
      const vehicle = s.vehicles.find(v => v.id === option.vehicleId)!;
      if (option.kind === "mount") mount(s, player, vehicle);
      else if (option.kind === "boardLift") {
        resetMotion(s, player);
        const seatIndex = vehicle.passengerIds.indexOf(null);
        vehicle.passengerIds[seatIndex] = player.id;
        player.locomotion = "passenger"; player.vehicleId = vehicle.id; player.seatIndex = seatIndex;
        player.route = null; player.pose = clonePlain(vehicle.pose); player.speedMps = vehicle.speedMps;
        vehicle.availability = vehicle.passengerIds.includes(null) ? "available" : "inUse";
        emit(s, { type: "liftBoarded", playerId: player.id, vehicleId: vehicle.id, seatIndex });
      } else {
        const route = safeDismount(s, player, vehicle)!;
        releaseVehicle(s, player);
        player.route = route; player.pose = poseOnRoute(s.world, route);
        emit(s, { type: option.kind === "exitLift" ? "liftExited" : "dismounted", playerId: player.id, vehicleId: vehicle.id });
      }
    }
  }
}

/** Trusted departure/arrest cleanup; inactive players need no interactive landing animation. */
export function releaseVehicle(s: InternalState, player: PlayerRecord): void {
  for (const [id, claim] of s.borrowClaims) if (claim.playerId === player.id) cancelBorrow(s, id);
  const vehicle = s.vehicles.find(v => v.id === player.vehicleId);
  if (vehicle) {
    if (vehicle.ownerId === player.id) {
      const previous = copyMovementMemory(s.movementByPlayer.get(player.id)), parked = copyMovementMemory();
      parked.turn = previous.turn; parked.laneShift = previous.laneShift;
      s.parkedVehicleMotion.set(vehicle.id, parked);
      vehicle.ownerId = null; vehicle.speedMps = 0; vehicle.availability = "available"; }
    vehicle.passengerIds = vehicle.passengerIds.map(id => id === player.id ? null : id);
    if (vehicle.type === "lift" && vehicle.availability !== "unavailable") vehicle.availability = "available";
    player.route = clonePlain(vehicle.route);
  }
  resetMotion(s, player);
  player.locomotion = "onFoot"; player.vehicleId = null; player.seatIndex = null;
}

export function syncMountedVehicles(s: InternalState): void {
  for (const vehicle of s.vehicles) if (vehicle.ownerId !== null) {
    const player = s.playersById.get(vehicle.ownerId)!;
    vehicle.pose = clonePlain(player.pose); vehicle.route = clonePlain(player.route); vehicle.speedMps = player.speedMps;
  }
}
export function freezeVehicles(s: InternalState): void {
  for (const id of s.borrowClaims.keys()) cancelBorrow(s, id);
  for (const vehicle of s.vehicles) vehicle.speedMps = 0;
}
