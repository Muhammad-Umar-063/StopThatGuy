// Real room/simulation acceptance host; unchanged accepted city and rules, deterministic AI seed.
import { createEndpoint, createRouter, defineServer } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { CONFIG_VERSION, PROTOCOL_VERSION } from '@stopthatguy/shared';
import { LISBON_CITY_WORLD } from '@stopthatguy/world';
import { createRoomLifecycle } from '../../../../apps/server/src/rooms/index.js';
const lifecycle = createRoomLifecycle({ world: LISBON_CITY_WORLD, seedSource: () => 4 });
const server = defineServer({ transport: new WebSocketTransport(), greet: false, rooms: lifecycle.rooms,
  routes: createRouter({ ...lifecycle.endpoints, health: createEndpoint('/health', { method: 'GET' }, async ctx => ctx.json({
    status: 'ok', protocolVersion: PROTOCOL_VERSION, configVersion: CONFIG_VERSION, worldVersion: LISBON_CITY_WORLD.worldVersion,
  })) }) });
await server.listen(2622);
console.info('[prediction acceptance] real city server on 2622');
