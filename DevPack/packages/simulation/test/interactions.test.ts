import assert from "node:assert/strict";
import { test } from "node:test";
import { brandId, type ColliderId, type Spawn } from "@stopthatguy/shared";
import { forfeitPlayer } from "../src/index.js";
import { toInternal } from "../src/state.js";
import { vehicleArena, vehicleGame, input, interact, IMMEDIATE_TUNING, PLAYERS } from "../../../tests/integration/batch5/vehicles/fixture.js";

function borrowWorld() {
  const world = vehicleArena("scooter");
  const spawn = world.spawns.find(s => s.kind === "vehicle") as Extract<Spawn, { kind: "vehicle" }>;
  spawn.access = "borrowable"; spawn.borrowSource = "consentingAdultNpc";
  return world;
}

test("consenting source exchange is reserved atomically, timed on server, and cannot be stolen by a later press", () => {
  const g = vehicleGame(borrowWorld()); g.step([interact(PLAYERS.bruno), interact(PLAYERS.ana)]);
  const item = g.snapshot().interactables.find(i => i.type === "borrowPoint")!;
  assert.equal(item.state, "inProgress"); assert.equal(item.actorId, PLAYERS.ana);
  assert.equal(g.snapshot().vehicles[0]!.ownerId, null);
  const ticks = Math.ceil(IMMEDIATE_TUNING.vehicles.borrowMs / g.dt);
  for (let i = 1; i <= ticks; i++) {
    g.step([interact(PLAYERS.bruno, i + 1)]);
    assert.equal(g.snapshot().vehicles[0]!.ownerId, i === ticks ? PLAYERS.ana : null);
  }
  assert.equal(g.snapshot().interactables[0]!.state, "used");
  assert.equal(g.events().filter(e => e.type === "mounted").length, 1);
  assert.equal(g.snapshot().players[0]!.status.wanted, false);
});

test("borrow cancellation releases reservation on departure or leaving range; no auto-mount/replayed press", () => {
  for (const leave of ["departure", "range"] as const) {
    const g = vehicleGame(borrowWorld()); g.step([interact()]);
    if (leave === "departure") forfeitPlayer(g.state, PLAYERS.ana);
    else for (let i = 0; i < 50; i++) g.step([input(PLAYERS.ana, i + 2, { forwardHeld: true })]);
    for (let i = 0; i < 30; i++) g.step();
    assert.equal(g.snapshot().vehicles[0]!.ownerId, null);
    assert.equal(g.snapshot().interactables[0]!.state, "idle");
    g.step([interact(PLAYERS.bruno)]);
    assert.equal(g.snapshot().interactables[0]!.actorId, PLAYERS.bruno);
  }
});

test("shop vehicles and unmarked borrow sources never grant ownership", () => {
  for (const access of ["shop", "borrowable"] as const) {
    const world = vehicleArena("scooter"), spawn = world.spawns.find(s => s.kind === "vehicle")!;
    if (spawn.kind === "vehicle") spawn.access = access;
    const g = vehicleGame(world); g.step([interact()]);
    assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).interact, null);
    for (let i = 0; i < 100; i++) g.step();
    assert.equal(g.snapshot().vehicles[0]!.ownerId, null);
    assert.equal(g.events().some(e => e.type === "mounted" || e.type === "theftDetected"), false);
  }
});

test("range, LOS, participation and mounted path permissions reject interaction at the authority boundary", () => {
  for (const kind of ["range", "wall", "arrested", "disconnected", "stunned", "footOnly"] as const) {
    const world = vehicleArena(), g = vehicleGame(world), s = toInternal(g.state), player = s.players[0]!;
    if (kind === "range") { player.route!.distanceM = 2; }
    if (kind === "wall") world.colliders.push({ id: brandId<ColliderId>("mount-wall"), shape: "box", center: { x: 0, y: 1, z: 10 }, halfExtents: { x: 0.1, y: 1, z: 0.01 }, yaw: 0 });
    if (kind === "arrested") player.participation = "arrested";
    if (kind === "disconnected") player.connection = "disconnected";
    if (kind === "stunned") player.status.stunnedUntilTick = 100;
    if (kind === "footOnly") world.edges[0]!.allowedModes = ["foot"];
    g.step([interact()]);
    assert.equal(g.snapshot().vehicles[0]!.ownerId, null, kind);
    assert.equal(g.sim.queryLegalActions(g.state, player.id).interact, null, kind);
  }
});

test("blocked dismount is rejected without clearing reciprocal ownership, then succeeds when space opens", () => {
  const world = vehicleArena(), g = vehicleGame(world); g.step([interact()]);
  world.colliders.push({ id: brandId<ColliderId>("blocked-exit"), shape: "cylinder", center: { x: 0, y: 1, z: 10 }, radiusM: 2, heightM: 2 });
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).interact, null);
  g.step([interact(PLAYERS.ana, 2)]); assert.equal(g.snapshot().vehicles[0]!.ownerId, PLAYERS.ana);
  world.colliders = []; g.step([interact(PLAYERS.ana, 3)]);
  assert.equal(g.snapshot().vehicles[0]!.ownerId, null); assert.equal(g.snapshot().players[0]!.locomotion, "onFoot");
});

test("moving rider must brake before completing capture; mounted capture retains reciprocal vehicle state", () => {
  const world = vehicleArena(), g = vehicleGame(world); g.step([interact()]);
  let sequence = 2;
  while (g.snapshot().players[0]!.route!.distanceM < 35) g.step([input(PLAYERS.ana, sequence++, { forwardHeld: true })]);
  assert.ok(g.snapshot().players[0]!.speedMps > IMMEDIATE_TUNING.capture.maxMountedSpeedMps);
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).canCapture, false);
  do { g.step([input(PLAYERS.ana, sequence++, { brakeHeld: true })]); } while (g.snapshot().players[0]!.speedMps > 0);
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).canCapture, true);
  g.step([input(PLAYERS.ana, sequence, { actions: [{ id: 2, kind: "capture" }] })]);
  for (let i = 0; i < 12; i++) g.step();
  assert.equal(g.snapshot().match.result?.winnerId, PLAYERS.ana);
  assert.equal(g.snapshot().players[0]!.locomotion, "bicycle");
  assert.equal(g.snapshot().vehicles[0]!.ownerId, PLAYERS.ana);
});

test("mount cancels an active capture and consumes only the new E edge", () => {
  const world = vehicleArena(), edge = world.edges[0]!;
  for (const spawn of world.spawns) spawn.placement.distanceM = edge.lengthM - (spawn.kind === "robber" ? 0 : 1);
  const g = vehicleGame(world); g.step([input(PLAYERS.ana, 1, { actions: [{ id: 1, kind: "capture" }] })]);
  assert.ok(g.events().some(e => e.type === "captureStarted"));
  g.step([interact(PLAYERS.ana, 2)]);
  assert.deepEqual(g.events().map(e => e.type), ["captureCancelled", "mounted"]);
  for (let i = 0; i < 15; i++) g.step();
  assert.equal(g.snapshot().match.result, null);
});
