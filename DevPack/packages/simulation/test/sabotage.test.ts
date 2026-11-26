import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brandId, type ColliderId, type GameTuning, type PlayerRecord, type ValidatedPlayerInput } from '@stopthatguy/shared';
import { checkSnapshotConsistency } from '@stopthatguy/test-support';
import { LISBON_CITY_WORLD } from '@stopthatguy/world';
import { forfeitPlayer } from '../src/index.js';
import { toInternal } from '../src/state.js';
import { poseOnRoute } from '../src/movement/geometry.js';
import { selectSabotageTarget } from '../src/sabotage/sabotage.js';
import { game, sabotageArena, shove, input, interact, IMMEDIATE_TUNING, PLAYERS } from '../../../tests/integration/batch6/sabotage/fixture.js';

function place(g: ReturnType<typeof game>, index: number, distanceM: number, offset = 0): PlayerRecord {
  const s = toInternal(g.state), player = s.players[index]!;
  player.route = { ...player.route!, distanceM, laneIndex: 1, lateralOffsetM: offset };
  player.pose = poseOnRoute(s.world, player.route);
  return player;
}
const shoves = (g: ReturnType<typeof game>) => g.events().filter(e => e.type === 'shoveResolved');

test('public X chooses one opponent, publishes a hit, and starts finite stun/recovery/cooldown deadlines', () => {
  const g = game(); assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).canSabotage, false);
  g.step([shove()]); const s = g.snapshot(), event = shoves(g);
  assert.equal(event.length, 1); assert.equal(event[0]!.targetId, PLAYERS.bruno); assert.equal(event[0]!.hit, true);
  const [attacker, victim] = s.players;
  assert.equal(attacker!.status.sabotageCooldownUntilTick, s.match.tick + Math.ceil(IMMEDIATE_TUNING.sabotage.cooldownMs / g.dt));
  assert.equal(victim!.status.stunnedUntilTick, s.match.tick + Math.ceil(IMMEDIATE_TUNING.sabotage.disruptionMs / g.dt));
  assert.equal(victim!.status.protectedUntilTick, victim!.status.stunnedUntilTick! + Math.ceil(IMMEDIATE_TUNING.sabotage.protectionMs / g.dt));
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).canSabotage, false);
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.bruno).canSabotage, false);
  assert.deepEqual(checkSnapshotConsistency(s, sabotageArena(), IMMEDIATE_TUNING), []);
});

test('a miss costs momentum and cooldown; retries, held X and fresh IDs cannot bypass it', () => {
  const g = game(), s = toInternal(g.state); place(g, 1, 20); s.players[0]!.speedMps = 4;
  g.step([{ ...shove(), forwardHeld: true }]);
  assert.equal(s.players[0]!.speedMps, 4 * IMMEDIATE_TUNING.sabotage.attackerSpeedMultiplier);
  assert.deepEqual(shoves(g).map(e => [e.hit, e.targetId]), [[false, null]]);
  const until = s.players[0]!.status.sabotageCooldownUntilTick!;
  for (let tick = s.match.tick + 1; tick < until; tick++) {
    g.step([shove(PLAYERS.ana, tick, tick)]);
    assert.deepEqual(shoves(g), []);
  }
  g.step([shove(PLAYERS.ana, 1, until)]); assert.deepEqual(shoves(g), [], 'old action stays consumed when cooldown ends');
  assert.equal(g.sim.queryLegalActions(g.state, PLAYERS.ana).canSabotage, true);
  g.step([input(PLAYERS.ana, until + 1, { interactHeld: true })]); assert.deepEqual(shoves(g), []);
  g.step([shove(PLAYERS.ana, until + 1, until + 2)]); assert.equal(shoves(g).length, 1);
});

