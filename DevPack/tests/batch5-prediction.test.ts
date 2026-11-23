import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIXTURE_CHASE_SNAPSHOT } from '@stopthatguy/test-support';
import { RemoteHistory } from '../apps/client/src/presentation/interpolation.js';

function frame(tick: number, z = tick / 3) {
  const snapshot = structuredClone(FIXTURE_CHASE_SNAPSHOT); snapshot.match.tick = tick;
  for (const p of snapshot.players) { p.pose.position = { x: 0, y: 0, z }; p.pose.yaw = 0; }
  if (snapshot.robber) snapshot.robber.pose.position = { x: 2, y: 0, z };
  for (const v of snapshot.vehicles) v.pose.position = { x: 4, y: 0, z };
  return snapshot;
}
test('remote history interpolates all remote types, bounds extrapolation and holds on stalls', () => {
  const history = new RemoteHistory(1000 / 30, () => true);
  const first = frame(300), last = frame(303);
  assert.ok(history.push(first, 1000)); assert.ok(history.push(last, 1100));
  const halfway = history.sample(1150)!;
  assert.equal(halfway.players[0]!.pose.position.z, 100.5);
  assert.equal(halfway.players[0]!.source, 'interpolated');
  assert.equal(halfway.robber!.pose.position.z, 100.5);
  assert.ok(halfway.vehicles.every(v => v.pose.position.z === 100.5));
  assert.equal(history.sample(1250)!.players[0]!.pose.position.z, 101.5);
  assert.equal(history.sample(1300)!.players[0]!.pose.position.z, 102);
  assert.equal(history.sample(5000)!.players[0]!.pose.position.z, 102);
  assert.equal(history.sample(5000)!.stale, true);
  assert.deepEqual(last, frame(303));
  halfway.players[0]!.pose.position.z = 999; assert.notEqual(history.sample(1150)!.players[0]!.pose.position.z, 999);
});
test('remote history rejects duplicates/reordering and caps retained snapshots', () => {
  const history = new RemoteHistory(1000 / 30, () => true);
  for (let i = 0; i < 80; i++) history.push(frame(300 + i), 1000 + i * 34);
  assert.equal(history.size, 32); assert.equal(history.push(frame(378), 4000), false);
  assert.equal(history.push(frame(379), 4000), false);
  assert.equal(history.push(frame(380), 900), false);
  history.clear(); assert.equal(history.size, 0); assert.equal(history.sample(0), null);
});
test('remote interpolation never smooths through walls, route changes or authoritative mode/results transitions', () => {
  const history = new RemoteHistory(1000 / 30, (a, b) => a.position.z <= 100.25 && b.position.z <= 100.25);
  history.push(frame(300), 1000); history.push(frame(303), 1100);
  assert.notEqual(history.sample(1150)!.players[0]!.pose.position.z, 100.5, 'blocked chord is not rendered');
  const mounted = frame(306); mounted.players[0]!.locomotion = 'bicycle';
  history.push(mounted, 1200); assert.equal(history.sample(1200)!.players[0]!.pose.position.z, 102);
  const movedRoute = frame(309); movedRoute.players[0]!.route!.edgeId = 'another-route' as never;
  history.push(movedRoute, 1300); assert.equal(history.sample(1300)!.players[0]!.pose.position.z, 103);
  const result = frame(310); result.match.phase = 'results'; history.push(result, 1334);
  assert.equal(history.size, 1); assert.equal(history.sample(1400)!.players[0]!.source, 'authoritative');
});

