import { NEUTRAL_HELD_CONTROLS, type EdgeAction, type HeldControls, type InputFrame } from '@stopthatguy/shared';

interface HeldSample { at: number; held: HeldControls; }
interface SentFrame { at: number; sequence: number; }
interface PendingEdge { id: number; kind: 'left' | 'right'; at: number | null; sequence: number | null; }
const controls = (h: HeldControls): HeldControls => ({ forwardHeld: h.forwardHeld, brakeHeld: h.brakeHeld, sprintHeld: h.sprintHeld, interactHeld: false });

/** A separate bounded ledger: transport ACK pruning must not erase a checkpoint's timing anchor. */
export class InputTimeline {
  private samples: HeldSample[] = [];
  private sent: SentFrame[] = [];
  private edges: PendingEdge[] = [];
  private highestAction = 0;
  private highestSequence = 0;
  private lastSampleAt = -Infinity;
  private lastTime = -Infinity;
  sample(held: HeldControls, actions: readonly EdgeAction[], now: number): boolean {
    if (!this.time(now)) return false;
    this.lastSampleAt = now;
    const normalized = controls(held), last = this.samples.at(-1)?.held;
    if (!last || JSON.stringify(last) !== JSON.stringify(normalized)) this.samples.push({ at: now, held: normalized });
    for (const action of actions) {
      if (action.id <= this.highestAction) continue;
      this.highestAction = action.id;
      if (action.kind === 'left' || action.kind === 'right') this.edges.push({ id: action.id, kind: action.kind, at: null, sequence: null });
    }
    if (this.samples.length > 128 || this.edges.length > 64) { this.clear(); return false; }
    return true;
  }
  recordSent(frame: InputFrame, now: number): boolean {
    if (!this.time(now) || frame.sequence <= this.highestSequence) return false;
    this.highestSequence = frame.sequence;
    this.sent.push({ sequence: frame.sequence, at: now });
    for (const edge of this.edges) if (edge.at === null && frame.actions.some(a => a.id === edge.id)) { edge.at = now; edge.sequence = frame.sequence; }
    if (this.sent.length > 64) { this.clear(); return false; }
    return true;
  }
  acknowledge(sequence: number, action: number): void {
    this.highestAction = Math.max(this.highestAction, action);
    this.edges = this.edges.filter(e => e.id > action);
    this.sent = this.sent.filter(f => f.sequence >= sequence);
    const anchor = this.sent.find(f => f.sequence === sequence);
    if (anchor) {
      const lastBefore = [...this.samples].reverse().find(s => s.at <= anchor.at);
      this.samples = [...(lastBefore ? [lastBefore] : []), ...this.samples.filter(s => s.at > anchor.at)];
    }
  }
  sentAt(sequence: number): number | null { return this.sent.find(f => f.sequence === sequence)?.at ?? null; }
  /** Edges are timed by first carrying frame. Unsent batched edges survive ACKs but cannot move yet. */
  replay(fromSentAt: number, startAt: number, steps: number, stepMs: number, effectiveHeld: HeldControls, timeoutMs: number) {
    let held = controls(effectiveHeld), sampleIndex = 0;
    const samples = this.samples.filter(s => s.at > fromSentAt);
    const pending = this.edges.filter(e => e.at !== null);
    const consumed = new Set<number>();
    return Array.from({ length: steps }, (_, index) => {
      const end = startAt + (index + 1) * stepMs;
      while (sampleIndex < samples.length && samples[sampleIndex]!.at <= end) held = samples[sampleIndex++]!.held;
      if (end - this.lastSampleAt >= timeoutMs) held = { ...NEUTRAL_HELD_CONTROLS };
      const fresh = pending.filter(e => !consumed.has(e.id) && e.at! <= end);
      for (const e of fresh) consumed.add(e.id);
      return { ...held, leftPressed: fresh.some(e => e.kind === 'left'), rightPressed: fresh.some(e => e.kind === 'right') };
    });
  }
  clear(): void { this.samples = []; this.sent = []; this.edges = []; this.lastSampleAt = -Infinity; }
  reset(): void { this.clear(); this.highestAction = 0; this.highestSequence = 0; this.lastTime = -Infinity; }
  diagnostics() { return { samples: this.samples.length, sent: this.sent.length, edges: this.edges.length, highestSequence: this.highestSequence }; }
  private time(now: number): boolean {
    if (!Number.isFinite(now) || now < this.lastTime) { this.clear(); return false; }
    this.lastTime = now; return true;
  }
}
