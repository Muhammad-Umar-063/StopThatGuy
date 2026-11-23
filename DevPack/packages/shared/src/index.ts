// Public entry point of @stopthatguy/shared. Plain data contracts only: no Babylon.js, Colyseus,
// browser or Node APIs. See docs/CONTRACTS.md for the overview.
export * from "./ids.js";
export * from "./versions.js";
export * from "./geometry.js";
export * from "./states.js";
export * from "./config.js";
export * from "./world.js";
export * from "./input.js";
export * from "./commands.js";
export * from "./entities.js";
export * from "./results.js";
export * from "./events.js";
export * from "./simulation.js";
export * from "./ui.js";
export * from "./validation.js";
export type { ServerChaseCue, ServerSnapshot } from './presentation.js';
export type { GroundedPredictionCheckpoint, PredictionCheckpointSet } from './prediction.js';