import { NEUTRAL_HELD_CONTROLS } from '@stopthatguy/shared';
import { InputTimeline } from '../apps/client/src/presentation/timeline.js';
test('input replay retains the ACK anchor and respects elapsed held time, not one tick per frame', () => {
  const timeline = new InputTimeline(), held = { ...NEUTRAL_HELD_CONTROLS, forwardHeld: true };
  timeline.sample(held, [], 0); timeline.recordSent({ ...held, sequence: 5, actions: [], clientTimeMs: null }, 0);
  timeline.sample(NEUTRAL_HELD_CONTROLS, [], 90);
  timeline.acknowledge(5, 0); assert.equal(timeline.sentAt(5), 0);
  const replay = timeline.replay(0, 1000 / 30, 5, 1000 / 30, held, 250);
  assert.deepEqual(replay.map(i => i.forwardHeld), [true, false, false, false, false]);
  assert.equal(timeline.diagnostics().sent, 1);
});
test('edge batching binds first carrying frames, ACKs deduplicate, and clear never revives edges', () => {
  const timeline = new InputTimeline();
  const edges = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, kind: 'left' as const }));
  timeline.sample(NEUTRAL_HELD_CONTROLS, edges, 0);
  timeline.recordSent({ ...NEUTRAL_HELD_CONTROLS, sequence: 1, actions: edges.slice(0, 8), clientTimeMs: null }, 10);
  timeline.acknowledge(1, 8);
  assert.equal(timeline.diagnostics().edges, 1);
  assert.equal(timeline.replay(10, 50, 1, 1000 / 30, NEUTRAL_HELD_CONTROLS, 250)[0]!.leftPressed, false);
  timeline.recordSent({ ...NEUTRAL_HELD_CONTROLS, sequence: 2, actions: edges.slice(8), clientTimeMs: null }, 60);
  assert.deepEqual(timeline.replay(10, 50, 2, 1000 / 30, NEUTRAL_HELD_CONTROLS, 250).map(i => i.leftPressed), [true, false]);
  timeline.clear(); timeline.sample(NEUTRAL_HELD_CONTROLS, edges, 100);
  assert.equal(timeline.diagnostics().edges, 0); assert.equal(timeline.sentAt(2), null);
});
test('remote jitter retains finite poses under reordered frames and does not smooth ownership teleports', () => {
  const history = new RemoteHistory(1000 / 30, () => true);
  let accepted = 0;
  for (const [tick, at] of [[300, 1000], [302, 1060], [301, 1080], [305, 1180], [304, 1190], [308, 1230]] as const) if (history.push(frame(tick), at)) accepted++;
  assert.equal(accepted, 4);
  for (const hz of [30, 60, 144]) for (let time = 1230; time < 1500; time += 1000 / hz) {
    const view = history.sample(time)!;
    assert.ok(view.players.every(p => Number.isFinite(p.pose.position.z)));
    assert.ok(view.players[0]!.pose.position.z <= 104);
  }
  const ownership = frame(311, 500);
  for (const v of ownership.vehicles) v.ownerId = ownership.players[0]!.id;
  history.push(ownership, 1330);
  assert.ok(history.sample(1330)!.vehicles.every(v => v.pose.position.z === 500 && v.source === 'authoritative'));
});
test('timeline neutralizes missing samples and bounds pressure/clock reversal without resurrecting cleared anchors', () => {
  const timeline = new InputTimeline(), held = { ...NEUTRAL_HELD_CONTROLS, forwardHeld: true };
  timeline.sample(held, [], 0); timeline.recordSent({ ...held, sequence: 1, actions: [], clientTimeMs: null }, 0);
  assert.equal(timeline.replay(0, 300, 1, 1000 / 30, held, 250)[0]!.forwardHeld, false);
  assert.equal(timeline.sample(held, [], -1), false); assert.equal(timeline.sentAt(1), null);
  for (let i = 2; i <= 66; i++) timeline.recordSent({ ...held, sequence: i, actions: [], clientTimeMs: null }, i * 34);
  assert.equal(timeline.diagnostics().sent, 0);
  assert.equal(timeline.sentAt(65), null);
});

import { PoseCorrection } from '../apps/client/src/presentation/correction.js';
test('small correction damping is frame-rate independent and never sweeps through a wall or disconnected route', () => {
  const pose = (z: number) => ({ position: { x: 0, y: 0, z }, yaw: 0 });
  const outputs = [30, 60, 144].map(hz => {
    const smoother = new PoseCorrection(() => true); smoother.apply(pose(1), 'street', 0); smoother.rebase(pose(0), 'street');
    let out = pose(0); for (let i = 0; i < hz; i++) out = smoother.apply(pose(0), 'street', 1000 / hz); return out.position.z;
  });
  assert.ok(Math.abs(outputs[0]! - outputs[2]!) < 1e-10);
  const blocked = new PoseCorrection((a, b) => a.position.z <= .5 && b.position.z <= .5 || a.position.z >= .5 && b.position.z >= .5);
  blocked.apply(pose(1), 'street', 0); blocked.rebase(pose(0), 'street'); assert.equal(blocked.apply(pose(0), 'street', 16).position.z, 0);
  const route = new PoseCorrection(() => true); route.apply(pose(1), 'street', 0); route.rebase(pose(0), 'unconnected');
  assert.equal(route.apply(pose(0), 'unconnected', 16).position.z, 0);
  route.rebase(pose(.5), 'unconnected'); assert.equal(route.apply(pose(.5), 'unconnected', 16, true).position.z, .5);
});

