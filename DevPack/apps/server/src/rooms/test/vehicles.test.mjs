import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createRouter, defineServer } from '@colyseus/core';
import { Client } from '@colyseus/sdk';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DEFAULT_TUNING, PROTOCOL_VERSION } from '@stopthatguy/shared';
import { vehicleArena } from '../../../../../tests/integration/batch5/vehicles/fixture.ts';
const { createRoomLifecycle } = await import(process.env.T021_BUILT === '1' ? '../../../dist/rooms/index.js' : '../index.ts');

async function until(probe, label, ms = 6000) {
  const end = performance.now() + ms;
  while (performance.now() < end) { const value = probe(); if (value) return value; await delay(10); }
  assert.fail(`Timed out: ${label}`);
}
const snapshot = peer => JSON.parse(peer.room.state.snapshotJson);
const send = (peer, command) => peer.room.send('command', command);
const event = (peer, type) => peer.messages.filter(m => m.type === 'event' && m.event.type === type).map(m => m.event);
const interact = (peer, id = 1, patch = {}) => send(peer, { type: 'input', frame: {
  sequence: id, forwardHeld: false, brakeHeld: false, sprintHeld: false, interactHeld: false,
  actions: [{ id, kind: 'interact' }], clientTimeMs: null, ...patch,
} });

