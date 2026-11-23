// Browser-safe: no private simulation introspection, RNG, AI, capture, room or transport imports.
import type { GroundedPredictionCheckpoint, PlayerRecord, Pose, RouteProgress } from '@stopthatguy/shared';
import { copyMovementMemory, type MovementContext, type MovementState } from '../movement/kernel.js';
import { poseOnRoute } from '../movement/geometry.js';
import { validMovementMemory } from '../movement/memory.js';
import { branchPath, makePolyline, samplePath } from '../movement/path.js';
import { isPathClear, sweepBody } from '../collision/index.js';
import { movementBody } from '../movement/road.js';
export { roadMovementKernel } from '../movement/road.js';
export { indexWorld } from '../movement/world-index.js';
export type { MovementContext, MovementInput, MovementState } from '../movement/kernel.js';

const distance = (a: Pose['position'], b: Pose['position']) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const nearPose = (a: Pose, b: Pose) => distance(a.position, b.position) < 1e-5
  && Math.abs(Math.atan2(Math.sin(a.yaw - b.yaw), Math.cos(a.yaw - b.yaw))) < 1e-5;
export type PresentationBody = 'onFoot' | 'bicycle' | 'scooter' | 'lift';
export function safePresentationSegment(from: Pose, to: Pose, context: MovementContext, body: PresentationBody = 'onFoot'): boolean {
  const dimensions = body === 'lift'
    ? { ...movementBody(context), radiusM: context.tuning.vehicles.liftBodyRadiusM }
    : movementBody(context, body);
  return sweepBody(from.position, to.position, context.world.world.colliders, dimensions).fraction === 1;
}
/** Restore exact known memory, never infer/reset missing fields to a plausible default. */
export function restoreGroundedPrediction(player: PlayerRecord, checkpoint: GroundedPredictionCheckpoint, context: MovementContext): MovementState | null {
  try {
    if (player.id !== checkpoint.playerId || player.locomotion !== 'onFoot' || player.participation !== 'active'
      || player.connection !== 'connected' || player.vehicleId !== null || player.seatIndex !== null || !player.route
      || player.lastProcessedInputSequence !== checkpoint.input.sequence) return null;
    const validRoute = (route: RouteProgress) => {
      const edge = context.world.edges.get(route.edgeId)?.edge;
      return edge?.allowedModes.includes('foot') && route.distanceM >= 0 && route.distanceM <= edge.lengthM + 1e-6
        && Number.isInteger(route.laneIndex) && edge.laneOffsetsM[route.laneIndex] !== undefined
        && Number.isFinite(route.lateralOffsetM) && route.lateralOffsetM >= Math.min(...edge.laneOffsetsM) - 1e-6
        && route.lateralOffsetM <= Math.max(...edge.laneOffsetsM) + 1e-6;
    };
    if (!validRoute(player.route) || player.stamina > context.tuning.movement.staminaMax || player.speedMps > context.tuning.movement.sprintSpeedMps + 1e-6) return null;
    const raw = checkpoint.motion;
    if (raw.bufferedTurn !== null || raw.staminaRecoveryMs > context.tuning.movement.staminaRecoveryDelayMs + 1e-6) return null;
    if (raw.laneShift) {
      const offsets = context.world.edges.get(player.route.edgeId)!.edge.laneOffsetsM;
      const { fromOffsetM, elapsedMs } = raw.laneShift;
      const offset = fromOffsetM + (offsets[player.route.laneIndex]! - fromOffsetM) * elapsedMs / context.tuning.movement.laneShiftMs;
      if (raw.turn || fromOffsetM < Math.min(...offsets) || fromOffsetM > Math.max(...offsets)
        || Math.abs(offset - player.route.lateralOffsetM) > 1e-5) return null;
    }
    const turn = raw.turn ? { junctionId: raw.turn.junctionId, distanceM: raw.turn.distanceM,
      target: { ...raw.turn.target }, path: makePolyline(raw.turn.points) } : null;
    const motion = { ...raw, turn };
    if (!validMovementMemory(motion, context)) return null;
    if (turn) {
      const junction = context.world.junctionsByFromEdge.get(player.route.edgeId);
      const branch = junction?.branches.find(b => b.toEdgeId === turn.target.edgeId && b.allowedModes.includes('foot'));
      if (!junction || junction.id !== turn.junctionId || !branch || !validRoute(turn.target)) return null;
      const expected = branchPath(context.world, player.route, branch);
      if (expected.target.laneIndex !== turn.target.laneIndex || expected.target.edgeId !== turn.target.edgeId
        || Math.abs(expected.target.distanceM - turn.target.distanceM) > 1e-5
        || Math.abs(expected.target.lateralOffsetM - turn.target.lateralOffsetM) > 1e-5
        || expected.path.points.length !== turn.path.points.length
        || turn.path.points.some((p, i) => distance(p, expected.path.points[i]!) > 1e-5)
        || !nearPose(samplePath(turn.path, turn.distanceM), player.pose)
        || !isPathClear(turn.path.points, context.world.world.colliders, movementBody(context))) return null;
    } else if (!nearPose(poseOnRoute(context.world, player.route), player.pose)) return null;
    return { route: { ...player.route }, speedMps: player.speedMps, stamina: player.stamina,
      locomotion: 'onFoot', motion: copyMovementMemory(motion) };
  } catch { return null; }
}

export { validPredictionEnvelope } from './validation.js';

/** Remote route interpolation/extrapolation: connectors without full public memory hold. */
export function routePresentationPose(a: { pose: Pose; route: RouteProgress | null }, b: { pose: Pose; route: RouteProgress | null }, t: number, context: MovementContext, body: PresentationBody = 'onFoot'): Pose | null {
  if (!a.route || !b.route || a.route.edgeId !== b.route.edgeId) return null;
  const edge = context.world.edges.get(a.route.edgeId)?.edge;
  if (!edge || !nearPose(poseOnRoute(context.world, a.route), a.pose) || !nearPose(poseOnRoute(context.world, b.route), b.pose)) return null;
  const distanceM = a.route.distanceM + (b.route.distanceM - a.route.distanceM) * t;
  const lateralOffsetM = a.route.lateralOffsetM + (b.route.lateralOffsetM - a.route.lateralOffsetM) * t;
  if (distanceM < 0 || distanceM > edge.lengthM || lateralOffsetM < Math.min(...edge.laneOffsetsM) || lateralOffsetM > Math.max(...edge.laneOffsetsM)) return null;
  const pose = poseOnRoute(context.world, { ...b.route, distanceM, lateralOffsetM });
  return safePresentationSegment(t > 1 ? b.pose : a.pose, pose, context, body) ? pose : null;
}