test('older phase snapshots cannot reopen history after a later terminal frame', () => {
  const history = new RemoteHistory(1000 / 30, () => true);
  const result = frame(350); result.match.phase = 'results'; history.push(result, 1500);
  assert.equal(history.push(frame(340), 1600), false);
  assert.equal(history.sample(1600)!.players[0]!.pose.position.z, 350 / 3);
});

import { createFixtureSimulationSetup, FIXTURE_WORLD } from '@stopthatguy/test-support';
import { DEFAULT_TUNING, type WorldData, type InputFrame, type ServerSnapshot, type ValidatedPlayerInput } from '@stopthatguy/shared';
import { createSimulation, getFixedDeltaMs } from '@stopthatguy/simulation';
import { PredictionCheckpointReader } from '@stopthatguy/simulation/prediction/server';
import { indexWorld, restoreGroundedPrediction, roadMovementKernel, safePresentationSegment } from '@stopthatguy/simulation/prediction';
import { toInternal } from '../packages/simulation/src/state.js';
import { poseOnRoute } from '../packages/simulation/src/movement/geometry.js';
import { branchPath, samplePath } from '../packages/simulation/src/movement/path.js';
import { PlayerInputBuffer } from '../apps/server/src/validation/player-input.js';
import { decodeSnapshot } from '../apps/client/src/network/decode.js';
import { MovementPresentation } from '../apps/client/src/presentation/index.js';
const forward = { ...NEUTRAL_HELD_CONTROLS, forwardHeld: true };
function simulationFixture(world: WorldData = FIXTURE_WORLD) {
  const setup = createFixtureSimulationSetup({ world });
  setup.tuning = { ...DEFAULT_TUNING, timing: { ...DEFAULT_TUNING.timing, countdownMs: 0, introMs: 0 } };
  const sim = createSimulation(), state = sim.createInitialState(setup), reader = new PredictionCheckpointReader();
  const dt = getFixedDeltaMs(setup.tuning), id = sim.readSerializableState(state).players[0]!.id;
  const context = { world: indexWorld(setup.world), tuning: setup.tuning, dtMs: dt };
  const snapshot = (): ServerSnapshot => ({ ...sim.readSerializableState(state), prediction: reader.read(state) });
  const step = (inputs: ValidatedPlayerInput[] = []) => { sim.step(state, inputs, dt); reader.observe(state, inputs); return snapshot(); };
  step(); return { setup, sim, state, reader, dt, id, context, snapshot, step };
}
function input(sequence: number, held = forward, actions: InputFrame['actions'] = []): InputFrame {
  return { ...held, sequence, actions, clientTimeMs: null };
}

test('post-step checkpoints bind only sampled coalesced sequences; repeats keep first applied tick and refresh timeout-held state', () => {
  const f = simulationFixture(), buffer = new PlayerInputBuffer(f.id, 250);
  assert.equal(f.snapshot().prediction!.players.length, 0, 'no fabricated tick0 anchor');
  buffer.accept(input(1), 10); buffer.accept(input(2), 15);
  const first = f.step([buffer.sample(20)!]), c = first.prediction!.players[0]!;
  assert.equal(c.input.sequence, 2); assert.equal(c.input.appliedTick, first.match.tick);
  const repeat = f.step([buffer.sample(50)!]); assert.equal(repeat.prediction!.players[0]!.input.appliedTick, c.input.appliedTick);
  const timeout = f.step([buffer.sample(300)!]).prediction!.players[0]!;
  assert.equal(timeout.input.appliedTick, c.input.appliedTick); assert.deepEqual(timeout.input.held, NEUTRAL_HELD_CONTROLS);
  c.input.held.forwardHeld = false; assert.equal(repeat.prediction!.players[0]!.input.held.forwardHeld, true);
});

