import type { AuthoritativeSnapshot, PlayerRecord, Pose, RouteProgress, WorldData } from '@stopthatguy/shared';
import { confirmedVehicleBinding } from '../../presentation/vehicles/binding.js';
import type { PresentationFrame } from '../../presentation/index.js';
import type { Character } from '../characters/character.js';
import type { CharacterPresentation } from '../characters/animation.js';
import { RiderAnimation, advancePedalPhase } from '../animation/riding.js';
import { VehicleMotion } from './vehicle-motion.js';
import type { VehiclePresentation, VehicleVisual } from '../vehicles/vehicle.js';

/** Binds accepted modes/seats to visuals. Presentation can move poses, never grant a seat. */
export function createCityActors(world:WorldData,characters:Character[],robber:Character,vehicles:VehicleVisual[],robberScooter:VehicleVisual){
  const spawns=world.spawns.filter(s=>s.kind==='vehicle');
  const hidden={x:0,y:-1000,z:0};
  const foot=(pose:Pose,speed=0):CharacterPresentation=>({position:pose.position,yaw:pose.yaw,speedMps:speed,locomotion:speed<.1?'idle':speed>5?'sprint':'run',turn:0});
  const slots=[...characters,robber].map(character=>({character,rider:new RiderAnimation(character),id:'',vehicleId:null as string|null,foot:foot({position:hidden,yaw:0})}));
  const phases=new Map<string,number>();
  const motions=new Map<string,VehicleMotion>();
  const steer=(id:string,pose:Pose,speed:number,dt:number)=>{const m=motions.get(id)??new VehicleMotion();motions.set(id,m);return m.sample(pose,speed,dt);};
  let lastSources:unknown=null;
  let lastScooter:VehiclePresentation|null=null;
  const slope=(route:RouteProgress|null)=>{
    const edge=route&&world.edges.find(e=>e.id===route.edgeId);if(!edge||!route)return 0;
    let distance=route.distanceM;
    for(let i=1;i<edge.centerline.length;i++){
      const a=edge.centerline[i-1]!,b=edge.centerline[i]!,length=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
      if(distance<=length||i===edge.centerline.length-1)return Math.max(-.6,Math.min(.6,Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z))));
      distance-=length;
    }return 0;
  };
  function reset(){for(const s of slots){s.rider.reset();s.id='';s.vehicleId=null;s.foot=foot({position:hidden,yaw:0});}phases.clear();motions.clear();lastScooter=null;}
  function render(dt:number,snapshot:AuthoritativeSnapshot|null,localId:string|null,shown:PresentationFrame|null,distance:(p:Pose['position'])=>number,initial:Pose){
    const local=snapshot?.players.find(p=>p.id===localId);
    const vehicleFrames=new Map<string,{visual:VehicleVisual;frame:VehiclePresentation}>();
    for(const [i,visual] of vehicles.entries()){
      const id=String(spawns[i]!.id),record=snapshot?.vehicles.find(v=>v.id===id);
      const presented=record&&record.id!==local?.vehicleId?shown?.vehicles.find(v=>v.id===id)?.pose:undefined;
      const pose=presented??record?.pose??{position:hidden,yaw:0};
      const phase=advancePedalPhase(phases.get(id)??0,record?.speedMps??0,dt);phases.set(id,phase);
      const frame:VehiclePresentation={position:pose.position,yaw:pose.yaw,speedMps:record?.speedMps??0,steeringRadians:visual.type==='lift'?0:steer(id,pose,record?.speedMps??0,dt),pitch:-slope(record?.route??null),pedalAngleRadians:phase};
      visual.update(dt,frame,distance(pose.position));vehicleFrames.set(id,{visual,frame});
    }
    const r=snapshot?.robber,robberPose=shown?.robber?.pose??r?.pose;
    const carrying=r?.locomotion==='scooter'&&robberPose;
    if(carrying)lastScooter={position:{...robberPose.position},yaw:robberPose.yaw,speedMps:r.speedMps,steeringRadians:steer('robber:scooter',robberPose,r.speedMps,dt),pitch:-slope(r.route)};
    const transferring=slots[characters.length]!.rider.currentPhase!=='onFoot';
    const scooterFrame:VehiclePresentation=carrying?lastScooter!:transferring&&lastScooter?{...lastScooter,speedMps:0}:{position:hidden,yaw:0,speedMps:0,steeringRadians:0};
    robberScooter.update(dt,scooterFrame,distance(scooterFrame.position));
    vehicleFrames.set('robber:scooter',{visual:robberScooter,frame:scooterFrame});
    const players=snapshot?.players.filter(p=>p.connection!=='left')??[];
    function show(index:number,id:string,pose:Pose|undefined,speed:number,vehicleId:string|null,seatIndex:number|null,player?:PlayerRecord){
      const s=slots[index]!;
      const newIdentity=s.id!==id;
      if(newIdentity){s.rider.reset();s.id=id;s.vehicleId=null;s.foot=foot(pose??{position:hidden,yaw:0},speed);}
      if(!pose){s.rider.reset();s.vehicleId=null;s.foot=foot({position:hidden,yaw:0});s.character.update(0,s.foot,1000);return;}
      const target=vehicleId?vehicleFrames.get(vehicleId):undefined;
      if(target){
        const seats=target.visual.definition.seats;
        const seat=seatIndex===null?seats.find(s=>s.role!=='passenger'):seats.filter(s=>s.role==='passenger')[seatIndex];
        if(seat){s.rider.attach(target.visual,seat.id,newIdentity);s.vehicleId=vehicleId;}
        else {s.rider.reset();s.vehicleId=null;s.foot=foot(pose,speed);s.character.update(0,s.foot,distance(pose.position));return;}
      }else{
        s.foot=foot(pose,speed);
        s.rider.detach();
      }
      // A dismount blend still borrows the last vehicle for its full lifetime.
      const binding=s.vehicleId?vehicleFrames.get(s.vehicleId):undefined;
      if(s.vehicleId&&!binding){s.rider.reset();s.vehicleId=null;}
      s.rider.update(dt,{onFoot:s.foot,vehicle:binding?.frame,cameraDistanceM:distance(pose.position),stumble:player?.status.stunnedUntilTick!=null&&snapshot&&player.status.stunnedUntilTick>snapshot.match.tick?1:0});
      if(!target&&s.rider.currentPhase==='onFoot')s.vehicleId=null;
    }
    // Keep each identity's renderer while other players join/leave. Only reclaim
    // departed slots; a changed list order must never restart another rider's blend.
    const assigned=new Set<number>();
    for(const p of players){
      let i=slots.slice(0,characters.length).findIndex(s=>s.id===p.id);
      if(i<0)i=slots.slice(0,characters.length).findIndex((s,j)=>!assigned.has(j)&&!players.some(p=>p.id===s.id));
      if(i<0)continue;assigned.add(i);
      const pose=(p.id===localId?shown?.local?.pose:shown?.players.find(x=>x.id===p.id)?.pose)??p.pose;
      const binding=snapshot&&confirmedVehicleBinding(snapshot,p);
      if(p.vehicleId&&!binding){slots[i]!.rider.reset();slots[i]!.vehicleId=null;}
      show(i,p.id,pose,p.speedMps,binding?.vehicle.id??null,binding?.seatIndex??null,p);
    }
    for(let i=0;i<characters.length;i++)if(!assigned.has(i))show(i,`preview:${i}`,!snapshot&&i===0?initial:undefined,0,null,null);
    show(characters.length,'robber',robberPose,r?.speedMps??0,r?.locomotion==='scooter'?'robber:scooter':null,null);
    lastSources=shown?{tick:shown.tick,local:shown.local?.source??null,remote:shown.players.map(p=>({id:p.id,source:p.source}))}:null;
  }
  return {render,reset,inspect:()=>({presentation:lastSources,riders:slots.filter(s=>s.id).map(s=>({id:s.id,vehicleId:s.vehicleId,...s.rider.inspect()}))}),dispose(){for(const s of slots)s.rider.dispose();}};
}
