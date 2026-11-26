import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {createRouter,defineServer} from '@colyseus/core';
import {WebSocketTransport} from '@colyseus/ws-transport';
import {Client} from '@colyseus/sdk';
import {DEFAULT_TUNING,PROTOCOL_VERSION} from '@stopthatguy/shared';
import {createRoomLifecycle} from '../../../../apps/server/src/rooms/index.ts';
import {createView} from '../../../../apps/client/src/network/view.ts';
import {TransportFeedbackController} from '../../../../apps/client/src/presentation/vehicles/feedback.ts';
import {transportWorld,transportTuning} from './fixture.ts';
const settings={quality:'auto',muted:false,volume:1,reducedEffects:false};
async function until(probe,label){const end=Date.now()+6000;while(Date.now()<end){if(probe())return;await delay(10);}throw Error(`Timeout: ${label}`);}
test('real server peers: competing exchange, explicit malformed rejection, local cancellation and rematch',async()=>{
 const world=transportWorld(),tuning={...transportTuning,vehicles:{...transportTuning.vehicles,borrowMs:DEFAULT_TUNING.vehicles.borrowMs},timing:{...transportTuning.timing,chaseTimeLimitMs:4500}};
 const versions={protocolVersion:PROTOCOL_VERSION,worldVersion:world.worldVersion,configVersion:tuning.configVersion};
 const lifecycle=createRoomLifecycle({world,tuning}),http=createServer(),peers=[];
 const server=defineServer({greet:false,gracefullyShutdown:false,transport:new WebSocketTransport({server:http}),rooms:lifecycle.rooms,routes:createRouter(lifecycle.endpoints)});
 await server.listen(0,'127.0.0.1');const endpoint=`http://127.0.0.1:${http.address().port}`;
 const read=p=>JSON.parse(p.room.state.snapshotJson);
 const update=p=>{const s=read(p);return p.feedback.update(s,createView(s,p.room.sessionId,'connected',p.error,settings,p.messages,tuning));};
 const command=(p,c)=>p.room.send('command',c);
 const send=(p,id,extra={})=>{p.feedback.submitted([{id,kind:'interact'}]);command(p,{type:'input',frame:{sequence:id,forwardHeld:false,brakeHeld:false,sprintHeld:false,interactHeld:false,actions:[{id,kind:'interact'}],clientTimeMs:null,...extra}});};
 try{
  for(let i=0;i<2;i++){
   const res=await fetch(`${endpoint}/rooms/${i?'join':'create'}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nickname:`Player ${i}`,...(i?{roomCode:read(peers[0]).match.roomCode}:{mode:'normal'}),versions})});assert.equal(res.status,200);
   const room=await new Client(endpoint).consumeSeatReservation((await res.json()).reservation);room.reconnection.enabled=false;
   const p={room,feedback:new TransportFeedbackController(),messages:[],error:null};peers.push(p);
   room.onMessage('message',m=>{if(m.type==='commandRejected'){p.error='invalidRequest';p.messages.push({id:`error-${p.messages.length}`,kind:'warning',text:m.code});}});
   await until(()=>room.state?.snapshotJson,'initial');room.onStateChange(()=>update(p));update(p);
  }
  const [a,b]=peers;
  for(const p of peers)command(p,{type:'setReady',ready:true});await until(()=>read(a).players.every(p=>p.ready),'ready');command(a,{type:'startMatch'});await until(()=>peers.every(p=>read(p).match.phase==='chase'),'chase');
  send(a,1);send(b,1);await until(()=>peers.some(p=>p.feedback.get().state==='competing'),'observed competing claim');
  const loser=peers.find(p=>p.feedback.get().state==='competing'),winner=peers.find(p=>p!==loser);assert.equal(read(loser).players.find(p=>p.id===loser.room.sessionId).vehicleId,null);
  winner.feedback.cancel();assert.equal(winner.feedback.inspect().pendingAction,null);
  await until(()=>read(a).vehicles[0].ownerId!==null,'exchange completes despite clearing local intent');
  assert.equal(read(a).vehicles[0].ownerId,winner.room.sessionId);assert.equal(read(b).vehicles[0].ownerId,winner.room.sessionId);assert.equal(winner.feedback.get().busy,false);
  send(loser,2,{actions:[{id:2,kind:'interact',vehicleId:'forged'}]});await until(()=>loser.messages.length>0,'explicit server rejection');update(loser);assert.equal(loser.feedback.get().state,'notConfirmed');assert.equal(loser.feedback.get().busy,false);assert.equal(read(loser).players.find(p=>p.id===loser.room.sessionId).vehicleId,null);
  await until(()=>read(a).match.phase==='results','results');assert.equal(a.feedback.inspect().pendingAction,null);command(a,{type:'requestRematch'});await until(()=>peers.every(p=>read(p).match.phase==='lobby'),'rematch');assert.ok(peers.every(p=>p.feedback.inspect().pendingAction===null));
 }finally{for(const p of peers){p.feedback.dispose();await p.room.leave();}await server.gracefullyShutdown(false);}
});