test('target selection uses inclusive 3D range and facing, nearest distance then join order', () => {
  const g = game(); g.step(); const s = toInternal(g.state), a = s.players[0]!, b = s.players[1]!, c = s.players[2]!;
  const target = () => selectSabotageTarget(s, a)?.id ?? null;
  place(g, 1, 11.5); assert.equal(target(), b.id);
  b.pose.position.z += 1e-6; assert.equal(target(), null);
  b.pose.position = { ...a.pose.position, y: a.pose.position.y + 1.5 }; assert.equal(target(), b.id);
  b.pose.position.y += 1e-6; assert.equal(target(), null);
  place(g, 1, 11); a.pose.yaw = IMMEDIATE_TUNING.sabotage.facingHalfAngleDeg * Math.PI / 180; assert.equal(target(), b.id);
  a.pose.yaw += 1e-6; assert.equal(target(), null);
  a.pose.yaw = Math.PI; assert.equal(target(), null); a.pose.yaw = 0;
  place(g, 2, 10.5); assert.equal(target(), c.id);
  place(g, 2, 11); assert.equal(target(), b.id);
});

test('authored boxes/cylinders occlude torso LOS, including height; decorative camera proxies do not', () => {
  for (const shape of ['box', 'cylinder'] as const) {
    const world = sabotageArena(), g = game(world); g.step();
    const volume = shape === 'box' ? { shape, center: { x: 0, y: 0.9, z: 10.5 }, halfExtents: { x: 0.2, y: 0.8, z: 0.05 }, yaw: Math.PI / 4 }
      : { shape, center: { x: 0, y: 0.9, z: 10.5 }, radiusM: 0.2, heightM: 1.6 };
    world.colliders.push({ ...volume, id: brandId<ColliderId>('shove-blocker') });
    g.step([shove()]); assert.equal(shoves(g)[0]!.hit, false);
    world.cameraObstructions = world.colliders; world.colliders = [];
    const s = toInternal(g.state); s.players[0]!.status.sabotageCooldownUntilTick = null;
    g.step([shove(PLAYERS.ana, 2)]); assert.equal(shoves(g)[0]!.hit, true);
  }
});

test('protection cannot stack or extend; a different attacker can hit only at the exact expiry tick', () => {
  const g = game(); g.step([shove()]);
  assert.deepEqual(shoves(g).map(e => e.hit), [true]);
  place(g, 0, 5); place(g, 2, 10);
  g.step([shove(PLAYERS.carla)]); assert.deepEqual(shoves(g).map(e => e.hit), [false]);
  const s = toInternal(g.state), victim = s.players[1]!, stun = victim.status.stunnedUntilTick!, protection = victim.status.protectedUntilTick!;
  // Carla's first miss set her cooldown; isolate the protection boundary by giving her the normal eligible state.
  s.players[2]!.status.sabotageCooldownUntilTick = null;
  while (s.match.tick < protection - 1) g.step();
  assert.equal(victim.status.stunnedUntilTick, stun); assert.equal(victim.status.protectedUntilTick, protection);
  assert.equal(selectSabotageTarget(s, s.players[2]!), null);
  g.step([shove(PLAYERS.carla, 2)]); const second = shoves(g);
  assert.equal(second[0]!.targetId, victim.id); assert.equal(second[0]!.tick, protection);
});

test('simultaneous mutual attacks use stable join order regardless of input array order', () => {
  const outcomes = [false, true].map(reverse => {
    const g = game(); place(g, 1, 10);
    const commands = [shove(PLAYERS.ana), shove(PLAYERS.bruno)];
    g.step(reverse ? commands.reverse() : commands);
    return { events: shoves(g), players: g.snapshot().players };
  });
  assert.deepEqual(outcomes[0], outcomes[1]);
  assert.equal(outcomes[0]!.events.length, 1); assert.equal(outcomes[0]!.events[0]!.attackerId, PLAYERS.ana);
});

