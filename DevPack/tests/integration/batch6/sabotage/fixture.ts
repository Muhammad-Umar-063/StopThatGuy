import type { GameTuning, PlayerId, ValidatedPlayerInput, WorldData } from '@stopthatguy/shared';
import { vehicleArena, vehicleGame, input, interact, IMMEDIATE_TUNING, PLAYERS } from '../../batch5/vehicles/fixture.js';
export { input, interact, IMMEDIATE_TUNING, PLAYERS };

/** Rule arena derived from the committed world fixture; never a production map or fake kernel. */
export function sabotageArena(mode: 'foot' | 'bicycle' | 'scooter' | 'lift' = 'foot'): WorldData {
  const world = vehicleArena(mode === 'foot' ? 'bicycle' : mode);
  world.worldVersion = 'sabotage-arena-1';
  if (mode === 'foot') world.spawns = world.spawns.filter(s => s.kind !== 'vehicle');
  let index = 0;
  for (const spawn of world.spawns) {
    if (spawn.kind === 'player') spawn.placement.distanceM = [10, 11, 25, 27, 29, 31][index++]!;
    if (spawn.kind === 'vehicle' && mode !== 'lift') spawn.placement.distanceM = 11;
  }
  return world;
}
export const game = (world = sabotageArena(), tuning: GameTuning = IMMEDIATE_TUNING) => vehicleGame(world, tuning);
export const shove = (playerId: PlayerId = PLAYERS.ana, id = 1, sequence = id): ValidatedPlayerInput =>
  input(playerId, sequence, { actions: [{ id, kind: 'sabotage' }] });
