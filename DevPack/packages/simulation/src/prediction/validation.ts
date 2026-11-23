import type { ServerSnapshot } from '@stopthatguy/shared';
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const exact = (v: unknown, keys: string[]) => object(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const number = (v: unknown, max = 1e6, min = 0) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const integer = (v: unknown, max = Number.MAX_SAFE_INTEGER) => number(v, max) && Number.isSafeInteger(v);
const text = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 128;
const point = (v: unknown) => exact(v, ['x', 'y', 'z']) && object(v) && [v.x, v.y, v.z].every(n => number(n, 1e6, -1e6));
const route = (v: unknown) => exact(v, ['edgeId', 'distanceM', 'laneIndex', 'lateralOffsetM']) && object(v)
  && text(v.edgeId) && number(v.distanceM) && integer(v.laneIndex, 256) && number(v.lateralOffsetM, 1000, -1000);
/** Structural/enclosing-state validation requires no world, and preserves old total decoder bounds. */
export function validPredictionEnvelope(snapshot: ServerSnapshot): boolean {
  const set: unknown = snapshot.prediction;
  if (!exact(set, ['version', 'tick', 'players']) || !object(set) || set.version !== 1 || set.tick !== snapshot.match.tick
    || !Array.isArray(set.players) || set.players.length > 6) return false;
  const seen = new Set<string>();
  for (const c of set.players) {
    if (!exact(c, ['playerId', 'input', 'motion']) || !object(c) || !text(c.playerId) || seen.has(c.playerId as string)) return false;
    seen.add(c.playerId as string);
    const player = snapshot.players.find(p => p.id === c.playerId);
    if (!player || snapshot.match.phase !== 'chase' || player.connection !== 'connected' || player.participation !== 'active'
      || player.locomotion !== 'onFoot' || player.vehicleId !== null || player.seatIndex !== null || !player.route
      || player.status.stunnedUntilTick !== null && player.status.stunnedUntilTick > snapshot.match.tick) return false;
    const input = c.input;
    if (!exact(input, ['sequence', 'appliedTick', 'held']) || !object(input) || !integer(input.sequence, 0xffffffff)
      || input.sequence === 0 || input.sequence !== player.lastProcessedInputSequence || !integer(input.appliedTick, snapshot.match.tick) || input.appliedTick === 0
      || !exact(input.held, ['forwardHeld', 'brakeHeld', 'sprintHeld', 'interactHeld']) || !object(input.held)
      || Object.values(input.held).some(v => typeof v !== 'boolean')) return false;
    const m = c.motion;
    if (!exact(m, ['staminaRecoveryMs', 'sprintExhausted', 'laneShift', 'bufferedTurn', 'turn']) || !object(m)
      || !number(m.staminaRecoveryMs, 60000) || typeof m.sprintExhausted !== 'boolean' || m.bufferedTurn !== null) return false;
    if (m.laneShift !== null && (!exact(m.laneShift, ['fromOffsetM', 'elapsedMs']) || !object(m.laneShift)
      || !number(m.laneShift.fromOffsetM, 1000, -1000) || !number(m.laneShift.elapsedMs, 10000))) return false;
    if (m.turn !== null) {
      const t = m.turn;
      if (!exact(t, ['junctionId', 'target', 'distanceM', 'points']) || !object(t) || !text(t.junctionId)
        || !route(t.target) || !number(t.distanceM, 4096) || !Array.isArray(t.points)
        || t.points.length < 2 || t.points.length > 64 || !t.points.every(point)) return false;
      let length = 0;
      for (let i = 1; i < t.points.length; i++) {
        const a = t.points[i - 1], b = t.points[i]; length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      }
      if (length > 4096 || (t.distanceM as number) > length + 1e-6) return false;
    }
  }
  return true;
}
