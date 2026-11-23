import type { PredictionCheckpointSet } from './prediction.js';
import type { AuthoritativeSnapshot } from './entities.js';
import type { PlayerId } from './ids.js';
import type { LegalActions } from './simulation.js';

/** Server output only. These queries describe the enclosing snapshot's exact tick.
 * Visibility is unobstructed torso-to-torso LOS through authored gameplay colliders,
 * independent of camera framing, range and capture readiness. No attempt progress.
 */
export interface ServerChaseCue {
  playerId: PlayerId;
  legalActions: LegalActions;
  robberVisible: boolean;
}

/** Optional additive protocol-2 metadata. Older producers omit it (unknown cues).
 * The simulation's serializable state and all client commands remain unchanged.
 */
export interface ServerSnapshot extends AuthoritativeSnapshot {
  chaseCues?: ServerChaseCue[];
  /** Optional versioned, bounded, same-tick grounded movement checkpoints (T022). */
  prediction?: PredictionCheckpointSet;
}