test('stun neutralizes fresh held/turn/sprint input without replaying a consumed direction after recovery', () => {
  const g = game(); g.step([shove()]); const s = toInternal(g.state), victim = s.players[1]!;
  const recover = victim.status.stunnedUntilTick!;
  for (let tick = 2; tick < recover; tick++) {
    g.step([input(victim.id, tick, { forwardHeld: true, sprintHeld: true,
      actions: [{ id: 2 * tick, kind: 'right' }, { id: 2 * tick + 1, kind: 'sabotage' }] })]);
    assert.equal(victim.speedMps, 0); assert.equal(victim.route!.laneIndex, 1);
    assert.equal(g.sim.queryLegalActions(g.state, victim.id).left.kind, 'none');
  }
  g.step([input(victim.id, recover, { forwardHeld: true, actions: [{ id: 2, kind: 'right' }] })]);
  assert.ok(victim.speedMps > 0, 'recovery uses current tick, not the previous tick'); assert.equal(victim.route!.laneIndex, 1);
  assert.equal(shoves(g).length, 1);
});

test('inactive, disconnected, passenger and stunned attackers cannot initiate; inactive/protected victims are skipped', () => {
  for (const state of ['arrested', 'forfeit', 'spectator', 'disconnected', 'left', 'passenger', 'stunned'] as const) {
    const g = game(), p = toInternal(g.state).players[0]!;
    if (['arrested', 'forfeit', 'spectator'].includes(state)) p.participation = state as PlayerRecord['participation'];
    else if (state === 'disconnected' || state === 'left') p.connection = state;
    else if (state === 'passenger') p.locomotion = 'passenger';
    else p.status.stunnedUntilTick = 100;
    g.step([shove()]); assert.deepEqual(shoves(g), [], state); assert.equal(p.status.sabotageCooldownUntilTick, null, state);
  }
  for (const participation of ['arrested', 'forfeit', 'spectator'] as const) {
    const g = game(); toInternal(g.state).players[1]!.participation = participation;
    g.step([shove()]); assert.equal(shoves(g)[0]!.hit, false, participation);
  }
});

test('mounted wobble reduces speed, coasts under neutral control and retains owner/route geometry', () => {
  for (const mode of ['bicycle', 'scooter'] as const) {
    const world = sabotageArena(mode), g = game(world); g.step([interact(PLAYERS.bruno)]);
    const s = toInternal(g.state), victim = s.players[1]!, vehicle = s.vehicles[0]!;
    victim.speedMps = 4;
    g.step([shove(), input(victim.id, 2, { forwardHeld: true })]);
    const impactSpeed = victim.speedMps;
    assert.ok(impactSpeed < 3 && impactSpeed > 1);
    assert.equal(vehicle.speedMps, impactSpeed); assert.equal(vehicle.ownerId, victim.id);
    for (let tick = 3; tick < victim.status.stunnedUntilTick!; tick++) {
      const before = victim.speedMps;
      g.step([input(victim.id, tick, { forwardHeld: true, actions: [{ id: tick, kind: 'right' }] })]);
      assert.ok(victim.speedMps <= before); assert.equal(victim.route!.laneIndex, 1);
      assert.equal(vehicle.speedMps, victim.speedMps); assert.equal(vehicle.ownerId, victim.id);
    }
    assert.deepEqual(checkSnapshotConsistency(g.snapshot(), world, IMMEDIATE_TUNING), []);
  }
});

test('passenger victim stays seated; lift speed/route and its other passenger are unchanged', () => {
  const world = sabotageArena('lift'), g = game(world), control = game(world);
  for (const current of [g, control]) { place(current, 2, 11); current.step([interact(PLAYERS.bruno), interact(PLAYERS.carla)]); }
  assert.equal(g.snapshot().vehicles[0]!.passengerIds.filter(Boolean).length, 2);
  g.step([shove(), shove(PLAYERS.bruno)]); control.step();
  assert.equal(shoves(g)[0]!.targetId, PLAYERS.bruno);
  const victim = g.snapshot().players[1]!;
  assert.equal(victim.locomotion, 'passenger'); assert.equal(victim.route, null); assert.equal(victim.seatIndex, 0);
  assert.deepEqual(g.snapshot().vehicles, control.snapshot().vehicles);
  assert.deepEqual(g.snapshot().players[2], control.snapshot().players[2], 'the second passenger is unaffected');
  for (let i = 0; i < 90; i++) { g.step(); control.step(); }
  assert.deepEqual(g.snapshot().vehicles, control.snapshot().vehicles);
  assert.deepEqual(g.snapshot().players[2], control.snapshot().players[2], 'the second passenger is unaffected');
});

