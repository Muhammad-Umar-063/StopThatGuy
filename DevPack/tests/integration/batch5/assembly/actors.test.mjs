import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE_WORLD,FIXTURE_CHASE_SNAPSHOT} from '@stopthatguy/test-support';
import {loadVehicle} from '../../../../apps/client/src/render/vehicles/vehicle.ts';
import {loadCharacter} from '../../../../apps/client/src/render/characters/character.ts';
import {createCityActors} from '../../../../apps/client/src/render/city/actors.ts';
import {VehicleMotion} from '../../../../apps/client/src/render/city/vehicle-motion.ts';
import {fixture} from '../riding/fixture.mjs';

test('assembled real rigs preserve seated identities on departure and visible robber dismount',async()=>fixture(async scene=>{
  const snapshot=structuredClone(FIXTURE_CHASE_SNAPSHOT),world=FIXTURE_WORLD;
  const players=await Promise.all([0,1,2].map(()=>loadCharacter(scene,'player'))),robber=await loadCharacter(scene,'robber');
  const vehicles=await Promise.all(world.spawns.filter(s=>s.kind==='vehicle').map(s=>loadVehicle(scene,s.vehicleType)));
  const scooter=await loadVehicle(scene,'scooter');
  const actors=createCityActors(world,players,robber,vehicles,scooter);
  for(const v of snapshot.vehicles)v.id=world.spawns.find(s=>s.kind==='vehicle'&&s.vehicleType===v.type).id;
  const bicycle=snapshot.vehicles.find(v=>v.type==='bicycle'),mounted=snapshot.players[1];
  mounted.locomotion='bicycle';mounted.vehicleId=bicycle.id;mounted.seatIndex=null;bicycle.ownerId=mounted.id;mounted.pose=structuredClone(bicycle.pose);
  snapshot.robber.locomotion='scooter';snapshot.robber.pose={position:{x:10,y:0,z:10},yaw:0};
  const render=()=>actors.render(.1,snapshot,snapshot.players[0].id,null,()=>4,snapshot.players[0].pose);
  for(let i=0;i<10;i++)render();
  const seated=()=>actors.inspect().riders.find(r=>r.id===mounted.id);
  assert.equal(seated().phase,'riding');assert.equal(seated().blend,1);
  snapshot.players[0].connection='left';render();
  assert.equal(seated().phase,'riding');assert.equal(seated().blend,1,'another departure must not restart this rider');
  snapshot.robber.locomotion='onFoot';snapshot.robber.speedMps=0;
  for(let i=0;i<8;i++){
    render();const position=robber.inspect().position;assert.ok(position.every(Number.isFinite));assert.ok(position[1]>-.5&&position[1]<2,`dismount left ground: ${position}`);
  }
  assert.equal(actors.inspect().riders.find(r=>r.id==='robber').phase,'onFoot');
  actors.reset();assert.ok(actors.inspect().riders.every(r=>r.vehicleId===null&&r.phase==='onFoot'));
  actors.dispose();for(const c of [...players,robber])c.dispose();for(const v of [...vehicles,scooter])v.dispose();
}));
test('cosmetic steering follows turns, stays bounded and clears at rest or teleport',()=>{
  const motion=new VehicleMotion();const pose=(x,z,yaw)=>({position:{x,y:0,z},yaw});
  assert.equal(motion.sample(pose(0,0,0),5,.1),0);
  const steering=motion.sample(pose(.1,.5,.1),5,.1);assert.ok(steering>0&&steering<=.6);
  assert.equal(motion.sample(pose(.1,.5,.1),0,.1),0);
  assert.equal(motion.sample(pose(100,100,Math.PI),5,.1),0);
});

