/// <reference lib="dom" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFixtureSimulationSetup, FIXTURE_SNAPSHOTS } from '@stopthatguy/test-support';
import { createSimulation, getFixedDeltaMs, segmentEntersVolume } from '@stopthatguy/simulation';
import { DEFAULT_TUNING, NEUTRAL_HELD_CONTROLS, type ServerSnapshot } from '@stopthatguy/shared';
import { LISBON_CITY_WORLD } from '@stopthatguy/world';
import { MatchSimulation } from '../../../apps/server/src/adapters/match-simulation.js';
import { decodeSnapshot } from '../../../apps/client/src/network/decode.js';
import { createNetworkAdapter } from '../../../apps/client/src/network/adapter.js';
import type { NetworkSession } from '../../../apps/client/src/network/transport.js';
import { citySurfaces } from '../../../apps/client/src/render/city/layout.js';

function chase() {
  const setup=createFixtureSimulationSetup({world:LISBON_CITY_WORLD,seed:4});
  const host=new MatchSimulation(setup,()=>{}),sim=createSimulation(),state=sim.createInitialState(setup);
  const delta=getFixedDeltaMs(setup.tuning);
  for(let i=0;i<340;i++){host.advance(delta);sim.step(state,[],delta);}
  return {host,sim,state,snapshot:host.snapshot()};
}
test('server cue envelope equals same-tick public query; each player gets its own legal directions',()=>{
  const {snapshot,sim,state}=chase();assert.equal(snapshot.match.phase,'chase');
  assert.ok(snapshot.chaseCues!.length>=2);
  for(const c of snapshot.chaseCues!)assert.deepEqual(c.legalActions,sim.queryLegalActions(state,c.playerId));
  assert.notDeepEqual(snapshot.chaseCues![0]!.legalActions,snapshot.chaseCues![1]!.legalActions);
  const decoded=decodeSnapshot(JSON.stringify(snapshot),snapshot.match.versions,snapshot.players[0]!.id);
  assert.deepEqual(decoded,snapshot);
  assert.equal(decoded.chaseCues![0]!.legalActions.interact,null);
  assert.equal(decoded.chaseCues![0]!.legalActions.canSabotage,false);
});
test('cue metadata is additive; malformed present metadata, foreign IDs and early buffers fail closed',()=>{
  const {snapshot}=chase(),id=snapshot.players[0]!.id;
  const decode=(v:unknown)=>decodeSnapshot(JSON.stringify(v),snapshot.match.versions,id);
  const old=structuredClone(snapshot);delete old.chaseCues;assert.deepEqual(decode(old),old);
  for(const change of [
    (s:any)=>s.chaseCues=null,
    (s:any)=>s.chaseCues.push(s.chaseCues[0]),
    (s:any)=>s.chaseCues[0].playerId='foreign',
    (s:any)=>s.chaseCues[0].robberVisible=1,
    (s:any)=>s.chaseCues[0].legalActions.left={kind:'laneChange',toLaneIndex:-1},
    (s:any)=>s.chaseCues[0].legalActions.right={kind:'turn',junctionId:'j',toEdgeId:'e',label:'Road',earlyBuffer:true},
    (s:any)=>s.chaseCues[0].legalActions.interact={kind:'borrow',vehicleId:'wrong-key'},
    (s:any)=>s.chaseCues[0].legalActions.interact={kind:['mount'],vehicleId:'v'},
    (s:any)=>s.match.phase='results',
  ]){const bad=structuredClone(snapshot);change(bad);assert.throws(()=>decode(bad));}
  assert.throws(()=>decodeSnapshot(JSON.stringify(snapshot),{...snapshot.match.versions,protocolVersion:1},id));
});
test('LOS uses torso height and authored box/cylinder geometry, including a blocked real host snapshot',()=>{
  const from={x:0,y:.9,z:0},to={x:0,y:.9,z:10};
  assert.equal(segmentEntersVolume(from,to,{shape:'box',center:{x:0,y:3,z:5},halfExtents:{x:2,y:1,z:1},yaw:0}),null);
  assert.notEqual(segmentEntersVolume(from,to,{shape:'cylinder',center:{x:0,y:1,z:5},radiusM:1,heightM:2}),null);
  const setup=createFixtureSimulationSetup({world:LISBON_CITY_WORLD,seed:4});
  // Labeled rule fixture: a high wall crosses sight, leaving feet/spawns outside the collider.
  setup.world=structuredClone(setup.world);
  setup.world.colliders.push({id:'test-torso-wall' as never,shape:'box',center:{x:100,y:1.2,z:17},halfExtents:{x:10,y:.5,z:.5},yaw:0});
  const host=new MatchSimulation(setup,()=>{});for(let i=0;i<340;i++)host.advance(getFixedDeltaMs(setup.tuning));
  assert.equal(host.snapshot().chaseCues![0]!.robberVisible,false);
  assert.equal(chase().snapshot.chaseCues![0]!.robberVisible,true);
});
test('adapter binds local cues and drops them on omission, departure, result/lobby and disconnect',async()=>{
  const {snapshot}=chase(),id=snapshot.players[0]!.id;
  let receive:(raw:unknown)=>void=()=>{},close:()=>void=()=>{};
  const session:NetworkSession={id,roomCode:snapshot.match.roomCode,onSnapshot:fn=>{receive=fn;return()=>{};},onMessage:()=>()=>{},onClose:fn=>{close=fn;return()=>{};},send(){},async close(){}};
  const adapter=createNetworkAdapter({endpoint:'http://localhost:2620',versions:snapshot.match.versions,transport:{admit:async()=>session}});
  adapter.dispatch({type:'createRoom',nickname:'Ana',mode:'normal'});await new Promise(r=>setTimeout(r,0));
  const send=(s:ServerSnapshot)=>receive(JSON.stringify(s));
  try{
    send(snapshot);assert.equal(adapter.getView().actions!.left,snapshot.chaseCues![0]!.legalActions.left.kind);
    assert.equal(adapter.getView().robber!.visible,snapshot.chaseCues![0]!.robberVisible);
    const without=structuredClone(snapshot);delete without.chaseCues;send(without);assert.equal(adapter.getView().actions,null);assert.equal(adapter.getView().robber,null);
    send(snapshot);const left=structuredClone(snapshot);left.players[0]!.connection='left';left.players[0]!.participation='forfeit';left.chaseCues=left.chaseCues!.slice(1);send(left);assert.equal(adapter.getView().actions,null);
    const result:ServerSnapshot={...structuredClone(snapshot),match:{...snapshot.match,phase:'results',result:structuredClone(FIXTURE_SNAPSHOTS.captureResult.match.result)},chaseCues:[]};send(result);assert.equal(adapter.getView().actions,null);
    const lobby:ServerSnapshot={...structuredClone(snapshot),match:{...snapshot.match,phase:'lobby',tick:0},chaseCues:[]};send(lobby);assert.equal(adapter.getView().robber,null);
    send(snapshot);close();assert.equal(adapter.getView().actions,null);assert.equal(adapter.getSnapshot(),null);
  }finally{await adapter.dispose();}
});
test('city rendering covers all authored physical streets without duplicating reverse lanes or changing grades',()=>{
  const surfaces=citySurfaces(LISBON_CITY_WORLD),physical=new Set(LISBON_CITY_WORLD.edges.map(e=>[e.from,e.to].sort().join('/')));
  assert.equal(new Set(surfaces.map(s=>s.id)).size,physical.size);
  assert.ok(surfaces.some(s=>s.a.y!==s.b.y));assert.ok(surfaces.some(s=>s.foot&&s.width===4));
  for(const s of surfaces){const edge=LISBON_CITY_WORLD.edges.find(e=>e.id===s.id)!;assert.ok(edge.centerline.includes(s.a)&&edge.centerline.includes(s.b));assert.ok(s.width/2>=Math.max(...edge.laneOffsetsM.map(Math.abs))+DEFAULT_TUNING.movement.bodyRadiusM);}
});
test('late input phase rejection is discarded across results while real command failures remain visible',async()=>{
  const {snapshot}=chase(),id=snapshot.players[0]!.id;
  let receive:(raw:unknown)=>void=()=>{},message:(raw:unknown)=>void=()=>{};
  const session:NetworkSession={id,roomCode:snapshot.match.roomCode,onSnapshot:fn=>{receive=fn;return()=>{};},onMessage:fn=>{message=fn;return()=>{};},onClose:()=>()=>{},send(){},async close(){}};
  const adapter=createNetworkAdapter({endpoint:'http://localhost:2620',versions:snapshot.match.versions,transport:{admit:async()=>session}});
  adapter.dispatch({type:'createRoom',nickname:'Ana',mode:'normal'});await new Promise(r=>setTimeout(r,0));
  try{
    snapshot.players[0]!.lastProcessedInputSequence=12;snapshot.players[0]!.lastProcessedActionId=8;
    receive(JSON.stringify(snapshot));
    adapter.sampleInput({...NEUTRAL_HELD_CONTROLS,forwardHeld:true},[{id:9,kind:'capture'}]);
    assert.equal(adapter.diagnostics().pendingActions,1);
    const late={type:'commandRejected',commandType:'input',code:'wrongPhase'};
    // Rejection may arrive before the server's throttled terminal state patch.
    message(late);assert.equal(adapter.getView().connection.error,null);assert.equal(adapter.diagnostics().pendingActions,0);
    assert.equal(adapter.diagnostics().acknowledgedSequence,12);assert.equal(adapter.diagnostics().acknowledgedActionId,8);
    const result:ServerSnapshot={...structuredClone(snapshot),match:{...snapshot.match,phase:'results',result:structuredClone(FIXTURE_SNAPSHOTS.captureResult.match.result)},chaseCues:[]};
    receive(JSON.stringify(result));message(late);assert.equal(adapter.getView().connection.error,null);
    message({type:'commandRejected',commandType:'input',code:'malformed'});assert.equal(adapter.getView().connection.error,'invalidRequest');
    message(late);assert.equal(adapter.getView().connection.error,'invalidRequest');
    adapter.dispatch({type:'requestRematch'});assert.equal(adapter.getView().connection.error,null);
    message({type:'commandRejected',commandType:'requestRematch',code:'wrongPhase'});assert.equal(adapter.getView().connection.error,'invalidRequest');
  }finally{await adapter.dispose();}
});
