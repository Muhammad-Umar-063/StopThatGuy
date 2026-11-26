import { PROTOCOL_LIMITS, type PlayerId } from "@stopthatguy/shared";
import { releaseVehicle } from "../interactions/vehicles.js";
import { cancelCapture } from "../capture/capture.js";
import { toInternal, type SimulationState } from "../state.js";

/** Trusted room lifecycle only. Never accept these transitions from a player input. */
export function disconnectPlayer(state: SimulationState, playerId: PlayerId): void {
  const s = toInternal(state), player = s.playersById.get(playerId);
  if (!player) throw new RangeError(`unknown player ${playerId}`);
  if (player.connection === "left") return;
  player.connection = "disconnected";
  player.ready = false;
  cancelCapture(s, playerId, "ineligible");
  s.captureMotion.players.delete(playerId);
  const motion = s.movementByPlayer.get(playerId);
  if (motion) motion.bufferedTurn = null;
  // Cancel only this player's claim, without advancing any other interaction.
  for (const [id, claim] of s.borrowClaims) if (claim.playerId === playerId) {
    s.borrowClaims.delete(id);
    const item = s.interactables.find(i => i.type === "borrowPoint" && i.actorId === playerId);
    if (item) { item.state = "idle"; item.actorId = null; item.progress = 0; }
  }
}

/** Sequence restarts; action IDs stay monotonic even for discarded pre-drop edges. */
export function resumePlayer(state: SimulationState, playerId: PlayerId, actionFloor: number): void {
  if (!Number.isInteger(actionFloor) || actionFloor < 0 || actionFloor > PROTOCOL_LIMITS.maxUint32) throw new RangeError("invalid action floor");
  const player = toInternal(state).playersById.get(playerId);
  if (!player) throw new RangeError(`unknown player ${playerId}`);
  if (player.connection !== "disconnected") throw new Error("player is not recoverable");
  player.connection = "connected";
  player.lastProcessedInputSequence = 0;
  player.lastProcessedActionId = Math.max(player.lastProcessedActionId, actionFloor);
}

/** Explicit leave or expired recovery. Existing release preserves safe parked geometry. */
export function forfeitPlayer(state: SimulationState, playerId: PlayerId): void {
  const s = toInternal(state), player = s.playersById.get(playerId);
  if (!player) throw new RangeError(`unknown player ${playerId}`);
  releaseVehicle(s, player);
  player.connection = "left";
  player.participation = "forfeit";
  player.ready = false;
  player.speedMps = 0;
  s.captureMotion.players.delete(playerId);
  cancelCapture(s, playerId, "ineligible");
}
