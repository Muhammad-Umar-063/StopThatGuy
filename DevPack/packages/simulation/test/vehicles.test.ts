import assert from "node:assert/strict";
import { test } from "node:test";
import { brandId, NEUTRAL_HELD_CONTROLS, type ColliderId, type GameTuning, type PlayerId,
  type RouteId, type ValidatedPlayerInput, type WorldData, type ZoneId } from "@stopthatguy/shared";
import { FIXTURE_WORLD, checkSnapshotConsistency } from "@stopthatguy/test-support";
import { LISBON_CITY_WORLD } from "@stopthatguy/world";
import { createSimulation, forfeitPlayer, getFixedDeltaMs } from "../src/index.js";
import { toInternal } from "../src/state.js";
import { IMMEDIATE_TUNING, makeSetup, PLAYERS } from "./helpers.js";

import { vehicleArena, vehicleGame, input, interact } from "../../../tests/integration/batch5/vehicles/fixture.js";

test("atomic public claims choose join order even when inputs arrive in reverse order; replay cannot toggle", () => {
  const g = vehicleGame();
  g.step([interact(PLAYERS.carla), interact(PLAYERS.bruno), interact(PLAYERS.ana)]);
  const snapshot = g.snapshot();
  assert.equal(snapshot.vehicles[0]!.ownerId, PLAYERS.ana);
  assert.deepEqual(snapshot.players.map(p => p.locomotion), ["bicycle", "onFoot", "onFoot"]);
  assert.deepEqual(checkSnapshotConsistency(snapshot, vehicleArena(), IMMEDIATE_TUNING), []);
  for (let tick = 2; tick < 10; tick++) g.step([interact(PLAYERS.ana, 1, tick)]);
  assert.equal(g.events().filter(e => e.type === "mounted").length, 1);
  g.step([interact(PLAYERS.ana, 2, 10)]);
  assert.equal(g.snapshot().players[0]!.locomotion, "onFoot");
  assert.equal(g.snapshot().vehicles[0]!.ownerId, null);
  assert.deepEqual(checkSnapshotConsistency(g.snapshot(), vehicleArena(), IMMEDIATE_TUNING), []);
});

test("lift claims have two deterministic seats; passengers cannot steer/capture or exit in motion", () => {
  const g = vehicleGame(vehicleArena("lift"));
  g.step([interact(PLAYERS.carla), interact(PLAYERS.bruno), interact(PLAYERS.ana)]);
  assert.deepEqual(g.snapshot().vehicles[0]!.passengerIds, [PLAYERS.ana, PLAYERS.bruno]);
  assert.equal(g.snapshot().players[2]!.locomotion, "onFoot");
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).canCapture, false);
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).interact?.kind, "exitLift");
  const dwell = Math.ceil(g.snapshot().match.tick + IMMEDIATE_TUNING.vehicles.liftStopMs / g.dt);
  for (let tick = 2; tick <= dwell + 10; tick++) g.step([input(PLAYERS.ana, tick,
    { forwardHeld: true, sprintHeld: true, actions: [{ id: tick, kind: "left" }, { id: tick + 1000, kind: "capture" }] })]);
  const snap = g.snapshot();
  assert.ok(snap.vehicles[0]!.speedMps > 0);
  assert.deepEqual(snap.players[0]!.pose, snap.vehicles[0]!.pose);
  assert.equal(snap.players[0]!.route, null);
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).interact, null);
  g.step([interact(PLAYERS.ana, 5000)]);
  assert.equal(g.snapshot().players[0]!.locomotion, "passenger");
  assert.equal(g.events().some(e => e.type === "captureStarted"), false);
  for (let i = 0; i < 250 && g.snapshot().vehicles[0]!.speedMps > 0; i++) g.step();
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).interact?.kind, "exitLift");
  g.step([interact(PLAYERS.ana, 5001)]);
  assert.equal(g.snapshot().players[0]!.locomotion, "onFoot");
  assert.deepEqual(checkSnapshotConsistency(g.snapshot(), vehicleArena("lift"), IMMEDIATE_TUNING), []);
});

