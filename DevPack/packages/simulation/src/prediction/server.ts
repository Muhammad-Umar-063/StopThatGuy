// SERVER ONLY. This module must never enter a client import graph.
import { NEUTRAL_HELD_CONTROLS, type GroundedPredictionCheckpoint, type PredictionCheckpointSet, type ValidatedPlayerInput } from '@stopthatguy/shared';
import { toInternal, type SimulationState } from '../state.js';
import { validPredictionEnvelope } from './validation.js';
import { restoreGroundedPrediction } from './index.js';

export class PredictionCheckpointReader {
  private inputs = new Map<string, GroundedPredictionCheckpoint['input']>();
  /** Invalidate checkpoints across trusted lifecycle transitions; never reuse a prior epoch. */
  reset(playerId: string): void { this.inputs.delete(playerId); }
  /** Call only after a successful completed step, with inputs actually sampled for that step. */
  observe(state: SimulationState, applied: readonly ValidatedPlayerInput[]): void {
    const s = toInternal(state);
    for (const player of s.players) {
      if (player.connection !== 'connected' || player.participation !== 'active') { this.inputs.delete(player.id); continue; }
      const input = applied.find(i => i.playerId === player.id);
      const previous = this.inputs.get(player.id);
      if (!input && !previous) continue;
      const sequence = player.lastProcessedInputSequence;
      this.inputs.set(player.id, { sequence, appliedTick: input && previous?.sequence !== sequence ? s.match.tick : previous?.appliedTick ?? 0,
        held: input && player.connection === 'connected' && player.participation === 'active'
          ? { forwardHeld: input.forwardHeld, brakeHeld: input.brakeHeld, sprintHeld: input.sprintHeld, interactHeld: input.interactHeld }
          : { ...NEUTRAL_HELD_CONTROLS } });
    }
  }
  read(state: SimulationState): PredictionCheckpointSet {
    const s = toInternal(state), players: GroundedPredictionCheckpoint[] = [];
    if (s.match.phase === 'chase') for (const player of s.players) {
      const motion = s.movementByPlayer.get(player.id), input = this.inputs.get(player.id);
      if (player.connection !== 'connected' || player.participation !== 'active' || !motion || !input || motion.bufferedTurn || s.captureAttempts.has(player.id)
        || player.status.stunnedUntilTick !== null && player.status.stunnedUntilTick > s.match.tick
        || motion.turn && (motion.turn.path.points.length < 2 || motion.turn.path.points.length > 64)) continue;
      const checkpoint: GroundedPredictionCheckpoint = { playerId: player.id, input: { ...input, held: { ...input.held } }, motion: {
        staminaRecoveryMs: motion.staminaRecoveryMs, sprintExhausted: motion.sprintExhausted,
        laneShift: motion.laneShift ? { ...motion.laneShift } : null, bufferedTurn: null,
        turn: motion.turn ? { junctionId: motion.turn.junctionId, distanceM: motion.turn.distanceM,
          target: { ...motion.turn.target }, points: motion.turn.path.points.map(p => ({ ...p })) } : null,
      } };
      if (validPredictionEnvelope({ match: s.match, players: [player], robber: null, vehicles: [], police: [], interactables: [],
        prediction: { version: 1, tick: s.match.tick, players: [checkpoint] } })
        && restoreGroundedPrediction(player, checkpoint, { world: s.world, tuning: s.tuning, dtMs: s.fixedDeltaMs })) players.push(checkpoint);
    }
    return { version: 1, tick: s.match.tick, players };
  }
}