test('grace retains mounted transport for many neutral-coast ticks and leaves disconnected riders vulnerable', () => {
  for (const mode of ['bicycle', 'scooter', 'lift'] as const) {
    const world = sabotageArena(mode), g = game(world); g.step([interact(PLAYERS.bruno)]);
    const s = toInternal(g.state), victim = s.players[1]!; victim.connection = 'disconnected';
    if (mode !== 'lift') victim.speedMps = 2;
    const vehicleId = victim.vehicleId, seat = victim.seatIndex;
    g.step([shove(), input(victim.id, 2, { forwardHeld: true, actions: [{ id: 2, kind: 'interact' }, { id: 3, kind: 'sabotage' }] })]);
    assert.equal(shoves(g)[0]!.targetId, victim.id);
    for (let i = 0; i < 120; i++) {
      g.step([input(victim.id, i + 3, { forwardHeld: true, sprintHeld: true, actions: [{ id: i + 4, kind: 'right' }] })]);
      assert.equal(victim.vehicleId, vehicleId); assert.equal(victim.seatIndex, seat);
    }
    if (mode !== 'lift') assert.equal(victim.speedMps, 0);
    assert.equal(victim.status.sabotageCooldownUntilTick, null);
    assert.deepEqual(checkSnapshotConsistency(g.snapshot(), world, IMMEDIATE_TUNING), []);
    forfeitPlayer(g.state, victim.id); assert.equal(victim.vehicleId, null);
  }
});

test('hit cancels capture on its completion tick and prevents same-tick vehicle interaction', () => {
  const world = sabotageArena('bicycle'), edge = world.edges[0]!;
  for (const spawn of world.spawns) spawn.placement.distanceM = edge.lengthM - (spawn.kind === 'robber' ? 0 : spawn.kind === 'player' ? 1 : 2);
  const g = game(world); g.step([input(PLAYERS.bruno, 1, { actions: [{ id: 1, kind: 'capture' }] })]);
  assert.ok(g.events().some(e => e.type === 'captureStarted'));
  const s = toInternal(g.state), deadline = s.captureAttempts.get(PLAYERS.bruno)!.completionTick;
  while (s.match.tick < deadline - 1) g.step();
  g.step([shove(), interact(PLAYERS.bruno, 2)]);
  const events = g.events(); assert.ok(events.some(e => e.type === 'captureCancelled' && e.reason === 'stunned'));
  assert.equal(g.snapshot().match.result, null); assert.equal(s.players[1]!.vehicleId, null);
});

test('timers have equivalent elapsed durations at30/60Hz and rematch/results cannot carry an old attack', () => {
  for (const hz of [30, 60]) {
    const tuning: GameTuning = { ...IMMEDIATE_TUNING, timing: { ...IMMEDIATE_TUNING.timing, simulationHz: hz, chaseTimeLimitMs: 2500 } };
    const g = game(sabotageArena(), tuning); g.step([shove()]); const initial = g.snapshot(), a = initial.players[0]!, b = initial.players[1]!;
    assert.ok(Math.abs((b.status.stunnedUntilTick! - initial.match.tick) * g.dt - tuning.sabotage.disruptionMs) < 1e-9);
    assert.ok(Math.abs((b.status.protectedUntilTick! - b.status.stunnedUntilTick!) * g.dt - tuning.sabotage.protectionMs) < 1e-9);
    assert.ok(Math.abs((a.status.sabotageCooldownUntilTick! - initial.match.tick) * g.dt - tuning.sabotage.cooldownMs) < 1e-9);
    while (!g.snapshot().match.result) g.step(); g.events(); const result = g.snapshot().match.result;
    for (let i = 0; i < 15; i++) g.step([shove(PLAYERS.ana, i + 2)]);
    assert.deepEqual(g.events(), []); assert.deepEqual(g.snapshot().match.result, result);
    const fresh = game(sabotageArena(), tuning); fresh.step([shove()]); assert.equal(shoves(fresh).length, 1);
  }
});