test("departure frees owner/seat and pending references; fresh matches reset everything", () => {
  for (const type of ["bicycle", "scooter", "lift"] as const) {
    const world = vehicleArena(type), g = vehicleGame(world);
    g.step([interact()]); forfeitPlayer(g.state, PLAYERS.ana);
    const snap = g.snapshot();
    assert.equal(snap.players[0]!.vehicleId, null); assert.equal(snap.players[0]!.locomotion, "onFoot");
    assert.equal(snap.vehicles[0]!.ownerId, null); assert.ok(!snap.vehicles[0]!.passengerIds.includes(PLAYERS.ana));
    assert.deepEqual(checkSnapshotConsistency({ ...snap, match: { ...snap.match, hostId: PLAYERS.bruno } }, world, IMMEDIATE_TUNING), []);
    const fresh = vehicleGame(world); fresh.step([interact()]);
    assert.equal(fresh.snapshot().players[0]!.vehicleId, fresh.snapshot().vehicles[0]!.id);
  }
});

test("swept mounted bodies stop at thin blockers; braking is required before dismount", () => {
  const world = vehicleArena(), g = vehicleGame(world); g.step([interact()]);
  world.colliders.push({ id: brandId<ColliderId>("thin-vehicle-wall"), shape: "box", center: { x: 0, y: 1, z: 20 },
    halfExtents: { x: 4, y: 1, z: 0.001 }, yaw: 0 });
  for (let tick = 2; tick <= 200; tick++) {
    g.step([input(PLAYERS.ana, tick, { forwardHeld: true })]);
    const p = g.snapshot().players[0]!;
    if (p.speedMps > IMMEDIATE_TUNING.vehicles.interactionMaxSpeedMps) assert.equal(g.sim.queryLegalActions(g.state, p.id).interact, null);
  }
  const snap = g.snapshot(), p = snap.players[0]!;
  assert.ok(p.pose.position.z <= 20 - IMMEDIATE_TUNING.vehicles.bodyRadiusM);
  assert.equal(p.speedMps, 0); assert.deepEqual(snap.vehicles[0]!.pose, p.pose);
  assert.equal(g.sim.queryLegalActions(g.state, p.id).interact?.kind, "dismount");
});

test("terminal result freezes vehicles and emits no late interaction; seated/owned records stay reciprocal", () => {
  const tuning = { ...IMMEDIATE_TUNING, timing: { ...IMMEDIATE_TUNING.timing, chaseTimeLimitMs: 300 } };
  const g = vehicleGame(vehicleArena("lift"), tuning); g.step([interact()]);
  for (let i = 0; i < 12; i++) g.step();
  const before = g.snapshot(); assert.equal(before.match.phase, "results"); g.events();
  for (let i = 0; i < 30; i++) g.step([interact(PLAYERS.ana, i + 2)]);
  const after = g.snapshot(); assert.deepEqual(after.vehicles, before.vehicles);
  assert.deepEqual(after.match.result, before.match.result); assert.deepEqual(g.events(), []);
});

test("authored city initializes the unique lift circuit, follows its ground slope and reaches a safe stop", () => {
  const g = vehicleGame(LISBON_CITY_WORLD); g.step();
  const s = toInternal(g.state), lift = s.vehicles.find(v => v.type === "lift")!;
  assert.equal(lift.availability, "available"); assert.equal(s.lifts.size, 1);
  const initial = structuredClone(lift.pose); let climbed = false, stopped = false;
  for (let i = 0; i < 3000 && s.match.phase === "chase"; i++) {
    g.step(); climbed ||= lift.pose.position.y > initial.position.y + 1;
    stopped ||= lift.speedMps === 0 && g.sim.readSerializableState(g.state).match.phase === "chase";
    if (climbed && stopped) break;
  }
  assert.ok(climbed); assert.ok(stopped, "real authored upper stop reached before result");
  assert.deepEqual(checkSnapshotConsistency(g.snapshot(), LISBON_CITY_WORLD, IMMEDIATE_TUNING), []);
});

