import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONFIG_VERSION, DEFAULT_TUNING, PROTOCOL_VERSION, PROTOCOL_LIMITS, type GameTuning } from '@stopthatguy/shared';
import { PredictionCheckpointReader } from '@stopthatguy/simulation/prediction/server';
import { toInternal } from '../packages/simulation/src/state.js';
import { game, sabotageArena, shove, input, PLAYERS, IMMEDIATE_TUNING } from './integration/batch6/sabotage/fixture.js';

test('sabotage advances config to provisional-6 without changing protocol; invalid and overflowing tuning is rejected', () => {
  assert.equal(CONFIG_VERSION, 'provisional-6'); assert.equal(DEFAULT_TUNING.configVersion, 'provisional-6'); assert.equal(PROTOCOL_VERSION, 2);
  for (const key of ['rangeM', 'cooldownMs', 'disruptionMs', 'protectionMs', 'facingHalfAngleDeg'] as const) {
    for (const value of [0, -1, NaN, Infinity]) {
      assert.throws(() => game(sabotageArena(), { ...IMMEDIATE_TUNING, sabotage: { ...IMMEDIATE_TUNING.sabotage, [key]: value } }), /sabotage tuning/);
    }
  }
  for (const key of ['attackerSpeedMultiplier', 'hitSpeedMultiplier', 'mountedHitSpeedMultiplier'] as const) {
    for (const value of [-.01, 1.01, NaN, Infinity]) assert.throws(() => game(sabotageArena(), {
      ...IMMEDIATE_TUNING, sabotage: { ...IMMEDIATE_TUNING.sabotage, [key]: value },
    }), /sabotage tuning/);
  }
  assert.throws(() => game(sabotageArena(), { ...IMMEDIATE_TUNING, sabotage: { ...IMMEDIATE_TUNING.sabotage, facingHalfAngleDeg: 181 } }), /sabotage tuning/);
  const tuning: GameTuning = { ...IMMEDIATE_TUNING, sabotage: { ...IMMEDIATE_TUNING.sabotage,
    disruptionMs: PROTOCOL_LIMITS.maxUint32 * 10, protectionMs: PROTOCOL_LIMITS.maxUint32 * 30 } };
  assert.throws(() => game(sabotageArena(), tuning), /sabotage tuning/);
});

test('checkpoints expose post-effect momentum, suppress stunned victims and resume only at recovery with consumed ACKs', () => {
  const g = game(), reader = new PredictionCheckpointReader(), s = toInternal(g.state);
  s.players[0]!.speedMps = 4;
  const applied = [{ ...shove(), forwardHeld: true }]; g.step(applied); reader.observe(g.state, applied);
  let checkpoint = reader.read(g.state);
  assert.equal(s.players[0]!.speedMps, 4 * IMMEDIATE_TUNING.sabotage.attackerSpeedMultiplier);
  assert.ok(checkpoint.players.some(p => p.playerId === PLAYERS.ana));
  assert.ok(!checkpoint.players.some(p => p.playerId === PLAYERS.bruno));
  const recover = s.players[1]!.status.stunnedUntilTick!;
  while (s.match.tick < recover) {
    const inputs = [input(PLAYERS.bruno, s.match.tick + 1, { actions: [{ id: s.match.tick + 1, kind: 'sabotage' }] })];
    g.step(inputs); reader.observe(g.state, inputs);
    checkpoint = reader.read(g.state);
    assert.equal(checkpoint.players.some(p => p.playerId === PLAYERS.bruno), s.match.tick === recover);
  }
  assert.equal(s.players[1]!.lastProcessedActionId, recover);
  assert.equal(checkpoint.tick, s.match.tick);
  // This is the shared simulation seam, not a claim about T028's unintegrated socket recovery.
  s.players[1]!.connection = 'disconnected'; g.step(); reader.observe(g.state, []);
  assert.ok(!reader.read(g.state).players.some(p => p.playerId === PLAYERS.bruno));
});