test('checkpoint restores exact next-step lane/turn/stamina memory and rejects disconnected connector geometry', () => {
  for (const variant of ['lane', 'turn', 'exhausted'] as const) {
    const f = simulationFixture(), s = toInternal(f.state), p = s.players.find(p => p.id === f.id)!;
    if (variant === 'turn') {
      const j = f.setup.world.junctions.find(j => j.branches.some(b => b.side === 'left' && b.allowedModes.includes('foot')))!;
      const edge = f.context.world.edges.get(j.fromEdgeId)!.edge;
      p.route = { edgeId: edge.id, distanceM: j.window.startM, laneIndex: 0, lateralOffsetM: edge.laneOffsetsM[0]! };
      const path = branchPath(f.context.world, p.route, j.branches.find(b => b.side === 'left')!);
      s.movementByPlayer.set(f.id, { staminaRecoveryMs: 123, sprintExhausted: false, laneShift: null, bufferedTurn: null,
        turn: { ...path, junctionId: j.id, distanceM: .05 } });
      p.pose = samplePath(path.path, .05);
    } else if (variant === 'exhausted') {
      p.stamina = 0; s.movementByPlayer.set(f.id, { staminaRecoveryMs: 123, sprintExhausted: true, laneShift: null, bufferedTurn: null, turn: null });
    }
    const actions: InputFrame['actions'] = variant === 'lane' ? [{ id: 1, kind: 'right' }] : [];
    const snap = f.step([{ playerId: f.id, ...input(1, { ...forward, sprintHeld: variant === 'exhausted' }, actions) }]);
    const player = snap.players.find(p => p.id === f.id)!, cp = snap.prediction!.players.find(p => p.playerId === f.id);
    assert.ok(cp, `missing ${variant} checkpoint`);
    if (variant === 'lane') assert.ok(cp.motion.laneShift);
    if (variant === 'turn') assert.ok(cp.motion.turn);
    if (variant === 'exhausted') assert.ok(cp.motion.sprintExhausted);
    const restored = restoreGroundedPrediction(player, cp, f.context); assert.ok(restored);
    const predicted = roadMovementKernel(restored, { ...forward, leftPressed: false, rightPressed: false }, f.context);
    const next = f.step([{ playerId: f.id, ...input(2) }]).players.find(p => p.id === f.id)!;
    assert.deepEqual(predicted.pose, next.pose); assert.deepEqual(predicted.state.route, next.route);
    assert.equal(predicted.state.stamina, next.stamina);
    assert.deepEqual(predicted.state.motion, toInternal(f.state).movementByPlayer.get(f.id));
    if (cp.motion.turn) {
      const bad = structuredClone(cp); bad.motion.turn!.points[0]!.x += 2;
      assert.equal(restoreGroundedPrediction(player, bad, f.context), null);
      const drift = structuredClone(player); drift.pose.position.x += .1;
      assert.equal(restoreGroundedPrediction(drift, cp, f.context), null);
    }
  }
});

test('decoder rejects malformed/binding/path v1 data and permits absent/valid unknown versions only as disabled', () => {
  const f = simulationFixture(), s = f.step([{ playerId: f.id, ...input(1) }]);
  const decode = (value: unknown) => decodeSnapshot(JSON.stringify(value), s.match.versions, f.id, f.context);
  assert.deepEqual(decode(s), s);
  for (const change of [
    (s: any) => s.prediction.tick++, (s: any) => s.prediction.players[0].input.appliedTick = 0,
    (s: any) => s.prediction.players[0].input.appliedTick = s.match.tick + 1,
    (s: any) => s.prediction.players[0].input.sequence++, (s: any) => s.prediction.players[0].playerId = 'other',
    (s: any) => s.prediction.players.push(s.prediction.players[0]),
    (s: any) => s.prediction.players[0].motion.bufferedTurn = {},
    (s: any) => s.prediction.players[0].motion.laneShift = { fromOffsetM: 0, elapsedMs: 9999 },
    (s: any) => s.players[0].pose.position.x += 1,
    ...[null, '2', {}, -1, 0, 1.5].map(version => (s: any) => s.prediction.version = version),
  ]) { const bad = structuredClone(s); change(bad); assert.throws(() => decode(bad)); }
  const missing = structuredClone(s); delete missing.prediction; assert.equal(decode(missing).prediction, undefined);
  const unknown = { ...s, prediction: { version: 2 } }; assert.equal(decode(unknown).prediction, undefined);
});

