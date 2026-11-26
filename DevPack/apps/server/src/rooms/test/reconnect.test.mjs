import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createRouter, defineServer, matchMaker } from '@colyseus/core';
import { Client } from '@colyseus/sdk';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DEFAULT_TUNING, PROTOCOL_VERSION, NEUTRAL_HELD_CONTROLS } from '@stopthatguy/shared';
import { FIRST_STREET_WORLD } from '@stopthatguy/world';
const { createRoomLifecycle } = await import(process.env.T028_BUILT === '1' ? '../../../dist/rooms/index.js' : '../index.ts');
const until = async (probe, label, ms = 4000) => { const end = performance.now() + ms; while (performance.now() < end) { const value = probe(); if (value) return value; await delay(10); } assert.fail(`Timeout: ${label}`); };
const snap = p => JSON.parse(p.room.state.snapshotJson);
const send = (p, command) => p.room.send('command', command);
const frame = (sequence, actions = [], held = {}) => ({ type: 'input', frame: { sequence, actions, ...NEUTRAL_HELD_CONTROLS, ...held, clientTimeMs: null } });

async function roomTest(run, overrides = {}) {
  const tuning = { ...DEFAULT_TUNING, timing: { ...DEFAULT_TUNING.timing, countdownMs: 0, introMs: 0, chaseTimeLimitMs: 60000 }, ...overrides };
  const versions = { protocolVersion: PROTOCOL_VERSION, worldVersion: FIRST_STREET_WORLD.worldVersion, configVersion: tuning.configVersion };
  const lifecycle = createRoomLifecycle({ world: FIRST_STREET_WORLD, tuning });
  const http = createServer(), peers = [];
  const server = defineServer({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport({ server: http }), rooms: lifecycle.rooms, routes: createRouter(lifecycle.endpoints) });
  await server.listen(0, '127.0.0.1'); const endpoint = `http://127.0.0.1:${http.address().port}`;
  const post = async (path, body) => { const response = await fetch(`${endpoint}/rooms/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: response.status, body: await response.json(), cache: response.headers.get('cache-control') }; };
  const consume = async (body, handshake = false) => {
    const sdk = new Client(endpoint), room = await sdk.consumeSeatReservation(body.reservation); room.reconnection.enabled = false;
    const peer = { sdk, room, messages: [], proof: body.resumeProof, code: body.roomCode, closed: false }; peers.push(peer);
    room.onMessage('message', m => peer.messages.push(m)); room.onLeave(() => { peer.closed = true; });
    if (handshake) send(peer, { type: 'resume', versions });
    await until(() => room.state?.snapshotJson, 'full snapshot'); return peer;
  };
  const create = async () => { const result = await post('create', { nickname: 'Host', mode: 'normal', versions }); assert.equal(result.status, 200); assert.equal(result.cache, 'no-store'); return consume(result.body); };
  const join = async host => consume((await post('join', { nickname: 'Guest', roomCode: host.code, versions })).body);
  const recover = async (peer, handshake = true) => {
    const result = await post('resume', { roomCode: peer.code, sessionId: peer.room.sessionId, proof: peer.proof, versions }); assert.equal(result.status, 200); assert.equal(result.cache, 'no-store');
    const next = await consume({ ...result.body, resumeProof: peer.proof }, handshake);
    if (handshake) await until(() => snap(next).players.find(p => p.id === next.room.sessionId).connection === 'connected', 'resumed player'); return next;
  };
  const start = async (host, guest) => { for (const p of [host, guest]) send(p, { type: 'setReady', ready: true }); await until(() => snap(host).players.length === 2 && snap(host).players.every(p => p.ready), 'ready'); send(host, { type: 'startMatch' }); await until(() => snap(guest).match.phase === 'chase', 'chase'); };
  const drop = async (peer, observer) => { peer.room.connection.close(); await until(() => peer.closed && snap(observer).players.find(p => p.id === peer.room.sessionId)?.connection === 'disconnected', 'grace state'); };
  try { await run({ create, join, post, recover, consume, start, drop, versions, endpoint, peers }); }
  finally { await Promise.all(peers.filter(p => !p.closed).map(p => p.room.leave())); for (const listing of await matchMaker.query({ name: 'chase' })) await matchMaker.getLocalRoomById(listing.roomId)?.disconnect(); await server.gracefullyShutdown(false); }
}

test('real session resumes identity, fences accepted unprocessed actions, resets sequence and starts a fresh checkpoint', async () => roomTest(async h => {
  const host = await h.create(), guest = await h.join(host); await h.start(host, guest);
  send(host, frame(80, [{ id: 31, kind: 'right' }], { forwardHeld: true }));
  await until(() => snap(guest).players[0].lastProcessedActionId === 31, 'input ACK');
  const id = host.room.sessionId, at = snap(guest).players[0]; assert.ok(at.speedMps > 0);
  await h.drop(host, guest); const dropped = snap(guest).players.find(p => p.id === id);
  assert.equal(dropped.participation, 'active'); assert.equal(snap(guest).match.hostId, guest.room.sessionId);
  assert.ok(!snap(guest).prediction?.players.some(p => p.playerId === id));
  const resumed = await h.recover(host); assert.equal(resumed.room.sessionId, id);
  const player = snap(resumed).players.find(p => p.id === id); assert.equal(player.lastProcessedInputSequence, 0); assert.equal(player.lastProcessedActionId, 31); assert.equal(snap(resumed).match.hostId, guest.room.sessionId);
  send(resumed, frame(1, [{ id: 31, kind: 'right' }])); await until(() => snap(guest).players[0].lastProcessedInputSequence === 1, 'new epoch sequence');
  assert.equal(snap(guest).players[0].lastProcessedActionId, 31);
  send(resumed, { type: 'resume', versions: h.versions }); await until(() => resumed.messages.some(m => m.commandType === 'resume' && m.code === 'wrongPhase'), 'duplicate resume rejected');
  assert.equal(snap(guest).players[0].lastProcessedInputSequence, 1);
  send(resumed, frame(2, [{ id: 32, kind: 'left' }])); await until(() => snap(guest).players[0].lastProcessedActionId === 32, 'fresh action accepted');
}));

test('copied SDK tokens cannot displace a live player or consume a grace seat via matchmaking or direct socket', async () => roomTest(async h => {
  const host = await h.create(), guest = await h.join(host), stolen = host.room.reconnectionToken;
  const direct = { name: 'chase', roomId: host.room.roomId, processId: (await matchMaker.query({ name: 'chase' }))[0].processId, sessionId: host.room.sessionId, reconnectionToken: stolen.split(':')[1] };
  await assert.rejects(new Client(h.endpoint).reconnect(stolen));
  await assert.rejects(new Client(h.endpoint).consumeSeatReservation(direct)); assert.equal(host.closed, false);
  await h.drop(host, guest);
  await assert.rejects(new Client(h.endpoint).reconnect(stolen)); await assert.rejects(new Client(h.endpoint).consumeSeatReservation(direct));
  const wrong = await h.post('resume', { roomCode: host.code, sessionId: host.room.sessionId, proof: guest.proof, versions: h.versions }); assert.equal(wrong.status, 403);
  const resumed = await h.recover(host); assert.equal(resumed.room.sessionId, host.room.sessionId); assert.equal(snap(guest).players.length, 2);
}));

test('concurrent attempts can consume a recovery ticket only once', async () => roomTest(async h => {
  const host = await h.create(), guest = await h.join(host);
  await h.drop(host, guest);
  const request = { roomCode: host.code, sessionId: host.room.sessionId, proof: host.proof, versions: h.versions };
  const first = await h.post('resume', request);
  assert.equal(first.status, 200);
  const attempts = await Promise.allSettled([
    h.consume(first.body, true),
    h.consume(first.body, true),
  ]);
  const successes = attempts.filter(result => result.status === 'fulfilled');
  assert.equal(successes.length, 1);
  await until(() => snap(guest).players.some(p => p.id === host.room.sessionId && p.connection === 'connected'), 'valid claimant connected');
  assert.notEqual((await h.post('resume', request)).status, 200);
}));

test('the real 15-second grace expires, forfeits and rejects credentials', async () => roomTest(async h => {
  const host = await h.create(), guest = await h.join(host); await h.start(host, guest);
  const started = performance.now(); await h.drop(host, guest);
  await delay(13000); assert.equal(snap(guest).players[0].connection, 'disconnected');
  await until(() => snap(guest).players[0].connection === 'left', '15-second forfeit', 4000);
  assert.ok(performance.now() - started >= 14900); assert.equal(snap(guest).players[0].participation, 'forfeit');
  const expired = await h.post('resume', { roomCode: host.code, sessionId: host.room.sessionId, proof: host.proof, versions: h.versions }); assert.ok(expired.status >= 400);
}));

test('a full lobby reserves the disconnected seat until grace expires, then admits a replacement', async () => roomTest(async h => {
  const host = await h.create();
  const guests = await Promise.all(Array.from({ length: DEFAULT_TUNING.room.maxPlayers - 1 }, () => h.join(host)));
  await until(() => snap(host).players.length === DEFAULT_TUNING.room.maxPlayers, 'full lobby');
  const successor = snap(host).players.find(p => p.id !== host.room.sessionId);
  const observer = guests.find(p => p.room.sessionId === successor.id);
  assert.ok(observer);

  await h.drop(host, observer);
  assert.equal(snap(observer).match.hostId, observer.room.sessionId);
  const joinRequest = { nickname: 'Replacement', roomCode: host.code, versions: h.versions };
  const duringGrace = await h.post('join', joinRequest);
  assert.equal(duringGrace.body.code, 'roomFull');

  await until(() => !snap(observer).players.some(p => p.id === host.room.sessionId), 'expired lobby slot');
  const admission = await h.post('join', joinRequest);
  assert.equal(admission.status, 200);
  const replacement = await h.consume(admission.body);
  assert.notEqual(replacement.room.sessionId, host.room.sessionId);
  assert.equal(snap(replacement).match.hostId, observer.room.sessionId);
  assert.equal(snap(replacement).players.length, DEFAULT_TUNING.room.maxPlayers);

  const expired = await h.post('resume', {
    roomCode: host.code, sessionId: host.room.sessionId, proof: host.proof, versions: h.versions,
  });
  assert.equal(expired.body.code, 'roomExpired');
}, { network: { ...DEFAULT_TUNING.network, reconnectGraceMs: 1000 } }));

test('uncompleted resume and repeated drops cannot extend the original deadline; commands remain fenced', async () => roomTest(async h => {
  const host = await h.create(), guest = await h.join(host); await h.start(host, guest); await h.drop(host, guest);
  const first = await h.recover(host, false); send(first, frame(900, [{ id: 900, kind: 'capture' }]));
  await until(() => first.messages.some(m => m.commandType === 'input' && m.code === 'wrongPhase'), 'pending resume input rejected');
  await delay(150); await h.drop(first, guest);
  const second = await h.recover(first, false);
  await until(() => second.closed && snap(guest).players[0].connection === 'left', 'original deadline', 1500);
  assert.equal(snap(guest).players[0].lastProcessedActionId, 0);
}, { network: { ...DEFAULT_TUNING.network, reconnectGraceMs: 700 } }));

test('version mismatch forfeits only the recovering player; explicit leave revokes recovery', async () => roomTest(async h => {
  const host = await h.create(), guest = await h.join(host); await h.drop(host, guest);
  const pending = await h.recover(host, false); send(pending, { type: 'resume', versions: { ...h.versions, worldVersion: 'wrong' } });
  await until(() => pending.closed && snap(guest).players.length === 1, 'bad version removed'); assert.equal(snap(guest).match.hostId, guest.room.sessionId);
  const token = guest.room.reconnectionToken; send(guest, { type: 'leave' }); await until(() => guest.closed, 'explicit leave');
  await assert.rejects(new Client(h.endpoint).reconnect(token));
}));

test('rematch during grace preserves the slot and allows a fresh lower-tick snapshot without reviving the old match', async () => roomTest(async h => {
  const host = await h.create(), guest = await h.join(host); await h.start(host, guest); await h.drop(host, guest);
  await until(() => snap(guest).match.phase === 'results', 'timeout');
  const result = structuredClone(snap(guest).match.result); send(guest, { type: 'requestRematch' });
  await until(() => snap(guest).match.phase === 'lobby', 'rematch'); assert.equal(snap(guest).players.length, 2); assert.equal(snap(guest).players[0].connection, 'disconnected');
  const resumed = await h.recover(host); assert.equal(snap(resumed).match.tick, 0); assert.equal(snap(resumed).match.result, null); assert.ok(result.resolvedAtTick > 0);
  assert.ok(snap(resumed).players.every(p => !p.ready));
}, { timing: { ...DEFAULT_TUNING.timing, countdownMs: 0, introMs: 0, chaseTimeLimitMs: 300 } }));

test('last dropped peer expires and repeated rooms dispose timers, mappings and frozen state', async () => roomTest(async h => {
  for (let i = 0; i < 3; i++) {
    const host = await h.create(), id = host.room.roomId, room = matchMaker.getLocalRoomById(id);
    host.room.connection.close(); await until(() => host.closed, 'socket dropped');
    await until(() => !matchMaker.getLocalRoomById(id), 'abandoned room removed', 2500);
    const frozen = room.state.snapshotJson; await delay(80); assert.equal(room.state.snapshotJson, frozen); assert.equal(room.clock.running, false);
    assert.equal(room.players.size, 0); assert.equal(room.recovery.size, 0); assert.equal(room.sockets.size, 0); assert.equal(room.playerInputs.size, 0);
    const r = await h.post('join', { roomCode: host.code, nickname: 'Late', versions: h.versions }); assert.equal(r.body.code, 'roomExpired');
  }
}, { network: { ...DEFAULT_TUNING.network, reconnectGraceMs: 150 } }));
