import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {loadVehicle} from '../../../../apps/client/src/render/vehicles/vehicle.ts';
import {loadCharacter} from '../../../../apps/client/src/render/characters/character.ts';
import {RiderAnimation,loadRidingCharacter,advancePedalPhase} from '../../../../apps/client/src/render/animation/riding.ts';
import {fixture,foot,vehicleInput,resources,settle,skinned,bytes} from './fixture.mjs';

test('T023 cadence uses supplied motion and freezes at rest; signed reverse and frame partition agree',()=>{
 let a=0,b=0;for(let i=0;i<60;i++)a=advancePedalPhase(a,5,1/60);for(let i=0;i<30;i++)b=advancePedalPhase(b,5,1/30);
 assert.ok(Math.abs(a-b)<1e-12);assert.equal(advancePedalPhase(a,0,.2),a);assert.ok(Math.abs(advancePedalPhase(advancePedalPhase(0,5,.1),-5,.1))<1e-12);
 for(const args of [[0,NaN,.1],[0,1,-1],[0,1,.3],[NaN,0,0]])assert.throws(()=>advancePedalPhase(...args),RangeError);
});

test('T023 actual rigs: every seat/LOD, full pedal and steering ranges, yaw/slope/lean keep contacts reachable',async()=>fixture(async scene=>{
 let worst={errorM:0};
 for(const type of ['bicycle','scooter','lift']){const v=await loadVehicle(scene,type);
  for(const identity of ['player','robber']){const c=await loadCharacter(scene,identity),r=new RiderAnimation(c);
   for(const seat of v.definition.seats){r.attach(v,seat.id,true);
    for(const distance of [4,17,45])for(const yaw of [0,Math.PI/2])for(const pitch of [-.3,0,.3])for(const steer of [-.6,0,.6])for(let k=0;k<8;k++){
     const p=vehicleInput({position:{x:2,y:.5,z:10},yaw,pitch,roll:.15,steeringRadians:steer,pedalAngleRadians:k*Math.PI/4,speedMps:6});v.update(0,p,distance);r.update(0,{onFoot:foot(),vehicle:p,cameraDistanceM:distance});
     for(const contact of r.inspect().contacts)if(contact.errorM>worst.errorM)worst={type,identity,seat:seat.id,distance,yaw,pitch,steer,k,...contact};
     assert.ok(c.inspect().position.every(Number.isFinite));
    }
   }
   r.dispose();c.dispose();
  }v.dispose();
 }
 console.log('T023 worst contact',worst);assert.ok(worst.errorM<.012,JSON.stringify(worst));
}));

test('T023 attach/detach/reset are idempotent, interruptible, and preserve supplied state plus foot locomotion',async()=>fixture(async scene=>{
 const v=await loadVehicle(scene,'bicycle'),c=await loadCharacter(scene,'player'),r=new RiderAnimation(c),p=vehicleInput();v.update(0,p,4);
 const frame={onFoot:foot(),vehicle:p,cameraDistanceM:4},copy=JSON.stringify(frame);
 r.attach(v,'rider');for(let i=0;i<20;i++){r.update(1/60,frame);r.attach(v,'rider');}const mid=r.inspect();assert.equal(mid.phase,'mounting');assert.ok(mid.blend>.4&&mid.blend<.5);
 r.detach();r.update(.1,frame);assert.ok(r.inspect().blend<mid.blend);r.attach(v,'rider');r.update(.1,frame);assert.equal(r.inspect().phase,'mounting');
 for(let i=0;i<60;i++)r.update(1/60,frame);assert.equal(r.inspect().phase,'riding');r.detach();r.update(0,frame);assert.equal(r.inspect().phase,'dismounting');
 for(let i=0;i<60;i++)r.update(1/60,frame);assert.equal(r.inspect().phase,'onFoot');assert.deepEqual(c.inspect().position,[-1,0,0]);assert.equal(JSON.stringify(frame),copy);
 r.attach(v,'rider',true);r.update(0,frame);assert.equal(scene.getMeshByName('player:contact').isEnabled(),false);r.reset();assert.equal(scene.getMeshByName('player:contact').isEnabled(),true);
 const run={...frame,onFoot:foot({speedMps:7,locomotion:'sprint'})};for(let i=0;i<120;i++)r.update(1/60,run);assert.ok(c.inspect().weights[2]>.99);
 const snapshot=r.inspect();assert.throws(()=>r.attach(v,'unknown'),RangeError);assert.deepEqual(r.inspect(),snapshot);r.attach(v,'rider',true);assert.throws(()=>r.update(.1,{...frame,vehicle:undefined}),RangeError);
 r.dispose();r.dispose();v.dispose();c.dispose();
}));