test('local replay uses the post-step +1 anchor, stays within seven steps and fences suspend/session/clock/unsupported state', () => {
  const f = simulationFixture(), view = new MovementPresentation(f.setup.world, f.setup.tuning);
  view.accept(f.snapshot(), f.id, 0); view.input(forward, [], 1); view.sent(input(1), 1);
  const s = f.step([{ playerId: f.id, ...input(1) }]), before = structuredClone(s);
  view.accept(s, f.id, 101);
  const p = view.sample(101)!.local!; assert.equal(p.replaySteps, 2);
  const expected = restoreGroundedPrediction(s.players[0]!, s.prediction!.players[0]!, f.context)!;
  let next = roadMovementKernel(expected, { ...forward, leftPressed: false, rightPressed: false }, f.context);
  next = roadMovementKernel(next.state, { ...forward, leftPressed: false, rightPressed: false }, f.context);
  assert.deepEqual(p.pose, next.pose); assert.deepEqual(s, before);
  assert.equal(view.sample(1 + f.dt + 249)!.local!.replaySteps, 7);
  view.suspend(); assert.equal(view.sample(290)!.local!.source, 'authoritative'); assert.equal(view.diagnostics().sent, 0);
  view.accept(s, f.id, 300); assert.equal(view.sample(310)!.local!.source, 'authoritative', 'old ACK cannot revive anchors');
  view.reset(); view.accept(f.snapshot(), f.id, 320); view.input(forward, [], 321); view.sent(input(1), 321);
  assert.equal(view.diagnostics().sent, 1, 'new session may restart sequences');
  assert.equal(view.sample(200), null); assert.equal(view.diagnostics().sent, 0);
  view.accept(s, f.id, 201); view.input(forward, [], 202); view.sent(input(2), 202); assert.equal(view.diagnostics().sent, 1);
  const unsupported = structuredClone(s); delete unsupported.prediction; view.accept(unsupported, f.id, 203);
  assert.equal(view.diagnostics().checkpoint, false); assert.equal(view.diagnostics().sent, 0);
  view.dispose(); assert.equal(view.sample(1000), null); assert.equal(view.diagnostics().history, 0);
});

test('100/200ms RTT with jitter/reordering/stall stays bounded and frame-rate independent using the real kernel', () => {
  const results: number[] = [];
  for (const rtt of [100, 200]) for (const hz of [30, 60, 144]) {
    const f = simulationFixture(), view = new MovementPresentation(f.setup.world, f.setup.tuning), buffer = new PlayerInputBuffer(f.id, 250);
    const incoming: { at: number; value: InputFrame }[] = [], outgoing: { at: number; value: ServerSnapshot }[] = [];
    view.accept(f.snapshot(), f.id, 0);
    let seq = 0, serverAt = f.dt, sampleAt = 0, sendAt = 0, predictedFrames = 0, rendered = 0;
    // 1ms deterministic event scheduler, independent render frequency. A hold/release is timed locally.
    for (let now = 1; now <= 1600; now++) {
      if (now >= sampleAt) { view.input(now < 1100 ? forward : NEUTRAL_HELD_CONTROLS, [], now); sampleAt += 1000 / 60; }
      if (now >= sendAt) { const value = input(++seq, now < 1100 ? forward : NEUTRAL_HELD_CONTROLS); view.sent(value, now);
        incoming.push({ at: now + rtt / 2 + [0, 9, -8, 3][seq % 4]!, value }); sendAt += 50; }
      for (const q of incoming.filter(q => q.at <= now)) buffer.accept(q.value, now);
      for (let i = incoming.length - 1; i >= 0; i--) if (incoming[i]!.at <= now) incoming.splice(i, 1);
      if (now >= serverAt) { const sampled = buffer.sample(now), value = f.step(sampled ? [sampled] : []);
        if (value.match.tick % 3 === 0) outgoing.push({ at: now + rtt / 2 + (value.match.tick % 9 === 0 ? 120 : 0), value }); serverAt += f.dt; }
      for (const q of outgoing.filter(q => q.at <= now).sort((a, b) => a.at - b.at)) view.accept(q.value, f.id, now);
      for (let i = outgoing.length - 1; i >= 0; i--) if (outgoing[i]!.at <= now) outgoing.splice(i, 1);
      if (now >= rendered * 1000 / hz) { rendered++; const p = view.sample(now)!.local!;
        if (p.source === 'predicted') predictedFrames++;
        assert.ok(p.replaySteps <= 7); assert.ok(Number.isFinite(p.pose.position.z));
        const authority = f.snapshot().players[0]!.pose;
        assert.ok(Math.hypot(p.pose.position.x - authority.position.x, p.pose.position.z - authority.position.z) < 2);
      }
    }
    assert.ok(predictedFrames > 3, `prediction not exercised at RTT=${rtt}, hz=${hz}`);
    results.push(view.sample(1600, true)!.local!.pose.position.z);
    const stalled = view.sample(2500)!; assert.equal(stalled.local!.source, 'authoritative'); assert.equal(stalled.stale, true);
    assert.equal(view.diagnostics().sent, 0); view.dispose();
  }
  for (const offset of [0, 3]) assert.ok(Math.max(...results.slice(offset, offset + 3)) - Math.min(...results.slice(offset, offset + 3)) < 1e-8);
});

