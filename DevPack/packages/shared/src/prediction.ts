import type { HeldControls } from './input.js';
import type { JunctionId, PlayerId } from './ids.js';
import type { RouteProgress } from './entities.js';
import type { Vec3 } from './geometry.js';

/** Optional server-output checkpoint v1. No client timestamp, command or authority input. */
export interface GroundedPredictionCheckpoint {
  playerId: PlayerId;
  input: {
    sequence: number;
    /** Actual first completed server step using this coalesced sequence. Not the sequence itself. */
    appliedTick: number;
    /** Effective controls at the enclosing completed step, including timeout neutralization. */
    held: HeldControls;
  };
  motion: {
    staminaRecoveryMs: number;
    sprintExhausted: boolean;
    laneShift: { fromOffsetM: number; elapsedMs: number } | null;
    /** Early buffering remains disabled. */
    bufferedTurn: null;
    turn: { junctionId: JunctionId; target: RouteProgress; distanceM: number; points: Vec3[] } | null;
  };
}
export interface PredictionCheckpointSet {
  version: 1;
  /** Matches the enclosing authoritative snapshot, after movement/effects for this tick. */
  tick: number;
  players: GroundedPredictionCheckpoint[];
}