test("mounted acceleration is elapsed-time deterministic, bicycle uphill is slower, and scooter coasts longer", async () => {
  const { roadMovementKernel } = await import("../src/movement/road.js");
  const { indexWorld } = await import("../src/movement/world-index.js");
  const run = (hz: number, mode: "bicycle" | "scooter", grade = 0, coast = false) => {
    const world = vehicleArena(mode), edge = world.edges[0]!;
    edge.centerline = [{ x: 0, y: 0, z: 0 }, { x: 0, y: grade * 100, z: 100 }];
    edge.lengthM = Math.hypot(100, grade * 100);
    let current: import("../src/movement/kernel.js").MovementState = { route: { edgeId: edge.id, distanceM: 10, laneIndex: 1, lateralOffsetM: 0 },
      locomotion: mode, speedMps: coast ? 7 : 0, stamina: 50 };
    const context = { world: indexWorld(world), tuning: IMMEDIATE_TUNING, dtMs: 1000 / hz };
    for (let i = 0; i < hz * 3; i++) current = roadMovementKernel(current,
      { forwardHeld: !coast, brakeHeld: false, sprintHeld: false, interactHeld: false, leftPressed: false, rightPressed: false }, context).state;
    return current;
  };
  for (const mode of ["bicycle", "scooter"] as const) {
    const a = run(30, mode), b = run(60, mode);
    assert.ok(Math.abs(a.route.distanceM - b.route.distanceM) < 1e-8);
    assert.ok(Math.abs(a.speedMps - b.speedMps) < 1e-8);
    assert.ok(a.stamina > 50);
  }
  assert.ok(run(30, "bicycle", 0.2).speedMps < run(30, "bicycle").speedMps);
  assert.equal(run(30, "bicycle", -0.2).speedMps, run(30, "bicycle").speedMps);
  assert.ok(run(30, "scooter", 0, true).route.distanceM > run(30, "bicycle", 0, true).route.distanceM);
});

test("single-lane sloped dismount clears horizontal cylinders, not just 3D point distance", () => {
  const world = vehicleArena(), edge = world.edges[0]!;
  edge.centerline = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 20, z: 40 }]; edge.lengthM = Math.hypot(40, 20); edge.laneOffsetsM = [0];
  for (const spawn of world.spawns) spawn.placement.laneIndex = 0;
  const g = vehicleGame(world); g.step([interact()]); g.step([interact(PLAYERS.ana, 2)]);
  const p = g.snapshot().players[0]!, v = g.snapshot().vehicles[0]!;
  assert.equal(p.locomotion, "onFoot");
  assert.ok(Math.hypot(p.pose.position.x - v.pose.position.x, p.pose.position.z - v.pose.position.z)
    >= IMMEDIATE_TUNING.vehicles.bodyRadiusM + IMMEDIATE_TUNING.movement.bodyRadiusM + IMMEDIATE_TUNING.movement.collisionSkinM);
});

test("departing mid-turn preserves parked connector geometry for the next rider", async () => {
  const { copyMovementMemory } = await import("../src/movement/kernel.js");
  const { branchPath, samplePath } = await import("../src/movement/path.js");
  const world = structuredClone(LISBON_CITY_WORLD), g = vehicleGame(world), s = toInternal(g.state);
  g.step();
  const p = s.players[0]!, next = s.players[1]!, vehicle = s.vehicles.find(v => v.type === "bicycle" && v.access === "public")!;
  const junction = s.world.junctionsByFromEdge.get(vehicle.route!.edgeId)!;
  const from = { ...vehicle.route!, distanceM: junction.window.startM };
  const branch = junction.branches.find(b => b.side !== "forward" && b.allowedModes.includes("bicycle"))!;
  const plan = branchPath(s.world, from, branch), memory = copyMovementMemory();
  memory.turn = { ...plan, junctionId: junction.id, distanceM: Math.min(3, plan.path.lengthM / 2) };
  p.route = from; p.pose = samplePath(plan.path, memory.turn.distanceM); p.locomotion = "bicycle"; p.vehicleId = vehicle.id;
  vehicle.ownerId = p.id; vehicle.availability = "inUse"; vehicle.route = structuredClone(from); vehicle.pose = structuredClone(p.pose);
  s.movementByPlayer.set(p.id, memory);
  forfeitPlayer(g.state, p.id);
  // Future-arrival fixture at the parked connector. The actual remount and following step use the real kernel.
  next.pose = structuredClone(vehicle.pose);
  const { advanceVehicleInteractions } = await import("../src/interactions/vehicles.js");
  advanceVehicleInteractions(s, new Set([next.id]));
  assert.equal(vehicle.ownerId, next.id);
  const before = structuredClone(vehicle.pose); g.step();
  assert.deepEqual(vehicle.pose, before);
  assert.equal(s.movementByPlayer.get(next.id)!.turn!.distanceM, memory.turn.distanceM);
});