import { decodeSnapshot as legacyDecode } from './integration/batch5/prediction/legacy-decode.js';
import { LISBON_CITY_WORLD } from '@stopthatguy/world';
import { MatchSimulation } from '../apps/server/src/adapters/match-simulation.js';
test('maximum six-player/64-point envelope fits the complete accepted legacy decoder without raising size/tree/depth limits', () => {
  const setup = createFixtureSimulationSetup({ world: LISBON_CITY_WORLD, seed: 4 });
  setup.tuning = { ...DEFAULT_TUNING, timing: { ...DEFAULT_TUNING.timing, countdownMs: 0, introMs: 0 } };
  const host = new MatchSimulation(setup, () => {}); host.advance(getFixedDeltaMs(setup.tuning));
  const s = host.snapshot(); delete s.chaseCues;
  s.players = Array.from({ length: 6 }, (_, i) => ({ ...structuredClone(s.players[0]!), id: `player-${i}` as never,
    lastProcessedInputSequence: 1, lastProcessedActionId: 0 })); s.match.hostId = s.players[0]!.id;
  s.prediction = { version: 1, tick: s.match.tick, players: s.players.map(p => ({ playerId: p.id,
    input: { sequence: 1, appliedTick: 1, held: { ...forward } },
    motion: { staminaRecoveryMs: 0, sprintExhausted: false, laneShift: null, bufferedTurn: null,
      turn: { junctionId: 'j'.repeat(128) as never, target: { ...p.route! }, distanceM: 0,
        points: Array.from({ length: 64 }, (_, i) => ({ x: 999999.1234567 - i, y: -999999.1234567, z: 999999.1234567 - i })) } },
  })) };
  const raw = JSON.stringify(s); assert.ok(raw.length < 262144);
  assert.deepEqual(legacyDecode(raw, s.match.versions, s.players[0]!.id), s);
  assert.deepEqual(decodeSnapshot(raw, s.match.versions, s.players[0]!.id), s, 'bounded structural validation before explicit world validation');
  s.prediction.players[0]!.motion.turn!.points.push({ x: 0, y: 0, z: 0 });
  assert.throws(() => decodeSnapshot(JSON.stringify(s), s.match.versions, s.players[0]!.id));
});