test('authored city supports normal input lane approach and a shove without modifying world geometry/spawns', () => {
  const g = game(LISBON_CITY_WORLD); g.step();
  g.step([input(PLAYERS.ana, 1, { actions: [{ id: 1, kind: 'right' }] })]);
  for (let i = 0; i < 12; i++) g.step();
  g.step([shove(PLAYERS.ana, 2)]);
  assert.equal(shoves(g)[0]!.targetId, PLAYERS.bruno);
  assert.deepEqual(checkSnapshotConsistency(g.snapshot(), LISBON_CITY_WORLD, IMMEDIATE_TUNING), []);
});

test('hit on the borrow completion tick cancels the claim without mounting or reusing its consumed press', () => {
  const world = sabotageArena('scooter'), source = world.spawns.find(s => s.kind === 'vehicle')!;
  assert.equal(source.kind, 'vehicle'); if (source.kind !== 'vehicle') throw new Error('vehicle fixture');
  source.access = 'borrowable'; source.borrowSource = 'consentingAdultNpc';
  const g = game(world); g.step([interact(PLAYERS.bruno)]); const s = toInternal(g.state);
  const deadline = [...s.borrowClaims.values()][0]!.completesAtTick;
  while (s.match.tick < deadline - 1) g.step();
  g.step([shove(), interact(PLAYERS.bruno, 1, 2)]);
  assert.equal(shoves(g)[0]!.targetId, PLAYERS.bruno); assert.equal(s.borrowClaims.size, 0);
  assert.equal(s.interactables[0]!.state, 'idle'); assert.equal(s.vehicles[0]!.ownerId, null);
  for (let i = 0; i < 90; i++) g.step();
  assert.equal(s.vehicles[0]!.ownerId, null);
});

test('shove momentum cannot retroactively qualify this tick for capture', () => {
  const world = sabotageArena(), edge = world.edges[0]!; edge.speedLimitMps = 3.5;
  for (const spawn of world.spawns) spawn.placement.distanceM = spawn.kind === 'robber' ? edge.lengthM : edge.lengthM - 1;
  const g = game(world), s = toInternal(g.state); s.players[0]!.speedMps = 3.5;
  g.step([input(PLAYERS.ana, 1, { forwardHeld: true, actions: [{ id: 1, kind: 'sabotage' }, { id: 2, kind: 'capture' }] })]);
  assert.ok(s.players[0]!.speedMps < IMMEDIATE_TUNING.capture.maxRelativeSpeedMps);
  assert.ok(Math.hypot(s.captureMotion.players.get(PLAYERS.ana)!.x, s.captureMotion.players.get(PLAYERS.ana)!.z) > IMMEDIATE_TUNING.capture.maxRelativeSpeedMps);
  assert.equal(g.events().some(e => e.type === 'captureStarted'), false);
});

