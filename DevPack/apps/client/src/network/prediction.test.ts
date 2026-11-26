import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIXTURE_CHASE_SNAPSHOT, FIXTURE_WORLD } from '@stopthatguy/test-support';
import { NEUTRAL_HELD_CONTROLS, type GameEvent, type ServerSnapshot } from '@stopthatguy/shared';
import { createNetworkAdapter } from './adapter.js';
import type { NetworkSession } from './transport.js';
const held={...NEUTRAL_HELD_CONTROLS,forwardHeld:true};
async function connected(enabled=true) {
  const s=structuredClone(FIXTURE_CHASE_SNAPSHOT),id=s.players[0]!.id;
  let snapshot:(raw:unknown)=>void=()=>{},message:(raw:unknown)=>void=()=>{},close:()=>void=()=>{};
  let listeners=0;
  const session:NetworkSession={id,roomCode:s.match.roomCode,onSnapshot:fn=>{snapshot=fn;listeners++;return()=>{listeners--;};},
    onMessage:fn=>{message=fn;listeners++;return()=>{listeners--;};},onClose:fn=>{close=fn;listeners++;return()=>{listeners--;};},send(){},async close(){}};
  const adapter=createNetworkAdapter({endpoint:'http://localhost:2622',versions:s.match.versions,
    ...(enabled?{presentation:{world:FIXTURE_WORLD}}:{}),transport:{admit:async()=>session}});
  adapter.dispatch({type:'createRoom',nickname:'Test',mode:'normal'});await new Promise(r=>setTimeout(r,0));
  const receive=(value:ServerSnapshot)=>snapshot(JSON.stringify(value));receive(s);
  return{adapter,s,receive,message,close,listeners:()=>listeners};
}
test('provider is opt-in; enabling validates versions and never changes authoritative records',async()=>{
  const f=await connected(false);try{
    assert.equal(f.adapter.samplePresentation(),null);assert.throws(()=>f.adapter.enablePresentation({...FIXTURE_WORLD,worldVersion:'wrong'}));
    f.adapter.enablePresentation(FIXTURE_WORLD);f.receive(f.s);assert.ok(f.adapter.samplePresentation());
    const copy=f.adapter.getSnapshot()!;copy.players[0]!.pose.position.x=999;assert.deepEqual(f.adapter.getSnapshot(),f.s);
  }finally{await f.adapter.dispose();}
  f.adapter.enablePresentation(FIXTURE_WORLD);assert.equal(f.adapter.presentationDiagnostics()!.disposed,true);assert.equal(f.listeners(),0);
});
test('transport queue overflow suspends all local prediction history and keeps authoritative ACKs',async()=>{
  const f=await connected();try{
    for(let batch=0;batch<8;batch++)assert.equal(f.adapter.sampleInput(held,Array.from({length:8},(_,i)=>({id:100+batch*8+i,kind:'left'}))),true);
    assert.equal(f.adapter.presentationDiagnostics()!.active,true);assert.equal(f.adapter.presentationDiagnostics()!.edges,64);
    assert.equal(f.adapter.sampleInput(held,[{id:200,kind:'right'}]),false);
    assert.equal(f.adapter.presentationDiagnostics()!.active,false);assert.equal(f.adapter.presentationDiagnostics()!.edges,0);
    assert.deepEqual(f.adapter.getSnapshot(),f.s);assert.equal(f.adapter.diagnostics().acknowledgedSequence,f.s.players[0]!.lastProcessedInputSequence);
  }finally{await f.adapter.dispose();}
});
test('capture/rejection/clear/menu/disconnect/phase/rematch fence prediction without acknowledging rejected input',async()=>{
  const f=await connected();try{
    f.adapter.sampleInput(held);const before=f.adapter.presentationDiagnostics()!.generation;
    const event:GameEvent={id:1,tick:f.s.match.tick,type:'captureStarted',playerId:f.s.players[1]!.id};
    f.message({type:'event',event});assert.equal(f.adapter.presentationDiagnostics()!.generation,before,'other player capture does not suspend local movement');
    f.message({type:'event',event:{...event,id:2,playerId:f.s.players[0]!.id}});
    assert.equal(f.adapter.presentationDiagnostics()!.active,false);
    f.adapter.sampleInput(held);f.message({type:'commandRejected',commandType:'input',code:'wrongPhase'});
    assert.equal(f.adapter.presentationDiagnostics()!.active,false);assert.equal(f.adapter.getView().connection.error,null);
    assert.equal(f.adapter.diagnostics().acknowledgedSequence,f.s.players[0]!.lastProcessedInputSequence);
    f.adapter.sampleInput(held);f.adapter.clearInput();assert.equal(f.adapter.presentationDiagnostics()!.active,false);
    const lobby=structuredClone(f.s);lobby.match.phase='lobby';lobby.match.tick=0;f.receive(lobby);
    assert.equal(f.adapter.presentationDiagnostics()!.sent,0);f.receive(f.s);f.adapter.sampleInput(held);assert.equal(f.adapter.presentationDiagnostics()!.active,true);
    const mounted=structuredClone(f.s);mounted.players[0]!.locomotion='bicycle';f.receive(mounted);assert.equal(f.adapter.presentationDiagnostics()!.active,false);
    f.receive(f.s);f.adapter.sampleInput(held);f.close();assert.equal(f.adapter.getSnapshot(),null);assert.equal(f.adapter.presentationDiagnostics()!.history,0);assert.equal(f.listeners(),0);
  }finally{await f.adapter.dispose();}
});

test('a shove affecting local movement fences prediction without changing input ACKs', async () => {
  const f = await connected();
  try {
    const local = f.s.players[0]!;
    const remote = f.s.players[1]!;
    const sendShove = (id: number, attackerId: typeof local.id, targetId: typeof local.id | null) => {
      f.message({ type: 'event', event: { type: 'shoveResolved', id, tick: f.s.match.tick + 1,
        attackerId, targetId, hit: targetId !== null } satisfies GameEvent });
    };

    f.adapter.sampleInput(held);
    sendShove(1, remote.id, null);
    assert.equal(f.adapter.presentationDiagnostics()!.active, true, 'remote miss leaves local prediction alone');
    sendShove(2, local.id, null);
    assert.equal(f.adapter.presentationDiagnostics()!.active, false, 'local attacker fences on its miss');

    f.adapter.sampleInput(held);
    sendShove(3, remote.id, local.id);
    assert.equal(f.adapter.presentationDiagnostics()!.active, false, 'local victim fences before the snapshot');

    f.adapter.sampleInput(held);
    const next = structuredClone(f.s);
    next.match.tick += 2;
    next.players[0]!.status.sabotageCooldownUntilTick = next.match.tick + 90;
    f.receive(next);
    assert.equal(f.adapter.presentationDiagnostics()!.active, false, 'authoritative cooldown fences even without an event');
    assert.equal(f.adapter.diagnostics().acknowledgedSequence, local.lastProcessedInputSequence);
    assert.equal(f.adapter.diagnostics().acknowledgedActionId, local.lastProcessedActionId);
    assert.deepEqual(f.adapter.getSnapshot(), next);
  } finally {
    await f.adapter.dispose();
  }
});
