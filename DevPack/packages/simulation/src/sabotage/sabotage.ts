import type { PlayerId, PlayerRecord } from "@stopthatguy/shared";
import { emit } from "../match/progression.js";
import { entersVolume } from "../robber/volume.js";
import type { InternalState } from "../state.js";

/** All effects are server-tick deadlines. No queued attack can survive a drop or recovery. */
export function isStunned(s: InternalState, player: PlayerRecord): boolean {
  return (player.status.stunnedUntilTick ?? 0) > s.match.tick;
}

/** A legal attempt may miss; eligibility does not disclose or trust a client-selected target. */
export function canAttemptSabotage(s: InternalState, attacker: PlayerRecord): boolean {
  return s.match.phase === "chase" && s.match.result === null && attacker.participation === "active"
    && attacker.connection === "connected" && attacker.locomotion !== "passenger" && attacker.route !== null
    && !isStunned(s, attacker) && (attacker.status.sabotageCooldownUntilTick ?? 0) <= s.match.tick;
}

function targetDistance(s: InternalState, attacker: PlayerRecord, target: PlayerRecord): number | null {
  if (target.id === attacker.id || target.participation !== "active" || target.connection === "left"
    || isStunned(s, target) || (target.status.protectedUntilTick ?? 0) > s.match.tick) return null;
  const from = attacker.pose.position, to = target.pose.position;
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const distance = Math.hypot(dx, dy, dz), horizontal = Math.hypot(dx, dz);
  if (distance > s.tuning.sabotage.rangeM) return null;
  // Coincident horizontal positions have no facing direction; height/range/LOS still apply.
  if (horizontal > 0 && (dx * Math.sin(attacker.pose.yaw) + dz * Math.cos(attacker.pose.yaw)) / horizontal + 1e-12
    < Math.cos(s.tuning.sabotage.facingHalfAngleDeg * Math.PI / 180)) return null;
  const torso = s.tuning.movement.bodyHeightM / 2;
  if (s.world.world.colliders.some(c => entersVolume({ ...from, y: from.y + torso }, { ...to, y: to.y + torso }, c) !== null)) return null;
  return distance;
}

/** Nearest valid opponent, then stable join order. Grace opponents remain visible and vulnerable. */
export function selectSabotageTarget(s: InternalState, attacker: PlayerRecord): PlayerRecord | null {
  let selected: PlayerRecord | null = null, nearest = Infinity;
  for (const target of s.players) {
    const distance = targetDistance(s, attacker, target);
    if (distance !== null && (distance < nearest || distance === nearest && target.joinOrder < selected!.joinOrder)) {
      selected = target; nearest = distance;
    }
  }
  return selected;
}

/** Stage 3, before interactions and capture. Stable join order also resolves simultaneous attackers. */
export function advanceSabotage(s: InternalState, pressed: ReadonlySet<PlayerId>): void {
  const config = s.tuning.sabotage;
  const ticks = (ms: number) => Math.ceil(ms / s.fixedDeltaMs);
  for (const attacker of s.players) {
    if (!pressed.has(attacker.id) || !canAttemptSabotage(s, attacker)) continue;
    const target = selectSabotageTarget(s, attacker);
    attacker.status.sabotageCooldownUntilTick = s.match.tick + ticks(config.cooldownMs);
    attacker.speedMps *= config.attackerSpeedMultiplier;
    if (target) {
      // Never extend a stun/protection deadline: protected targets were excluded above.
      target.status.stunnedUntilTick = s.match.tick + ticks(config.disruptionMs);
      target.status.protectedUntilTick = target.status.stunnedUntilTick + ticks(config.protectionMs);
      if (target.locomotion !== "passenger") target.speedMps *= target.locomotion === "onFoot"
        ? config.hitSpeedMultiplier : config.mountedHitSpeedMultiplier;
      const motion = s.movementByPlayer.get(target.id);
      if (motion) motion.bufferedTurn = null;
    }
    emit(s, { type: "shoveResolved", attackerId: attacker.id, targetId: target?.id ?? null, hit: target !== null });
  }
}
