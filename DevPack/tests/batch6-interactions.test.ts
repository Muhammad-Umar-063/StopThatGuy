import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ServerSnapshot, UiViewModel, PlayerId } from '@stopthatguy/shared';
import { vehicleArena, vehicleGame, interact, PLAYERS, IMMEDIATE_TUNING } from './integration/batch5/vehicles/fixture.js';
import { createView } from '../apps/client/src/network/view.js';
import { TransportFeedbackController } from '../apps/client/src/presentation/vehicles/feedback.js';
import { RecoverySceneState } from '../apps/client/src/presentation/vehicles/recovery.js';
import { confirmedVehicleBinding } from '../apps/client/src/presentation/vehicles/binding.js';
import './integration/batch6/interactions/actors.test.mjs';
const settings = { quality: 'auto', muted: false, volume: 1, reducedEffects: false } as const;
function setup(borrow=false) {
 const world=vehicleArena();if(borrow)for(const s of world.spawns)if(s.kind==='vehicle'){s.access='borrowable';s.borrowSource='consentingAdultNpc';}
 const game=vehicleGame(world);game.step();
 const read=()=>{const snapshot=game.snapshot();return {...snapshot,chaseCues:snapshot.players.map(p=>({playerId:p.id,legalActions:game.sim.queryLegalActions(game.state,p.id),robberVisible:false}))} as ServerSnapshot;};
 const view=(snapshot:ServerSnapshot,id:PlayerId=PLAYERS.ana)=>createView(snapshot,id,'connected',null,settings,[],IMMEDIATE_TUNING);
 const c=new TransportFeedbackController();c.update(read(),view(read()));
 return {game,read,view,c};
}
test('request is pending only; atomic server binding confirms mount and safe dismount',()=>{
 const {game,read,view,c}=setup();const before=read();assert.match(c.get().announcement,/Mount/);const cueKey=c.get().announcementKey;c.update(before,view(before));assert.equal(c.get().announcementKey,cueKey,'unchanged cues are not reannounced');c.submitted([{id:1,kind:'interact'}]);
 assert.equal(c.get().state,'pending');assert.equal(c.inspect().pendingAction,1);assert.equal(before.players.find(p=>p.id===PLAYERS.ana)!.vehicleId,null);
 game.step([interact()]);const mounted=read();assert.equal(c.update(mounted,view(mounted)).state,'confirmed');assert.match(c.get().title,/Mounted/);
 c.submitted([{id:2,kind:'interact'}]);game.step([interact(PLAYERS.ana,2)]);const foot=read();assert.equal(c.update(foot,view(foot)).title,'Back on foot');
 assert.equal(confirmedVehicleBinding(foot,foot.players.find(p=>p.id===PLAYERS.ana)!),null);
});
test('two same-tick claims expose current competing owner without phantom loser mount',()=>{
 const {game,read,view,c}=setup();const other=new TransportFeedbackController();other.update(read(),view(read(),PLAYERS.bruno));c.submitted([{id:1,kind:'interact'}]);other.submitted([{id:1,kind:'interact'}]);
 game.step([interact(),interact(PLAYERS.bruno)]);const s=read();const states=[c.update(s,view(s)).state,other.update(s,view(s,PLAYERS.bruno)).state];assert.deepEqual(states.sort(),['competing','confirmed']);
 assert.equal(s.players.filter(p=>p.vehicleId!==null).length,1);assert.equal(s.vehicles.filter(v=>v.ownerId).length,1);
});
test('competing copy clears as soon as the authoritative vehicle becomes available',()=>{
 const {game,read,view,c}=setup();c.submitted([{id:1,kind:'interact'}]);game.step([interact(PLAYERS.bruno),interact()]);let s=read();
 const winner=s.vehicles[0]!.ownerId!,loser=s.players.find(p=>p.id!==winner&&p.lastProcessedActionId===1)!;
 const loserFeedback=winner===PLAYERS.ana?new TransportFeedbackController():c;
 if(winner===PLAYERS.ana){const before=setup().read();loserFeedback.update(before,view(before,loser.id));loserFeedback.submitted([{id:1,kind:'interact'}]);}
 assert.equal(loserFeedback.update(s,view(s,loser.id)).state,'competing');game.step([interact(winner,2)]);s=read();for(const cue of s.chaseCues!)cue.legalActions.interact=null;assert.equal(loserFeedback.update(s,view(s,loser.id)).state,'unavailable','freed ownership clears even without a new in-range cue');s=read();assert.equal(loserFeedback.update(s,view(s,loser.id)).state,'ready');assert.match(loserFeedback.get().title,/Mount/);
});
test('consent progress is authoritative and cancellation does not promise server cancellation',()=>{
 const {game,read,view,c}=setup(true);assert.match(c.get().title,/Borrow/);c.submitted([{id:1,kind:'interact'}]);game.step([interact()]);let s=read();
 assert.equal(c.update(s,view(s)).state,'exchanging');assert.equal(s.players.find(p=>p.id===PLAYERS.ana)!.vehicleId,null);assert.equal(c.get().progress,s.interactables.find(i=>i.actorId===PLAYERS.ana)!.progress);
 c.cancel();assert.equal(c.inspect().pendingAction,null);assert.equal(c.get().state,'exchanging','server exchange remains visible after local cancellation');
 for(let i=0;i<100;i++)game.step();s=read();c.update(s,view(s));assert.ok(confirmedVehicleBinding(s,s.players.find(p=>p.id===PLAYERS.ana)!));assert.equal(c.get().busy,false);
});
test('cumulative ACK does not invent rejection or success for skipped intermediate snapshots',()=>{
 const {game,read,view,c}=setup();c.submitted([{id:1,kind:'interact'}]);game.step([interact()]);game.step([interact(PLAYERS.ana,2)]);const s=read();
 assert.equal(c.update(s,view(s)).state,'notConfirmed');assert.equal(c.get().title,'No transport change confirmed');assert.equal(s.players.find(p=>p.id===PLAYERS.ana)!.lastProcessedActionId,2);
});
test('new adapter error clears unacknowledged local intent; repeated IDs cannot revive it',()=>{
 const {read,view,c}=setup();const s=read(),v=view(s);c.submitted([{id:8,kind:'interact'}]);
 const errorView:UiViewModel={...v,connection:{state:'connected',error:'invalidRequest'},messages:[{id:'failure-1',kind:'warning',text:'Input rejected'}]};
 c.update(s,errorView);assert.equal(c.get().busy,false);assert.equal(c.get().state,'notConfirmed');c.submitted([{id:8,kind:'interact'}]);assert.equal(c.inspect().pendingAction,null);
 c.submitted([{id:9,kind:'interact'}]);assert.equal(c.get().state,'pending','old notice cannot reject a fresh action');
});
test('phase, disconnect, stun and disposal clear local attempts without touching snapshots',()=>{
 const {read,view,c}=setup();const s=read(),before=structuredClone(s),v=view(s);c.submitted([{id:1,kind:'interact'}]);
 c.update(s,{...v,connection:{state:'reconnecting',error:null}});assert.equal(c.inspect().pendingAction,null);assert.equal(c.get().state,'reconnecting');
 c.update(s,v);c.submitted([{id:2,kind:'interact'}]);c.update(s,{...v,phase:'results'});assert.equal(c.get().busy,false);
 c.update(s,v);c.submitted([{id:3,kind:'interact'}]);c.update(s,{...v,localPlayer:{...v.localPlayer!,stunned:true}});assert.equal(c.get().busy,false);
 c.dispose();assert.equal(c.inspect().disposed,true);assert.deepEqual(s,before);
});
test('binding requires matching owner, mode and passenger seat even during disconnect grace',()=>{
 const {game,read}=setup();game.step([interact()]);const s=read(),p=s.players.find(p=>p.id===PLAYERS.ana)!;
 assert.ok(confirmedVehicleBinding(s,p));p.connection='disconnected';assert.ok(confirmedVehicleBinding(s,p));s.vehicles[0]!.ownerId=PLAYERS.bruno;assert.equal(confirmedVehicleBinding(s,p),null);
 const lift=s.vehicles[0]!;lift.type='lift';lift.ownerId=null;lift.passengerIds=[p.id,null];p.locomotion='passenger';p.seatIndex=0;assert.ok(confirmedVehicleBinding(s,p));p.seatIndex=1;assert.equal(confirmedVehicleBinding(s,p),null);p.seatIndex=0;p.connection='left';assert.equal(confirmedVehicleBinding(s,p),null);
});
test('recovery retains rendering but requires complete current authority for input',()=>{
 const {read,view}=setup();const s=read(),v=view(s),r=new RecoverySceneState();assert.equal(r.update(s,v).inputReady,true);
 const reconnect:UiViewModel={...v,phase:null,localPlayer:null,connection:{state:'reconnecting',error:null}};
 const held=r.update(null,reconnect);assert.equal(held.snapshot,s);assert.equal(held.view.localPlayer?.id,v.localPlayer?.id);assert.equal(held.playing,true);assert.equal(held.inputReady,false);
 const early=r.update(null,{...v,connection:{state:'connected',error:null}});assert.equal(early.inputReady,false);assert.equal(early.playing,true);assert.equal(early.snapshot,s);
 assert.equal(r.update(s,v).inputReady,true);r.reset();assert.equal(r.update(null,reconnect).snapshot,null);
});
import './integration/batch6/interactions/server.test.mjs';
