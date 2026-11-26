import { PredictionCheckpointReader } from '@stopthatguy/simulation/prediction/server';
import {
  advanceFixedStepClock, collectRobberDiagnostics, createFixedStepClock, createSimulation, disconnectPlayer, resumePlayer, forfeitPlayer, getFixedDeltaMs, segmentEntersVolume,
  type RobberDiagnostic, type SimulationState,
} from "@stopthatguy/simulation";
import type { PlayerId, ServerSnapshot, SimulationSetup, ValidatedPlayerInput } from "@stopthatguy/shared";

/** Only the room measures wall time. Both normal and practice use this same simulation. */
export class MatchSimulation {
  private readonly simulation = createSimulation();
  private readonly prediction = new PredictionCheckpointReader();
  private readonly clock = createFixedStepClock();
  private readonly state: SimulationState;
  private readonly deltaMs: number;

  constructor(private readonly setup: SimulationSetup,
    private readonly reportDiagnostic: (diagnostic: RobberDiagnostic) => void = diagnostic => console.warn("[robber]", diagnostic)) {
    this.state = this.simulation.createInitialState(setup);
    this.deltaMs = getFixedDeltaMs(setup.tuning);
    this.drainDiagnostics();
  }

  advance(elapsedMs: number, readInputs: () => readonly ValidatedPlayerInput[] = () => []): number {
    const { steps, droppedMs } = advanceFixedStepClock(this.clock, elapsedMs, this.deltaMs);
    for (let i = 0; i < steps; i++) {
      const inputs = readInputs();
      this.simulation.step(this.state, inputs, this.deltaMs);
      this.prediction.observe(this.state, inputs);
      this.drainDiagnostics();
    }
    return droppedMs;
  }

  disconnect(playerId: PlayerId): void { disconnectPlayer(this.state, playerId); this.prediction.reset(playerId); }
  resume(playerId: PlayerId, actionFloor: number): void { resumePlayer(this.state, playerId, actionFloor); this.prediction.reset(playerId); }
  forfeit(playerId: PlayerId): void { forfeitPlayer(this.state, playerId); this.prediction.reset(playerId); }

  snapshot(): ServerSnapshot {
    const snapshot = this.simulation.readSerializableState(this.state);
    // Synchronous queries: no advancement can interleave with this snapshot.
    const chaseCues = snapshot.match.phase === 'chase' ? snapshot.players
      .filter(p => p.connection === 'connected' && p.participation === 'active')
      .map(p => {
        const height = this.setup.tuning.movement.bodyHeightM / 2;
        const from = { ...p.pose.position, y: p.pose.position.y + height };
        const to = snapshot.robber && { ...snapshot.robber.pose.position, y: snapshot.robber.pose.position.y + height };
        return { playerId: p.id, legalActions: this.simulation.queryLegalActions(this.state, p.id),
          robberVisible: !!to && !this.setup.world.colliders.some(c => segmentEntersVolume(from, to, c) !== null) };
      }) : [];
    const prediction = this.prediction.read(this.state);
    return { ...snapshot, chaseCues, ...(prediction.players.length ? { prediction } : {}) };
  }
  events() { return this.simulation.collectEvents(this.state); }

  private drainDiagnostics(): void {
    for (const diagnostic of collectRobberDiagnostics(this.state)) this.reportDiagnostic(diagnostic);
  }
}
