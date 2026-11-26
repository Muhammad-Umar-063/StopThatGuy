import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createRouter, defineServer, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DEFAULT_TUNING, PROTOCOL_VERSION, NEUTRAL_HELD_CONTROLS } from '@stopthatguy/shared';
import { FIRST_STREET_WORLD } from '@stopthatguy/world';
import { createRoomLifecycle } from '../../../server/src/rooms/index.js';
import { createNetworkAdapter, type NetworkAdapter } from './adapter.js';
import { createColyseusTransport } from './transport.js';
async function until(probe: () => unknown, label: string, ms = 4000) { const end = performance.now() + ms; while (performance.now() < end) { if (probe()) return; await delay(10); } assert.fail(`Timeout: ${label}`); }
async function run(work: (h: { make: (fetcher?: typeof fetch) => NetworkAdapter; drop: (a: NetworkAdapter) => Promise<void>; shutdown: () => Promise<void> }) => Promise<void>) {
  const tuning = { ...DEFAULT_TUNING, timing: { ...DEFAULT_TUNING.timing, countdownMs: 0, introMs: 0, chaseTimeLimitMs: 30000 } };
  const versions = { protocolVersion: PROTOCOL_VERSION, worldVersion: FIRST_STREET_WORLD.worldVersion, configVersion: tuning.configVersion };
  const http = createServer(), lifecycle = createRoomLifecycle({ world: FIRST_STREET_WORLD, tuning });
  const server = defineServer({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport({ server: http }), rooms: lifecycle.rooms, routes: createRouter(lifecycle.endpoints) });
  await server.listen(0, '127.0.0.1'); const address = http.address(); assert.ok(address && typeof address === 'object'); const endpoint = `http://127.0.0.1:${address.port}`;
  const adapters: NetworkAdapter[] = [];
  const make = (fetcher?: typeof fetch) => { const a = createNetworkAdapter({ endpoint, versions, tuning, presentation: { world: FIRST_STREET_WORLD }, transport: createColyseusTransport(endpoint, fetcher) }); adapters.push(a); return a; };
  try { await work({ make, drop: async a => { const id = a.getView().localPlayer!.id; const listing = (await matchMaker.query({ name: 'chase' }))[0]!; matchMaker.getLocalRoomById(listing.roomId)!.clients.get(id)!.leave(4002); }, shutdown: async () => { for (const r of await matchMaker.query({ name: 'chase' })) matchMaker.getLocalRoomById(r.roomId)!.onBeforeShutdown(); } }); }
  finally { await Promise.all(adapters.map(a => a.dispose())); for (const r of await matchMaker.query({ name: 'chase' })) await matchMaker.getLocalRoomById(r.roomId)?.disconnect(); await server.gracefullyShutdown(false); }
}

test('real adapter restores the same session and resets presentation/input while requiring fresh neutral input', async () => run(async h => {
  const a = h.make(), b = h.make(); a.dispatch({ type: 'createRoom', nickname: 'Ana', mode: 'normal' }); await until(() => a.getView().lobby, 'host');
  b.dispatch({ type: 'joinRoom', nickname: 'Bruno', roomCode: a.getView().lobby!.roomCode }); await until(() => b.getView().lobby, 'guest');
  for (const p of [a, b]) p.dispatch({ type: 'setReady', ready: true }); await until(() => a.getView().lobby?.canStart, 'ready'); a.dispatch({ type: 'startMatch' }); await until(() => a.getView().phase === 'chase', 'chase');
  const id = a.getView().localPlayer!.id; a.sampleInput({ ...NEUTRAL_HELD_CONTROLS, forwardHeld: true }, [{ id: 5, kind: 'right' }]);
  await until(() => a.diagnostics().acknowledgedActionId === 5, 'ACK');
  const seen: string[] = []; const stop = a.subscribe(v => seen.push(v.connection.state)); await h.drop(a);
  await until(() => seen.includes('reconnecting') && a.getView().connection.state === 'connected', 'recovered');
  assert.equal(a.getView().localPlayer!.id, id); assert.equal(a.diagnostics().pendingActions, 0);
  assert.equal(a.sampleInput({ ...NEUTRAL_HELD_CONTROLS, forwardHeld: true }, [{ id: 5, kind: 'right' }]), false);
  assert.equal(a.sampleInput(NEUTRAL_HELD_CONTROLS), true);
  assert.equal(a.sampleInput(NEUTRAL_HELD_CONTROLS, [{ id: 6, kind: 'left' }]), true);
  await until(() => a.diagnostics().acknowledgedActionId === 6, 'new input');
  assert.equal(a.getView().connection.error, null); stop();
  for (let i = 0; i < 3; i++) { await h.drop(a); await until(() => a.getView().connection.state === 'reconnecting', 'drop'); await until(() => a.getView().connection.state === 'connected', 'repeat recovery'); }
  await a.dispose(); await a.dispose(); assert.equal(a.diagnostics().listeners, 0); assert.equal(a.diagnostics().pendingFrames, 0); assert.equal(a.getSnapshot(), null);
}));

test('explicit leave during in-flight recovery forfeits immediately and aborts the request', async () => run(async h => {
  let aborted = false, requested = false;
  const fetcher: typeof fetch = async (url, init) => {
    if (String(url).endsWith('/rooms/resume')) { requested = true; return new Promise<Response>((_, reject) => { init!.signal!.addEventListener('abort', () => { aborted = true; reject(new Error('cancelled')); }, { once: true }); }); }
    return fetch(url, init);
  };
  const a = h.make(fetcher), b = h.make();
  a.dispatch({ type: 'createRoom', nickname: 'Ana', mode: 'normal' });
  await until(() => a.getView().lobby, 'host');
  b.dispatch({ type: 'joinRoom', nickname: 'Bruno', roomCode: a.getView().lobby!.roomCode });
  await until(() => b.getView().lobby, 'observer');
  const id = a.getView().localPlayer!.id;
  await h.drop(a); await until(() => requested, 'resume request');
  a.dispatch({ type: 'leaveRoom' });
  await until(() => aborted, 'recovery request cancelled');
  await until(() => b.getSnapshot()?.players.every(player => player.id !== id), 'seat removed before grace', 2000);
  await until(() => a.getView().connection.state === 'idle', 'client left');
  await a.dispose();
  assert.equal(a.getSnapshot(), null); assert.equal(a.diagnostics().listeners, 0);
}));

test('graceful restart ends the in-memory match with a clear message and no recovery loop', async () => run(async h => {
  const a = h.make(); a.dispatch({ type: 'createRoom', nickname: 'Ana', mode: 'practice' }); await until(() => a.getView().lobby, 'host');
  await h.shutdown(); await until(() => a.getView().connection.state === 'disconnected', 'restart notice');
  assert.ok(a.getView().messages.some(m => m.text.includes('server restarted'))); assert.equal(a.getSnapshot(), null);
}));