test('stun keeps an active swept lane shift and authored turn continuous', async () => {
  const lane = game(); lane.step([input(PLAYERS.bruno, 1, { actions: [{ id: 1, kind: 'right' }] })]);
  lane.step([shove()]); const ls = toInternal(lane.state), victim = ls.players[1]!;
  assert.ok(victim.status.stunnedUntilTick); assert.ok(ls.movementByPlayer.get(victim.id)!.laneShift);
  let offset = victim.route!.lateralOffsetM;
  for (let i = 0; i < 12; i++) {
    lane.step(); const next = victim.route!.lateralOffsetM;
    assert.ok(next >= offset && next - offset < .5); offset = next;
  }
  assert.equal(victim.route!.laneIndex, 2); assert.equal(offset, 2);
  const { branchPath, samplePath } = await import('../src/movement/path.js');
  const { copyMovementMemory } = await import('../src/movement/kernel.js');
  const { advanceSabotage } = await import('../src/sabotage/sabotage.js');
  const g = game(LISBON_CITY_WORLD); g.step(); const s = toInternal(g.state), p = s.players[1]!, attacker = s.players[0]!;
  const junction = s.world.junctionsByFromEdge.get(p.route!.edgeId)!;
  const from = { ...p.route!, distanceM: junction.window.startM };
  const branch = junction.branches.find(b => b.side !== 'forward' && b.allowedModes.includes('foot'))!;
  const plan = branchPath(s.world, from, branch), memory = copyMovementMemory();
  memory.turn = { ...plan, junctionId: junction.id, distanceM: Math.min(1, plan.path.lengthM / 2) };
  p.route = from; p.pose = samplePath(plan.path, memory.turn.distanceM); p.speedMps = 2;
  s.movementByPlayer.set(p.id, memory); attacker.pose = structuredClone(p.pose);
  // Boundary fixture seeds a real authored connector, then uses the production effect and fixed-step kernel.
  advanceSabotage(s, new Set([attacker.id])); assert.equal(shoves(g)[0]!.targetId, p.id);
  const before = structuredClone(p.pose); g.step([input(p.id, 2, { actions: [{ id: 2, kind: 'left' }], forwardHeld: true })]);
  assert.ok(s.movementByPlayer.get(p.id)!.turn); assert.deepEqual(s.movementByPlayer.get(p.id)!.turn!.path, plan.path);
  assert.ok(Math.hypot(p.pose.position.x - before.position.x, p.pose.position.z - before.position.z) < .1);
});

test('mounted attacker pays momentum on its owned vehicle and cannot bypass cooldown by dismounting', () => {
  for (const mode of ['bicycle', 'scooter'] as const) {
    const g = game(sabotageArena(mode)); g.step([interact(PLAYERS.bruno)]);
    place(g, 0, 12); const s = toInternal(g.state), attacker = s.players[1]!, vehicle = s.vehicles[0]!;
    attacker.speedMps = .5;
    g.step([shove(PLAYERS.bruno, 2)]);
    assert.equal(shoves(g)[0]!.targetId, PLAYERS.ana);
    assert.equal(vehicle.speedMps, attacker.speedMps); assert.equal(vehicle.ownerId, attacker.id);
    const cooldown = attacker.status.sabotageCooldownUntilTick;
    g.step([interact(PLAYERS.bruno, 3)]); assert.equal(attacker.locomotion, 'onFoot');
    g.step([shove(PLAYERS.bruno, 4)]); assert.deepEqual(shoves(g), []);
    assert.equal(attacker.status.sabotageCooldownUntilTick, cooldown);
  }
});

test('one-player practice uses the same sabotage cooldown and never treats the robber as a player target', async () => {
  const { createSimulation } = await import('../src/index.js');
  const { makeSetup } = await import('./helpers.js');
  const sim = createSimulation(), setup = makeSetup({ world: sabotageArena(), tuning: IMMEDIATE_TUNING,
    mode: 'practice', participants: [{ playerId: PLAYERS.ana, nickname: 'Ana', joinOrder: 0 }] });
  const state = sim.createInitialState(setup); sim.step(state, [shove()], 1000 / IMMEDIATE_TUNING.timing.simulationHz);
  const event = sim.collectEvents(state).find(e => e.type === 'shoveResolved')!;
  assert.equal(event.hit, false); assert.equal(event.targetId, null);
  assert.ok(sim.readSerializableState(state).players[0]!.status.sabotageCooldownUntilTick);
});
