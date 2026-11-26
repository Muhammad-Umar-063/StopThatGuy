import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createRouter, defineServer } from '@colyseus/core';
import { Client } from '@colyseus/sdk';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DEFAULT_TUNING, PROTOCOL_VERSION } from '@stopthatguy/shared';
import { sabotageArena } from '../../../../../tests/integration/batch6/sabotage/fixture.ts';
const { createRoomLifecycle } = await import(process.env.T025_BUILT === '1' ? '../../../dist/rooms/index.js' : '../index.ts');
async function until(probe, label, ms = 10000) {
  const end = performance.now() + ms;
  while (performance.now() < end) { const value = probe(); if (value) return value; await delay(10); }
  assert.fail(`Timed out: ${label}`);
}
const snapshot = peer => JSON.parse(peer.room.state.snapshotJson);
const send = (peer, command) => peer.room.send('command', command);
const events = peer => peer.messages.filter(m => m.type === 'event' && m.event.type === 'shoveResolved').map(m => m.event);
const player = (peer, id = peer.room.sessionId) => snapshot(peer).players.find(p => p.id === id);
function action(peer, kind = 'sabotage', id = 1, sequence = id, extra = {}) {
  send(peer, { type: 'input', frame: { sequence, forwardHeld: false, brakeHeld: false, sprintHeld: false,
    interactHeld: false, actions: [{ id, kind, ...extra }], clientTimeMs: null } });
}
async function roomTest(mode, run, occluded = false) {
  const world = sabotageArena(mode);
  if (occluded) world.colliders.push({ id: 'socket-wall', shape: 'box', center: { x: 0, y: 1, z: 10.5 }, halfExtents: { x: .2, y: 1, z: .05 }, yaw: 0 });
  const tuning = { ...DEFAULT_TUNING, timing: { ...DEFAULT_TUNING.timing, countdownMs: 0, introMs: 0, chaseTimeLimitMs: 5000 } };
  const versions = { protocolVersion: PROTOCOL_VERSION, worldVersion: world.worldVersion, configVersion: tuning.configVersion };
  const lifecycle = createRoomLifecycle({ world, tuning }), http = createServer(), peers = [];
  const server = defineServer({ greet: false, gracefullyShutdown: false,
    transport: new WebSocketTransport({ server: http, maxPayload: 4096 }), rooms: lifecycle.rooms, routes: createRouter(lifecycle.endpoints) });
  await server.listen(0, '127.0.0.1'); const endpoint = `http://127.0.0.1:${http.address().port}`;
  const connect = async (path, options) => {
    const response = await fetch(`${endpoint}/rooms/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...options, versions }) });
    assert.equal(response.status, 200);
    const sdk = new Client(endpoint), room = await sdk.consumeSeatReservation((await response.json()).reservation);
    room.reconnection.enabled = false;
    const peer = { room, messages: [], closed: false }; peers.push(peer);
    room.onMessage('message', message => peer.messages.push(message)); room.onLeave(() => { peer.closed = true; });
    await until(() => room.state?.snapshotJson, 'initial snapshot'); return peer;
  };
  try {
    const host = await connect('create', { nickname: 'Host', mode: 'normal' });
    const guest = await connect('join', { nickname: 'Guest', roomCode: snapshot(host).match.roomCode });
    const observer = await connect('join', { nickname: 'Observer', roomCode: snapshot(host).match.roomCode });
    assert.equal(new Set(peers.map(p => p.room.sessionId)).size, 3);
    const start = async () => {
      for (const peer of peers) send(peer, { type: 'setReady', ready: true });
      await until(() => snapshot(host).players.every(p => p.ready), 'ready'); send(host, { type: 'startMatch' });
      await until(() => peers.every(p => snapshot(p).match.phase === 'chase'), 'chase');
    };
    await start(); await run({ host, guest, observer, peers, start, endpoint, versions });
  } finally {
    await Promise.all(peers.filter(p => !p.closed).map(p => p.room.leave())); await server.gracefullyShutdown(false);
  }
}

test('three real clients agree on hit/protection, reject forged targets and replay, and reset effects on rematch', async () => roomTest('foot', async ({ host, guest, observer, peers, start, endpoint, versions }) => {
  const stale = await fetch(`${endpoint}/rooms/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: 'Old', roomCode: snapshot(host).match.roomCode, versions: { ...versions, configVersion: 'provisional-5' } }) });
  assert.notEqual(stale.status, 200); assert.equal((await stale.json()).code, 'versionMismatch');
  action(host, 'sabotage', 1, 1, { targetId: observer.room.sessionId });
  await until(() => host.messages.some(m => m.type === 'commandRejected' && m.code === 'malformed'), 'forged target rejected');
  assert.equal(events(observer).length, 0);
  action(host); await until(() => peers.every(p => events(p).length === 1), 'shared hit');
  for (const peer of peers) assert.deepEqual(events(peer), events(host));
  assert.equal(events(host)[0].targetId, guest.room.sessionId); assert.equal(events(host)[0].hit, true);
  await until(() => peers.every(p => player(p, guest.room.sessionId).status.stunnedUntilTick !== null), 'shared stun');
  const protectedUntil = player(observer, guest.room.sessionId).status.protectedUntilTick;
  action(guest); action(host, 'sabotage', 1, 2); action(host, 'sabotage', 2, 3);
  await until(() => player(observer, host.room.sessionId).lastProcessedActionId === 2, 'consumed replay/cooldown attempts');
  assert.equal(events(observer).length, 1); assert.equal(player(observer, guest.room.sessionId).status.protectedUntilTick, protectedUntil);
  const cooldown = player(observer, host.room.sessionId).status.sabotageCooldownUntilTick;
  await until(() => snapshot(observer).match.tick >= cooldown, 'cooldown expires');
  action(host, 'sabotage', 2, 4); await delay(100); assert.equal(events(observer).length, 1);
  action(host, 'sabotage', 3, 5); await until(() => events(observer).length === 2, 'new press after cooldown');
  assert.equal(events(observer)[1].hit, true);
  await until(() => peers.every(p => snapshot(p).match.phase === 'results'), 'results');
  action(host, 'sabotage', 4, 6); await delay(100); assert.equal(events(observer).length, 2);
  send(host, { type: 'requestRematch' }); await until(() => peers.every(p => snapshot(p).match.phase === 'lobby'), 'rematch lobby');
  await start(); assert.ok(snapshot(observer).players.every(p => p.status.stunnedUntilTick === null && p.status.protectedUntilTick === null && p.status.sabotageCooldownUntilTick === null));
}));

