import { DEFAULT_TUNING } from '@stopthatguy/shared';
import { vehicleArena } from '../../batch5/vehicles/fixture.js';
/** Labelled acceptance arena: real room, rules and inputs; deliberately nearby transport. */
export function transportWorld(lift=false) {
 const world=vehicleArena(lift?'lift':'scooter');
 if(!lift)for(const s of world.spawns)if(s.kind==='vehicle'){s.access='borrowable';s.borrowSource='consentingAdultNpc';}
 return world;
}
export const transportTuning={...DEFAULT_TUNING,configVersion:'transport-feedback-fixture-1',vehicles:{...DEFAULT_TUNING.vehicles,liftStopMs:8000,borrowMs:3000},timing:{...DEFAULT_TUNING.timing,countdownMs:0,introMs:0,chaseTimeLimitMs:60_000}};
