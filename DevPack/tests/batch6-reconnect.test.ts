import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NEUTRAL_HELD_CONTROLS } from '@stopthatguy/shared';
import { disconnectPlayer, forfeitPlayer, resumePlayer } from '@stopthatguy/simulation';
import { PredictionCheckpointReader } from '@stopthatguy/simulation/prediction/server';
import { toInternal } from '../packages/simulation/src/state.js';
import { vehicleGame, interact, input, PLAYERS } from './integration/batch5/vehicles/fixture.js';
import { PlayerInputBuffer } from '../apps/server/src/validation/player-input.js';
import { ClientInputQueue } from '../apps/client/src/network/input.js';

test('resume fences accepted but unprocessed actions and missing held input; sequence alone restarts', () => {
  const buffer = new PlayerInputBuffer(PLAYERS.ana, 250);
  assert.equal(buffer.accept({ ...NEUTRAL_HELD_CONTROLS, forwardHeld: true, sequence: 99, clientTimeMs: null, actions: [{ id: 37, kind: 'interact' }] }, 100), 'accepted');
  buffer.clear(); assert.equal(buffer.actionFloor, 37);
  buffer.resume();
  assert.equal(buffer.accept({ ...NEUTRAL_HELD_CONTROLS, sequence: 1, clientTimeMs: null, actions: [{ id: 37, kind: 'interact' }] }, 200), 'accepted');
  assert.deepEqual(buffer.sample(201)?.actions, []); assert.equal(buffer.sample(201)?.forwardHeld, false);
  assert.equal(buffer.accept({ ...NEUTRAL_HELD_CONTROLS, forwardHeld: true, sequence: 2, clientTimeMs: null, actions: [{ id: 38, kind: 'right' }] }, 300), 'accepted');
  assert.equal(buffer.sample(551)?.forwardHeld, false); assert.equal(buffer.sample(552)?.actions.length, 0);
  const queue = new ClientInputQueue(); queue.sample({ ...NEUTRAL_HELD_CONTROLS, forwardHeld: true }, [{ id: 38, kind: 'right' }], 1); queue.next(1, 30, 250);
  queue.resume(37); queue.sample(NEUTRAL_HELD_CONTROLS, [{ id: 38, kind: 'right' }], 2);
  const next = queue.next(3, 30, 250)!; assert.equal(next.sequence, 1); assert.deepEqual(next.actions, []); assert.equal(next.forwardHeld, false);
});

test('trusted disconnect retains transport/stamina/status/geometry and invalidates local action state; forfeit releases once', () => {
  {
    const f = vehicleGame();
    f.step(); f.step([interact()]); const s = toInternal(f.state), p = s.playersById.get(PLAYERS.ana)!;
    assert.equal(p.locomotion, 'bicycle'); p.speedMps = 4; p.stamina = 53; p.status.protectedUntilTick = 100;
    const vehicle = p.vehicleId, memory = structuredClone(s.movementByPlayer.get(p.id));
    disconnectPlayer(f.state, p.id); assert.equal(p.connection, 'disconnected'); assert.equal(p.vehicleId, vehicle); assert.equal(p.speedMps, 4); assert.equal(p.stamina, 53); assert.equal(p.status.protectedUntilTick, 100);
    assert.deepEqual(s.movementByPlayer.get(p.id), memory);
    resumePlayer(f.state, p.id, 45); assert.equal(p.connection, 'connected'); assert.equal(p.lastProcessedActionId, 45); assert.equal(p.lastProcessedInputSequence, 0);
    assert.throws(() => resumePlayer(f.state, p.id, 0));
    forfeitPlayer(f.state, p.id); forfeitPlayer(f.state, p.id);
    assert.equal(p.connection, 'left'); assert.equal(p.participation, 'forfeit'); assert.equal(p.vehicleId, null);
    assert.equal(s.vehicles.find(v => v.id === vehicle)!.ownerId, null); assert.throws(() => resumePlayer(f.state, p.id, 0));
  }
});

test('checkpoint reset never reuses old applied tick for a repeated sequence number', () => {
  const f = vehicleGame(), reader = new PredictionCheckpointReader(); f.step();
  const first = input(PLAYERS.ana, 1, { forwardHeld: true }); f.step([first]); reader.observe(f.state, [first]);
  const old = reader.read(f.state).players.find(p => p.playerId === PLAYERS.ana)!; assert.ok(old);
  disconnectPlayer(f.state, PLAYERS.ana); reader.reset(PLAYERS.ana); assert.ok(!reader.read(f.state).players.some(p => p.playerId === PLAYERS.ana));
  resumePlayer(f.state, PLAYERS.ana, 0); f.step(); reader.observe(f.state, []); assert.ok(!reader.read(f.state).players.some(p => p.playerId === PLAYERS.ana));
  f.step([first]); reader.observe(f.state, [first]); const next = reader.read(f.state).players.find(p => p.playerId === PLAYERS.ana)!;
  assert.ok(next.input.appliedTick > old.input.appliedTick); assert.equal(next.input.sequence, 1);
});
