import { brandId, NEUTRAL_HELD_CONTROLS, type GameTuning, type PlayerId,
  type RouteId, type ValidatedPlayerInput, type WorldData, type ZoneId } from "@stopthatguy/shared";
import { FIXTURE_WORLD } from "@stopthatguy/test-support";
import { createSimulation, getFixedDeltaMs } from "@stopthatguy/simulation";
import { IMMEDIATE_TUNING, makeSetup, PLAYERS } from "../../../../packages/simulation/test/helpers.js";
export { IMMEDIATE_TUNING, PLAYERS };
export function vehicleArena(type: "bicycle" | "scooter" | "lift" = "bicycle"): WorldData {
  const world = structuredClone(FIXTURE_WORLD), edge = world.edges[0]!;
  world.worldVersion = "vehicle-arena-1";
  edge.laneOffsetsM = [-2, 0, 2]; edge.allowedModes = ["foot", "bicycle", "scooter", "lift"];
  world.junctions = []; world.routes = []; world.zones = []; world.colliders = [];
  world.spawns = world.spawns.filter(s => s.kind === "player" || s.kind === "robber" || (s.kind === "vehicle" && s.vehicleType === type));
  for (const spawn of world.spawns) spawn.placement = { edgeId: edge.id, distanceM: spawn.kind === "robber" ? edge.lengthM : 10, laneIndex: 1 };
  const vehicle = world.spawns.find(s => s.kind === "vehicle")!;
  if (vehicle.kind === "vehicle") vehicle.access = "public";
  if (type === "lift") {
    world.routes = [{ id: brandId<RouteId>("arena-lift"), kind: "lift", edgeIds: [edge.id] }];
    world.zones = [10, 30].map((z, i) => ({ id: brandId<ZoneId>(`arena-stop-${i}`), kind: "liftStop", sectorId: edge.sectorId,
      volume: { shape: "cylinder", center: { x: 0, y: 1.5, z }, radiusM: 3, heightM: 3 } }));
  }
  return world;
}
export function vehicleGame(world = vehicleArena(), tuning: GameTuning = IMMEDIATE_TUNING) {
  const sim = createSimulation(), state = sim.createInitialState(makeSetup({ tuning, world })), dt = getFixedDeltaMs(tuning);
  return { sim, state, dt, step: (inputs: ValidatedPlayerInput[] = []) => sim.step(state, inputs, dt),
    snapshot: () => sim.readSerializableState(state), events: () => sim.collectEvents(state) };
}
export function input(playerId: PlayerId = PLAYERS.ana, sequence = 1, patch: Partial<ValidatedPlayerInput> = {}): ValidatedPlayerInput {
  return { playerId, sequence, ...NEUTRAL_HELD_CONTROLS, actions: [], ...patch };
}
export const interact = (playerId: PlayerId = PLAYERS.ana, id = 1, sequence = id) => input(playerId, sequence, { actions: [{ id, kind: "interact" }] });