test('T023 lazy ownership: delayed/cancelled load, failure, remount and disposal plateau',async()=>fixture(async scene=>{
 const base=resources(scene),fetch=globalThis.fetch;
 let release;globalThis.fetch=async(url,options)=>{await new Promise(r=>{release=r;});return fetch(url,options);};
 const abort=new AbortController(),pending=loadRidingCharacter(scene,'player',{signal:abort.signal});abort.abort();release?.();await assert.rejects(pending,e=>e.code==='cancelled');globalThis.fetch=fetch;await settle();assert.deepEqual(resources(scene),base);
 await assert.rejects(loadRidingCharacter(scene,'player',{baseUrl:'http://fixture/missing/'}),/404/);await settle();assert.deepEqual(resources(scene),base);
 const boundary=new AbortController();const observer=scene.onNewTransformNodeAddedObservable.add(n=>{if(n.name==='character.player:placement')queueMicrotask(()=>queueMicrotask(()=>boundary.abort()));});
 await assert.rejects(loadRidingCharacter(scene,'player',{signal:boundary.signal}),e=>e.code==='cancelled');scene.onNewTransformNodeAddedObservable.remove(observer);await settle();assert.deepEqual(resources(scene),base,'cancellation between character and rider promise completion');
 for(let repeat=0;repeat<3;repeat++){
  const v=await loadVehicle(scene,'scooter'),owner=await loadRidingCharacter(scene,'robber'),p=vehicleInput();v.update(0,p,4);
  for(let i=0;i<10;i++){owner.animation.attach(v,'rider',true);owner.animation.update(.016,{onFoot:foot(),vehicle:p,cameraDistanceM:4,stumble:1});owner.animation.reset();}
  owner.dispose();owner.dispose();v.dispose();await settle();assert.deepEqual(resources(scene),base);
 }
 const owner=await loadRidingCharacter(scene,'player');scene.dispose();owner.dispose();assert.equal(scene.meshes.length,0);
}));

