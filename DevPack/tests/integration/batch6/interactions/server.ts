import { createEndpoint, createRouter, defineServer } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { createRoomLifecycle } from '../../../../apps/server/src/rooms/index.js';
import { transportWorld, transportTuning } from './fixture.js';
const lifecycle=createRoomLifecycle({world:transportWorld(process.env.T026_KIND==='lift'),tuning:transportTuning,seedSource:()=>4});
const server=defineServer({transport:new WebSocketTransport(),greet:false,rooms:lifecycle.rooms,routes:createRouter({...lifecycle.endpoints,health:createEndpoint('/health',{method:'GET'},async ctx=>ctx.json({fixture:'T026 real server transport arena'}))})});
await server.listen(2626,'127.0.0.1');console.info('[interactions-acceptance] listening on 2626');
