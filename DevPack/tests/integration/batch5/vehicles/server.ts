// Acceptance only: committed authored map and default rules, no client-supplied state overrides.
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
await server.listen(2621, '127.0.0.1');
console.info('[vehicles-acceptance] listening on 2621');