test('T023 actual CPU-deformed palms/soles maintain contact without inversion across rigs, LODs and the full articulation envelope',async()=>fixture(async scene=>{
 let poses=0,worstSkinGapM=0;
 for(const type of ['bicycle','scooter','lift']){const v=await loadVehicle(scene,type);
  for(const identity of ['player','robber']){const c=await loadCharacter(scene,identity),r=new RiderAnimation(c);
   const bones=scene.getMeshByName(`${identity}:LOD0`).skeleton.bones;
   for(const seat of v.definition.seats){r.attach(v,seat.id,true);
    for(const distance of [4,17,45])for(const yaw of [0,Math.PI/2])for(const steer of [-.6,0,.6])for(let k=0;k<8;k++){
     const p=vehicleInput({position:{x:1,y:.4,z:8},yaw,pitch:k%2?.3:-.3,roll:k%2?-.2:.2,steeringRadians:steer,pedalAngleRadians:k*Math.PI/4,speedMps:6});
     v.update(0,p,distance);r.update(0,{onFoot:foot(),vehicle:p,cameraDistanceM:distance});const points=skinned(scene,c,p);
     const frame=Matrix.RotationYawPitchRoll(p.yaw,p.pitch,p.roll);frame.setTranslation(Vector3.FromArray([p.position.x,p.position.y,p.position.z]));const inverse=Matrix.Invert(frame),up=Vector3.TransformNormal(new Vector3(0,1,0),frame);
     for(let i=0;i<4;i++){
      const side=i%2?'R':'L',hand=i<2,name=`${hand?'hand':'foot'}.${side}`,id=bones.findIndex(b=>b.name===name),vertices=points.filter(p=>p.j.some((j,k)=>j===id&&p.w[k]>.999)),anchor=new Vector3();assert.ok(vertices.length>50);
      v.anchorToRef((hand?seat.hands:seat.feet)[i%2],anchor);Vector3.TransformCoordinatesToRef(anchor,inverse,anchor);
      const gap=Math.min(...vertices.map(p=>p.p[1]))-anchor.y;worstSkinGapM=Math.max(worstSkinGapM,Math.abs(gap));assert.ok(gap>-.001&&gap<.005,`${type}/${identity}/${seat.id}/${distance}/${k}/${name}: skin gap ${gap}`);
      if(!hand){const node=c.animator.joints.get(name),soleUp=Vector3.TransformNormal(new Vector3(0,1,0),node.computeWorldMatrix(true)).normalize();assert.ok(Vector3.Dot(up,soleUp)>.99999,'foot never inverts');}
     }
     const hips=c.animator.joints.get('hips');hips.computeWorldMatrix(true);const seatPoint=new Vector3();v.anchorToRef(seat.seat,seatPoint);assert.ok(Vector3.Distance(hips.absolutePosition.subtract(up.scale(.12)),seatPoint)<1e-5);
     Vector3.TransformCoordinatesToRef(seatPoint,inverse,seatPoint);
     const pelvis=points.filter(p=>p.j.some((j,k)=>j===0&&p.w[k]>.999)&&Math.abs(p.p[0]-seatPoint.x)<.15&&Math.abs(p.p[2]-seatPoint.z)<.15);
     assert.ok(pelvis.length>10);const seatGap=Math.min(...pelvis.map(p=>p.p[1]))-seatPoint.y;assert.ok(seatGap>-.001&&seatGap<.005,`${type}/${identity} actual pelvis floats/penetrates seat: ${seatGap}`);
     poses++;
    }
   }r.dispose();c.dispose();
  }v.dispose();
 }
 console.log(`T023 skin: ${poses} poses, maximum actual palm/sole gap ${worstSkinGapM} m`);
}));

test('T023 transfer boundaries preserve all joint transforms, including moving feet and different yaw',async()=>fixture(async scene=>{
 const v=await loadVehicle(scene,'bicycle'),c=await loadCharacter(scene,'player'),r=new RiderAnimation(c),p=vehicleInput();v.update(0,p,4);
 const frame={onFoot:foot({yaw:Math.PI/2,speedMps:7,locomotion:'sprint',turn:1}),vehicle:p,cameraDistanceM:4,stumble:0};
 const pose=()=>[...c.animator.joints.values()].map(n=>{n.computeWorldMatrix(true);return {p:n.absolutePosition.clone(),q:n.rotationQuaternion.clone()};});
 for(const stumble of [0,1]){
 frame.stumble=stumble;for(let i=0;i<33;i++)r.update(1/60,frame);
 const before=pose();r.attach(v,'rider');r.update(1e-6,frame);const after=pose();
 for(let i=0;i<before.length;i++){assert.ok(Vector3.Distance(before[i].p,after[i].p)<.001,`joint ${i} jumps at mount`);assert.ok(Quaternion.Dot(before[i].q,after[i].q)>.9999,`joint ${i} rotation pops`);}
 r.detach();r.update(.01,frame);assert.equal(r.inspect().phase,'onFoot');
 r.attach(v,'rider',true);r.update(0,frame);r.detach();for(let i=0;i<64;i++)r.update(.01,frame);r.update(.009999,frame);const nearEnd=pose();r.update(.000001,frame);const end=pose();assert.equal(r.inspect().phase,'onFoot');
 for(let i=0;i<end.length;i++)assert.ok(Vector3.Distance(nearEnd[i].p,end[i].p)<.001,`joint ${i} jumps at dismount with stumble ${stumble}`);
 }
 r.dispose();c.dispose();v.dispose();
}));