async function roomTest(type, run, { reconnectGraceMs = 800, chaseTimeLimitMs = 3000 } = {}) {
  const world = vehicleArena(type);
  if (type === 'scooter') {
    const spawn = world.spawns.find(s => s.kind === 'vehicle');
    spawn.access = 'borrowable'; spawn.borrowSource = 'consentingAdultNpc';
  }
  const tuning = { ...DEFAULT_TUNING, network: { ...DEFAULT_TUNING.network, reconnectGraceMs }, timing: { ...DEFAULT_TUNING.timing, countdownMs: 0, introMs: 0, chaseTimeLimitMs } };
  const versions = { protocolVersion: PROTOCOL_VERSION, worldVersion: world.worldVersion, configVersion: tuning.configVersion };
  const lifecycle = createRoomLifecycle({ world, tuning });
  const http = createServer(), peers = [];
  const server = defineServer({ greet: false, gracefullyShutdown: false,
    transport: new WebSocketTransport({ server: http, maxPayload: 4096 }), rooms: lifecycle.rooms, routes: createRouter(lifecycle.endpoints) });
  await server.listen(0, '127.0.0.1');
  const endpoint = `http://127.0.0.1:${http.address().port}`;
  const connect = async (path, options) => {
    const response = await fetch(`${endpoint}/rooms/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...options, versions }) });
    assert.equal(response.status, 200);
    // A new SDK and actual independent socket for every peer, not shared local state.
    const { reservation, resumeProof = options.proof } = await response.json();
    const sdk = new Client(endpoint), room = await sdk.consumeSeatReservation(reservation);
    room.reconnection.enabled = false;
    const peer = { sdk, room, resumeProof, messages: [], closed: false }; peers.push(peer);
    room.onMessage('message', message => peer.messages.push(message)); room.onLeave(() => { peer.closed = true; });
    await until(() => room.state?.snapshotJson, 'initial snapshot'); return peer;
  };
  try {
    const host = await connect('create', { nickname: 'Host', mode: 'normal' });
    const guest = await connect('join', { nickname: 'Guest', roomCode: snapshot(host).match.roomCode });
    const third = await connect('join', { nickname: 'Third', roomCode: snapshot(host).match.roomCode });
    assert.equal(new Set(peers.map(p => p.room.sessionId)).size, 3);
    const start = async () => {
      for (const peer of peers.filter(p => !p.closed)) send(peer, { type: 'setReady', ready: true });
      await until(() => snapshot(guest).players.every(p => p.ready), 'ready');
      send(host, { type: 'startMatch' });
      await until(() => peers.every(p => snapshot(p).match.phase === 'chase'), 'chase');
    };
    await start(); await run({ host, guest, third, peers, start, endpoint, versions, connect });
  } finally {
    await Promise.all(peers.filter(p => !p.closed).map(p => p.room.leave()));
    await server.gracefullyShutdown(false);
  }
}

test('real peers agree on one public owner, reject forged targets, and release a disconnected rider', async () => roomTest('bicycle', async ({ host, guest, third, peers }) => {
  interact(third, 1, { actions: [{ id: 1, kind: 'interact', vehicleId: 'invented-target' }] });
  await until(() => third.messages.some(m => m.type === 'commandRejected' && m.code === 'malformed'), 'forged target rejection');
  interact(guest); interact(host);
  await until(() => peers.every(p => snapshot(p).vehicles[0].ownerId !== null), 'public mount');
  const owner = snapshot(host).vehicles[0].ownerId;
  for (const peer of peers) assert.equal(snapshot(peer).vehicles[0].ownerId, owner);
  assert.equal(event(third, 'mounted').length, 1);
  const rider = peers.find(p => p.room.sessionId === owner);
  interact(rider, 2, { actions: [{ id: 1, kind: 'interact' }] }); await delay(100);
  assert.equal(snapshot(third).vehicles[0].ownerId, owner, 'retry cannot dismount');
  rider.room.connection.close();
  if (process.env.T028_COMBINED === '1') {
    await until(() => snapshot(third).players.find(p => p.id === owner).connection === 'disconnected', 'mounted grace');
    await delay(200); // Check after several simulation steps, not only the drop publication.
    const grace = snapshot(third);
    assert.equal(grace.vehicles[0].ownerId, owner);
    assert.equal(grace.players.find(p => p.id === owner).locomotion, 'bicycle');
  }
  await until(() => snapshot(third).players.find(p => p.id === owner).participation === 'forfeit', 'socket forfeiture');
  assert.equal(snapshot(third).vehicles[0].ownerId, null);
  assert.equal(snapshot(third).players.find(p => p.id === owner).vehicleId, null);
  interact(third, 2); await until(() => snapshot(third).vehicles[0].ownerId === third.room.sessionId, 'released claim');
}));

test('real borrow exchange publishes progress, grants one scooter, and rematch resets ownership and source', async () => roomTest('scooter', async ({ host, guest, peers, start }) => {
  interact(host); interact(guest);
  await until(() => snapshot(guest).interactables.some(i => i.type === 'borrowPoint' && i.state === 'inProgress'), 'borrow progress');
  await until(() => snapshot(guest).vehicles[0].ownerId !== null, 'borrow completed');
  const owner = snapshot(guest).vehicles[0].ownerId;
  await until(() => peers.every(p => snapshot(p).vehicles[0].ownerId === owner), 'shared scooter ownership');
  assert.equal(event(guest, 'mounted').length, 1); assert.equal(snapshot(guest).vehicles[0].stolen, false);
  await until(() => snapshot(host).match.phase === 'results', 'timeout result');
  const before = snapshot(host).vehicles; interact(host, 2); await delay(100);
  assert.deepEqual(snapshot(host).vehicles, before);
  send(host, { type: 'requestRematch' }); await until(() => peers.every(p => snapshot(p).match.phase === 'lobby'), 'rematch lobby');
  await start();
  const fresh = snapshot(guest);
  assert.equal(fresh.vehicles[0].ownerId, null); assert.equal(fresh.interactables[0].state, 'idle');
  assert.ok(fresh.players.every(p => p.locomotion === 'onFoot' && p.vehicleId === null));
}));

test('three real peers compete for two lift seats, passenger capture is rejected and departure frees a seat', async () => roomTest('lift', async ({ host, guest, third, peers }) => {
  for (const peer of peers) interact(peer);
  await until(() => snapshot(third).vehicles[0].passengerIds.filter(Boolean).length === 2, 'two occupied seats');
  const seats = snapshot(third).vehicles[0].passengerIds;
  assert.equal(new Set(seats).size, 2);
  await until(() => peers.every(p => JSON.stringify(snapshot(p).vehicles[0].passengerIds) === JSON.stringify(seats)), 'shared seat assignment');
  const rider = peers.find(p => p.room.sessionId === seats[0]);
  interact(rider, 2, { actions: [{ id: 2, kind: 'capture' }], forwardHeld: true }); await delay(100);
  assert.equal(event(third, 'captureStarted').length, 0);
  rider.room.connection.close();
  const observer = peers.find(p => !p.closed && p !== rider);
  if (process.env.T028_COMBINED === '1') {
    await until(() => snapshot(observer).players.find(p => p.id === rider.room.sessionId).connection === 'disconnected', 'passenger grace');
    await delay(200);
    assert.equal(snapshot(observer).vehicles[0].passengerIds[0], rider.room.sessionId);
  }
  await until(() => snapshot(observer).players.find(p => p.id === rider.room.sessionId).participation === 'forfeit', 'passenger forfeiture');
  assert.ok(!snapshot(observer).vehicles[0].passengerIds.includes(rider.room.sessionId));
  assert.equal(snapshot(observer).players.find(p => p.id === rider.room.sessionId).vehicleId, null);
}));

for (const type of ['bicycle', 'lift']) {
  test(`real ${type} occupant resumes the same transport assignment before grace expires`, async () => {
    await roomTest(type, async ({ host, third, connect, versions }) => {
      const id = host.room.sessionId;
      const player = peer => snapshot(peer).players.find(p => p.id === id);
      const vehicle = peer => snapshot(peer).vehicles[0];
      interact(host);
      await until(() => player(third).vehicleId === vehicle(third).id, 'initial transport assignment');
      const seatIndex = player(third).seatIndex;
      const vehicleId = vehicle(third).id;

      host.room.connection.close();
      await until(() => player(third).connection === 'disconnected', 'occupant in grace');
      await delay(200);
      assert.equal(player(third).vehicleId, vehicleId);
      if (type === 'bicycle') assert.equal(vehicle(third).ownerId, id);
      else assert.equal(vehicle(third).passengerIds[seatIndex], id);

      const resumed = await connect('resume', {
        roomCode: snapshot(third).match.roomCode, sessionId: id, proof: host.resumeProof,
      });
      assert.equal(resumed.room.sessionId, id);
      send(resumed, { type: 'resume', versions });
      await until(() => player(resumed).connection === 'connected'
        && player(third).connection === 'connected', 'authoritative resumed seat');

      for (const peer of [resumed, third]) {
        assert.equal(player(peer).vehicleId, vehicleId);
        assert.equal(player(peer).seatIndex, seatIndex);
        assert.equal(player(peer).lastProcessedInputSequence, 0);
        assert.equal(player(peer).lastProcessedActionId, 1);
        if (type === 'bicycle') assert.equal(vehicle(peer).ownerId, id);
        else assert.equal(vehicle(peer).passengerIds[seatIndex], id);
      }

      send(resumed, { type: 'leave' });
      await until(() => player(third).participation === 'forfeit', 'explicit leave after resume');
      assert.equal(player(third).vehicleId, null);
      assert.ok(!vehicle(third).passengerIds.includes(id));
      assert.notEqual(vehicle(third).ownerId, id);
    }, { reconnectGraceMs: 2000, chaseTimeLimitMs: 6000 });
  });
}
