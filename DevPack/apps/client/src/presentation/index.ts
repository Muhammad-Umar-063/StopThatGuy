import type { EdgeAction, GameTuning, GroundedPredictionCheckpoint, HeldControls, InputFrame, PlayerRecord, Pose, ServerSnapshot, WorldData } from '@stopthatguy/shared';
import { indexWorld, restoreGroundedPrediction, roadMovementKernel, routePresentationPose, safePresentationSegment, type MovementContext, type MovementState } from '@stopthatguy/simulation/prediction';
import { RemoteHistory, copyPose, type RemotePresentation } from './interpolation.js';
import { InputTimeline } from './timeline.js';
import { PoseCorrection } from './correction.js';

export interface PresentationFrame extends RemotePresentation {
  tick: number;
  local: { id: string; pose: Pose; route: PlayerRecord['route']; source: 'authoritative' | 'predicted'; replaySteps: number } | null;
}
interface Checkpoint { entry: GroundedPredictionCheckpoint; state: MovementState; anchor: number; sentAt: number; pose: Pose; }

/** Local grounded prediction + remote render history; no authority, camera, timers or event listeners. */
export class MovementPresentation {
  readonly context: MovementContext;
  private readonly timeline = new InputTimeline();
  private readonly history: RemoteHistory;
  private readonly correction: PoseCorrection;
  private snapshot: ServerSnapshot | null = null;
  private localId = '';
  private signature = '';
  private checkpoint: Checkpoint | null = null;
  private receivedAt = -Infinity;
  private lastRenderAt = -Infinity;
  private lastClock = -Infinity;
  private eligible = false;
  private active = false;
  private disposed = false;
  private generation = 0;
  constructor(world: WorldData, tuning: GameTuning) {
    this.context = { world: indexWorld(structuredClone(world)), tuning: structuredClone(tuning), dtMs: 1000 / tuning.timing.simulationHz };
    const safe = (a: Pose, b: Pose) => safePresentationSegment(a, b, this.context);
    this.history = new RemoteHistory(this.context.dtMs, (a, b, entity) => safePresentationSegment(a, b, this.context, entity.body), (a, b, t) => routePresentationPose(a, b, t, this.context, b.body)); this.correction = new PoseCorrection(safe);
  }
  accept(snapshot: ServerSnapshot, localId: string, now: number): boolean {
    if (this.disposed || !this.clock(now)) return false;
    if (this.snapshot && snapshot.match.phase !== 'lobby' && snapshot.match.roomCode === this.snapshot.match.roomCode
      && snapshot.match.seed === this.snapshot.match.seed && snapshot.match.tick < this.snapshot.match.tick) return false;
    if (snapshot.match.versions.worldVersion !== this.context.world.world.worldVersion
      || snapshot.match.versions.configVersion !== this.context.tuning.configVersion) { this.reset(); return false; }
    const player = snapshot.players.find(p => p.id === localId);
    const signature = JSON.stringify([localId, snapshot.match.roomCode, snapshot.match.seed, snapshot.match.chaseStartTick,
      snapshot.match.phase, snapshot.match.mode, player?.connection, player?.participation, player?.locomotion,
      player?.vehicleId, player?.seatIndex, player?.status.stunnedUntilTick, snapshot.match.result?.resolvedAtTick]);
    if (signature !== this.signature) { this.suspend(); this.history.clear(); this.signature = signature; }
    this.snapshot = structuredClone(snapshot); this.localId = localId; this.receivedAt = now;
    this.history.push(snapshot, now);
    const entry = snapshot.prediction?.version === 1 && snapshot.prediction.tick === snapshot.match.tick
      ? snapshot.prediction.players.find(p => p.playerId === localId) : undefined;
    const state = player && entry && snapshot.match.phase === 'chase' ? restoreGroundedPrediction(player, entry, this.context) : null;
    if (!player || !entry || !state) {
      if (this.eligible || this.active) this.suspend();
      // An absent entry can acquire a NEW anchor, but cannot render prediction.
      // This also fences capture/unsupported memory until a later valid checkpoint.
      this.eligible = !entry && snapshot.match.phase === 'chase'
        && player?.locomotion === 'onFoot' && player.connection === 'connected' && player.participation === 'active'
        && player.vehicleId === null && player.seatIndex === null;
      this.checkpoint = null; return true;
    }
    this.eligible = true;
    this.timeline.acknowledge(player.lastProcessedInputSequence, player.lastProcessedActionId);
    const sentAt = this.timeline.sentAt(entry.input.sequence);
    // Missing anchors disable this frame. Future frames from this generation remain available;
    // clearing them on every old ACK would prevent acquisition under latency.
    this.checkpoint = sentAt === null ? null : { entry: structuredClone(entry), state, sentAt,
      anchor: sentAt + (snapshot.match.tick - entry.input.appliedTick + 1) * this.context.dtMs, pose: copyPose(player.pose) };
    const next = this.predict(now);
    if (next) this.correction.rebase(next.pose, next.route?.edgeId ?? null); else this.correction.clear();
    return true;
  }
  input(held: HeldControls, actions: readonly EdgeAction[], now: number): void {
    if (this.disposed || !this.clock(now) || !this.eligible) return;
    if (actions.some(a => a.kind !== 'left' && a.kind !== 'right')) { this.suspend(); return; }
    if (!this.timeline.sample(held, actions, now)) { this.suspend(); return; }
    this.active = true;
  }
  sent(frame: InputFrame, now: number): void {
    if (this.disposed || !this.clock(now) || !this.eligible || !this.active) return;
    if (!this.timeline.recordSent(frame, now)) this.suspend();
  }
  sample(now: number, reducedMotion = false): PresentationFrame | null {
    if (this.disposed || !this.clock(now) || !this.snapshot) return null;
    const remote = this.history.sample(now)!;
    const player = this.snapshot.players.find(p => p.id === this.localId);
    const predicted = this.predict(now);
    const dt = Number.isFinite(this.lastRenderAt) ? now - this.lastRenderAt : 0; this.lastRenderAt = now;
    const pose = predicted ? this.correction.apply(predicted.pose, predicted.route?.edgeId ?? null, dt, reducedMotion) : player && copyPose(player.pose);
    if (!predicted) this.correction.clear();
    if (now - this.receivedAt > 250 && this.active) this.suspend();
    return { ...remote, players: remote.players.filter(p => p.id !== this.localId), tick: this.snapshot.match.tick,
      local: player && pose ? { id: player.id, pose, route: predicted ? { ...predicted.route } : player.route && { ...player.route },
        source: predicted && predicted.steps > 0 ? 'predicted' : 'authoritative', replaySteps: predicted?.steps ?? 0 } : null };
  }
  /** Fence local intent/anchors. Authoritative remote world continues while menus own focus. */
  suspend(): void { this.generation++; this.active = false; this.checkpoint = null; this.timeline.clear(); this.correction.clear(); }
  reset(): void { this.suspend(); this.eligible = false; this.snapshot = null; this.signature = ''; this.history.clear(); this.timeline.reset(); this.lastRenderAt = -Infinity; }
  dispose(): void { this.reset(); this.disposed = true; }
  diagnostics() { return { ...this.timeline.diagnostics(), history: this.history.size, generation: this.generation,
    active: this.active, checkpoint: !!this.checkpoint, disposed: this.disposed }; }
  private predict(now: number) {
    const c = this.checkpoint;
    if (!c || !this.active || now - this.receivedAt > 250 || now < c.anchor || now - c.anchor > 250) return null;
    const steps = Math.min(8, Math.floor(Math.min(250, now - c.anchor) / this.context.dtMs + 1e-8));
    let state = c.state, pose = c.pose;
    for (const input of this.timeline.replay(c.sentAt, c.anchor, steps, this.context.dtMs, c.entry.input.held, this.context.tuning.network.heldInputTimeoutMs)) {
      const next = roadMovementKernel(state, input, this.context); state = next.state; pose = next.pose;
    }
    return { pose, route: state.route, steps };
  }
  private clock(now: number): boolean {
    if (!Number.isFinite(now) || now < this.lastClock) { this.reset(); this.lastClock = Number.isFinite(now) ? now : -Infinity; return false; }
    this.lastClock = now; return true;
  }
}