import {boundsOccluded} from '../../../../apps/client/src/render/city/occlusion.ts';
test('facade occlusion preserves mixed planes, corner overhangs and elevated views',()=>{
 const box={shape:'box',center:{x:0,y:5,z:0},halfExtents:{x:5,y:5,z:5},yaw:0};
 const corners=(min,max)=>[min.x,max.x].flatMap(x=>[min.y,max.y].flatMap(y=>[min.z,max.z].map(z=>({x,y,z}))));
 const hidden=corners({x:-4,y:1,z:5.1},{x:4,y:8,z:6});
 assert.equal(boundsOccluded({x:0,y:4,z:-10},hidden,[box]),true);
 assert.equal(boundsOccluded({x:0,y:4,z:10},hidden,[box]),false);
 assert.equal(boundsOccluded({x:10,y:4,z:-10},corners({x:4,y:1,z:5},{x:6,y:8,z:6}),[box]),false);
 assert.equal(boundsOccluded({x:0,y:50,z:-10},hidden,[box]),false);
 assert.equal(boundsOccluded({x:0,y:4,z:0},hidden,[box]),false);
 assert.equal(boundsOccluded({x:0,y:4,z:-10},corners({x:-4,y:1,z:-6},{x:4,y:8,z:6}),[box]),false);
});

import {LISBON_CITY_WORLD} from '@stopthatguy/world';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {loadVisualAsset} from '../../../../apps/client/src/render/assets/loadVisualAsset.ts';
import {createCityEnvironment} from '../../../../apps/client/src/render/city/environment.ts';
test('assembled shutter LOD preserves world bounds/material and hysteresis; occlusion hides both levels',async()=>fixture(async scene=>{
 const world=structuredClone(LISBON_CITY_WORLD),kit=await loadVisualAsset(scene,'environment.lisbon-kit');
 const environment=createCityEnvironment(scene,world,kit.container);
 const far=scene.meshes.find(m=>m.name.startsWith('window/shutter:city:')&&m.name.endsWith(':far'));
 const near=scene.getMeshByName(far.name.slice(0,-4));
 assert.equal(far.material,near.material);assert.equal(far.getTotalIndices()/3,24);
 const a=near.getBoundingInfo().boundingBox,b=far.getBoundingInfo().boundingBox;
 for(const axis of ['x','y','z']){assert.ok(b.minimumWorld[axis]>=a.minimumWorld[axis]-.01);assert.ok(b.maximumWorld[axis]<=a.maximumWorld[axis]+.01);}
 // Isolate LOD switching from real roof occlusion, then restore a deliberate blocker.
 for(const box of world.colliders)box.center.y-=1000;
 const camera=distance=>new Vector3(a.centerWorld.x,a.maximumWorld.y+distance,a.centerWorld.z);
 environment.update(camera(70));assert.equal(far.isVisible,true);assert.equal(near.isVisible,false);
 environment.update(camera(60));assert.equal(far.isVisible,true);
 environment.update(camera(54));assert.equal(near.isVisible,true);assert.equal(far.isVisible,false);
 environment.update(camera(60));assert.equal(near.isVisible,true);
 environment.update(camera(40),'low');assert.equal(far.isVisible,true);
 const blocker=world.colliders.find(c=>c.shape==='box');
 blocker.center={x:a.centerWorld.x,y:a.maximumWorld.y+20,z:a.centerWorld.z};blocker.halfExtents={x:200,y:2,z:200};blocker.yaw=0;
 environment.update(camera(40),'low');assert.equal(far.isVisible,false);assert.equal(near.isVisible,false);
 kit.dispose();
}));
test('occlusion treats rotated box shadow conservatively',()=>{
 const box={shape:'box',center:{x:0,y:2,z:0},halfExtents:{x:1,y:2,z:4},yaw:Math.PI/2};
 const corners=[-3,3].flatMap(x=>[1,3].flatMap(y=>[2,3].map(z=>({x,y,z}))));
 assert.equal(boundsOccluded({x:0,y:2,z:-5},corners,[box]),true);
 assert.equal(boundsOccluded({x:12,y:2,z:-5},corners,[box]),false);
});