import { routePresentationPose } from '@stopthatguy/simulation/prediction';
test('malformed lane origin/offset/turn combinations fail explicit world validation', () => {
  const f=simulationFixture(),s=f.step([{playerId:f.id,...input(1)}]),p=s.players[0]!,c=s.prediction!.players[0]!;
  for(const shift of [{fromOffsetM:1000,elapsedMs:0},{fromOffsetM:0,elapsedMs:0}]) {
    const bad=structuredClone(c);bad.motion.laneShift=shift;
    assert.equal(restoreGroundedPrediction(p,bad,f.context),null);
    const wire=structuredClone(s);wire.prediction!.players[0]=bad;
    assert.throws(()=>decodeSnapshot(JSON.stringify(wire),s.match.versions,f.id,f.context));
  }
});
test('authored route extrapolation holds at endpoints and follows bends without cutting outside the route', () => {
  const f=simulationFixture(),edge=f.setup.world.edges[0]!;
  const entity=(d:number)=>{const route={edgeId:edge.id,distanceM:d,laneIndex:0,lateralOffsetM:edge.laneOffsetsM[0]!};return{route,pose:poseOnRoute(f.context.world,route)};};
  assert.equal(routePresentationPose(entity(edge.lengthM-.2),entity(edge.lengthM-.1),3,f.context),null);
  const a=entity(1),b=entity(2),candidate=routePresentationPose(a,b,.5,f.context);
  assert.deepEqual(candidate,entity(1.5).pose);
  b.pose.position.x+=3;assert.equal(routePresentationPose(a,b,.5,f.context),null,'unknown connector/teleport holds');
});
test('same-tick remote forfeit replaces authority without extending interpolation time', () => {
  const h=new RemoteHistory(1000/30,()=>true);h.push(frame(300),1000);h.push(frame(303),1100);
  const left=frame(303);left.players[0]!.connection='left';left.players[0]!.participation='forfeit';
  assert.equal(h.push(left,1200),true);assert.equal(h.size,2);
  const sample=h.sample(1400)!;assert.equal(sample.players[0]!.source,'authoritative');assert.equal(sample.players[0]!.pose.position.z,101);assert.equal(sample.stale,true);
});


test('local replay and correction respect a real collision volume without moving authority', () => {
  const seed=simulationFixture(),start=seed.snapshot().players[0]!.pose.position,world=structuredClone(FIXTURE_WORLD);
  // Explicit rule fixture: wall across the starting road, not shared city geometry.
  world.colliders.push({id:'prediction-wall' as never,shape:'box',center:{x:start.x,y:start.y+.9,z:start.z+1.1},halfExtents:{x:5,y:1,z:.1},yaw:0});
  const f=simulationFixture(world),view=new MovementPresentation(world,f.setup.tuning);
  toInternal(f.state).players[0]!.speedMps=f.setup.tuning.movement.runSpeedMps;
  view.accept(f.snapshot(),f.id,0);view.input(forward,[],1);view.sent(input(1),1);
  const snapshot=f.step([{playerId:f.id,...input(1)}]),copy=structuredClone(snapshot);
  view.accept(snapshot,f.id,100);
  for(let now=100;now<280;now+=1000/144){const rendered=view.sample(now)!.local!.pose;
    assert.ok(safePresentationSegment(snapshot.players[0]!.pose,rendered,f.context));
    assert.ok(rendered.position.z<start.z+1.1);
  }
  assert.ok(view.sample(280)!.local!.pose.position.z>start.z+.5,'actually reaches the wall sweep');
  assert.deepEqual(snapshot,copy);view.dispose();
});

test('remote presentation respects bicycle and lift footprints, not pedestrian clearance',()=>{
  const world=structuredClone(FIXTURE_WORLD);
  world.colliders=[{id:'clearance-wall' as never,shape:'box',center:{x:.7,y:1,z:2},halfExtents:{x:.1,y:1,z:1},yaw:0}];
  const context={world:indexWorld(world),tuning:DEFAULT_TUNING,dtMs:1000/30};
  const a={position:{x:0,y:0,z:0},yaw:0},b={position:{x:0,y:0,z:2},yaw:0};
  assert.equal(safePresentationSegment(a,b,context,'onFoot'),true);
  assert.equal(safePresentationSegment(a,b,context,'bicycle'),false);
  assert.equal(safePresentationSegment(a,b,context,'lift'),false);
  const seen=new Set<string>();
  const history=new RemoteHistory(1000/30,(a,b,e)=>{seen.add(e.body);return e.body==='onFoot';});
  const first=frame(300),last=frame(303);
  first.players[0]!.locomotion='bicycle';last.players[0]!.locomotion='bicycle';
  history.push(first,1000);history.push(last,1100);
  const shown=history.sample(1250)!;
  assert.equal(shown.players[0]!.source,'authoritative');
  assert.ok(shown.vehicles.every(v=>v.source==='authoritative'));
  assert.ok(seen.has('bicycle')&&seen.has('lift'));
});
