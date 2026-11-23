// Browser acceptance composition only: normal authored city, spawns and tuning.
// Deterministic route seed makes the 3-minute legal interception reproducible.
// This entry is never imported by normal bootstrap and accepts no client overrides.
import { createEndpoint, createRouter, defineServer } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { CONFIG_VERSION, PROTOCOL_VERSION } from '@stopthatguy/shared';
import { LISBON_CITY_WORLD } from '@stopthatguy/world';
import { createRoomLifecycle } from '../../../apps/server/src/rooms/index.js';
const lifecycle=createRoomLifecycle({world:LISBON_CITY_WORLD,seedSource:()=>4});
const server=defineServer({transport:new WebSocketTransport(),greet:false,rooms:lifecycle.rooms,routes:createRouter({
  ...lifecycle.endpoints,health:createEndpoint('/health',{method:'GET'},async ctx=>ctx.json({status:'ok',protocolVersion:PROTOCOL_VERSION,configVersion:CONFIG_VERSION,worldVersion:LISBON_CITY_WORLD.worldVersion,acceptanceSeed:4})),
})});
await server.listen(2620);
console.info('[acceptance] seeded authored city listening on 2620');