test('real independent clients observe an occluded miss and its authoritative cooldown', async () => roomTest('foot', async ({ host, observer }) => {
  action(host); await until(() => events(observer).length === 1, 'occluded miss');
  assert.equal(events(observer)[0].hit, false); assert.equal(events(observer)[0].targetId, null);
  await until(() => player(observer, host.room.sessionId).status.sabotageCooldownUntilTick !== null, 'miss cooldown');
}, true));

for (const mode of ['bicycle', 'scooter', 'lift']) test(`real peers retain ${mode} ownership/seats through a shove; passengers cannot attack`, async () => roomTest(mode, async ({ host, guest, observer, peers }) => {
  action(guest, 'interact'); await until(() => player(observer, guest.room.sessionId).vehicleId !== null, 'mount');
  const before = player(observer, guest.room.sessionId), vehicleId = before.vehicleId;
  action(host); await until(() => peers.every(p => events(p).length === 1), 'mounted hit');
  assert.equal(events(observer)[0].targetId, guest.room.sessionId);
  if (mode === 'lift') action(guest, 'sabotage', 2);
  await delay(700);
  for (const peer of peers) { const p = player(peer, guest.room.sessionId); assert.equal(p.vehicleId, vehicleId); assert.equal(p.seatIndex, before.seatIndex); }
  assert.equal(events(observer).length, 1);
  if (mode === 'lift') { action(guest, 'sabotage', 3); await delay(100); assert.equal(events(observer).length, 1); }
  // Explicit leave, not T028's not-yet-integrated transient-disconnect flow.
  await guest.room.leave(); await until(() => player(observer, guest.room.sessionId).vehicleId === null, 'departure cleanup');
}));