test("authored lift loops continuously with bounded sweeps, visits both stops and fails closed without its route", async () => {
  const { advanceLifts } = await import("../src/vehicles/lift.js");
  const g = vehicleGame(LISBON_CITY_WORLD), s = toInternal(g.state), lift = s.vehicles.find(v => v.type === "lift")!;
  const stops = new Set<string>(); let wraps = 0, previousIndex = s.lifts.get(lift.id)!.index;
  for (let i = 0; i < 14000; i++) {
    s.match.tick++;
    const previous = structuredClone(lift.pose.position);
    advanceLifts(s);
    assert.ok(Math.hypot(lift.pose.position.x - previous.x, lift.pose.position.y - previous.y, lift.pose.position.z - previous.z)
      <= IMMEDIATE_TUNING.vehicles.liftSpeedMps * g.dt / 1000 + 1e-7, "no connector or loop teleport");
    const memory = s.lifts.get(lift.id)!;
    if (memory.index < previousIndex) wraps++;
    previousIndex = memory.index;
    if (lift.speedMps === 0) stops.add(`${Math.round(lift.pose.position.x)},${Math.round(lift.pose.position.z)}`);
  }
  assert.ok(wraps >= 2); assert.equal(stops.size, 2);
  const missing = structuredClone(LISBON_CITY_WORLD); missing.routes = missing.routes.filter(r => r.kind !== "lift");
  const disabled = vehicleGame(missing); disabled.step();
  assert.equal(disabled.snapshot().vehicles.find(v => v.type === "lift")!.availability, "unavailable");
});

test("mounted city travel refuses the authored foot-only arcade branch", () => {
  const world = structuredClone(LISBON_CITY_WORLD);
  const foot = world.edges.find(e => e.id === 'city-e-arcade-out')!;
  const source = world.edges.find(e => e.id === 'city-e-west-south-a-out')!;
  const junction = world.junctions.find(j => j.fromEdgeId === source.id)!;
  assert.ok(junction.branches.some(b => b.toEdgeId === foot.id));
  const placement = { edgeId: source.id, distanceM: junction.window.startM + 1, laneIndex: 1 };
  world.spawns.find(s => s.kind === 'player')!.placement = placement;
  world.spawns.find(s => s.kind === 'vehicle' && s.access === 'public' && s.vehicleType === 'bicycle')!.placement = placement;
  const g = vehicleGame(world); g.step([interact()]);
  const legal = g.sim.queryLegalActions(g.state, PLAYERS.ana);
  for (const option of [legal.left, legal.right]) assert.ok(option.kind !== 'turn' || option.toEdgeId !== foot.id);
  for (let i = 0; i < 180; i++) {
    g.step([input(PLAYERS.ana, i + 2, { forwardHeld: true, actions: [{ id: i + 2, kind: 'right' }] })]);
    assert.notEqual(g.snapshot().players[0]!.route!.edgeId, foot.id);
  }
});

test("all vehicle tuning rejects nonfinite/nonpositive values and unsupported seat counts at initialization", () => {
  for (const key of Object.keys(IMMEDIATE_TUNING.vehicles)) for (const invalid of [NaN, Infinity, -1, 0]) {
    const tuning = { ...IMMEDIATE_TUNING, vehicles: { ...IMMEDIATE_TUNING.vehicles, [key]: invalid } };
    assert.throws(() => vehicleGame(vehicleArena(), tuning), /vehicle tuning/, `${key}: ${invalid}`);
  }
  for (const seats of [1, 3, 2.5]) assert.throws(() => vehicleGame(vehicleArena(), {
    ...IMMEDIATE_TUNING, vehicles: { ...IMMEDIATE_TUNING.vehicles, liftPassengerSeats: seats },
  }), /vehicle tuning/);
});
