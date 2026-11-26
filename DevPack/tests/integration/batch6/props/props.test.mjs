import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {LISBON_CITY_WORLD} from '@stopthatguy/world';
import {fixture,resources,settle,bytes} from '../../batch5/riding/fixture.mjs';
import {build,makeKit} from '../../../../assets-source/props/export.mjs';
import {PARTS,model} from '../../../../assets-source/props/model.mjs';
import {propPlan,decorationFits,horizontalDistance} from '../../../../apps/client/src/render/props/layout.js';
import {loadCityProps} from '../../../../apps/client/src/render/props/props.js';
const world=LISBON_CITY_WORLD;

test('T027 original kit is reproducible, compact, correctly wound and has complete low/medium silhouettes',()=>{
 const a=makeKit(),b=makeKit();assert.deepEqual(a.glb,b.glb);assert.doesNotThrow(()=>build(true));assert.ok(a.glb.length<800000);assert.equal(a.doc.materials.length,1);assert.equal(a.doc.images,undefined);
 for(const part of PARTS)for(let lod=0;lod<2;lod++){
  const g=model(part,lod);assert.ok(g.positions.every(Number.isFinite));assert.ok(g.colors.every(c=>c>=0&&c<=1));assert.ok(g.indices.every(i=>i<g.positions.length/3));
  for(let i=0;i<g.normals.length;i+=3)assert.ok(Math.abs(Math.hypot(...g.normals.slice(i,i+3))-1)<1e-5,`${part}: normals`);
  for(let i=0;i<g.indices.length;i+=3){const ids=g.indices.slice(i,i+3),[a,b,c]=ids.map(j=>Vector3.FromArray(g.positions,j*3)),cross=Vector3.Cross(b.subtract(a),c.subtract(a)),n=ids.map(j=>Vector3.FromArray(g.normals,j*3)).reduce((s,n)=>s.add(n),Vector3.Zero());assert.ok(cross.length()>1e-10,`${part}: degenerate`);assert.ok(Vector3.Dot(cross,n)>-1e-9,`${part}: inverted triangle`);}
  const metric=a.parts.find(p=>p.part===part&&p.lod===lod);assert.ok(metric.boundsM.min[1]>-.001);assert.ok(metric.boundsM.max[1]<2.25);
 }
});

test('T027 placement preserves frozen authority, route/camera corridors, every blocker and both shortcut directions',()=>{
 const before=JSON.stringify(world),plan=propPlan(world);assert.deepEqual(plan,propPlan(world));assert.equal(new Set(plan.map(p=>p.id)).size,plan.length);
 for(const p of plan.filter(p=>!p.essential))assert.ok(decorationFits(world,p.position,p.kind==='resident'?.45:1.2),p.id);
 const cues=plan.filter(p=>p.kind==='shortcut');assert.equal(cues.length,4);
 for(const p of cues){
  assert.ok(world.edges.find(e=>e.id===p.worldId).allowedModes.every(m=>m==='foot'));
  for(const e of world.edges)for(let i=1;i<e.centerline.length;i++)assert.ok(horizontalDistance(p.position,e.centerline[i-1],e.centerline[i])>=(e.allowedModes.length===1?2:6)+.5,`${p.id} blocks ${e.id}`);
 }
 assert.deepEqual([...new Set(plan.filter(p=>p.kind==='plinth').map(p=>p.worldId))].sort(),world.colliders.map(c=>c.id).sort());
 for(const c of world.colliders){const strips=plan.filter(p=>p.worldId===c.id);assert.equal(strips.length,4);for(const p of strips)assert.equal(p.position.y,c.center.y-c.halfExtents.y);}
 assert.equal(JSON.stringify(world),before);
});

test('T027 real official GLB instance transforms retain metres/conversion and low visibility; bounded cosmetic crowds only',async()=>fixture(async scene=>{
 const props=await loadCityProps(scene,world),kit=makeKit(),plan=propPlan(world);
 for(const quality of ['medium','low'])for(const camera of [{x:100,y:3,z:30},{x:250,y:9,z:100},{x:50,y:21,z:200}]){
  props.update(camera,quality);const s=props.inspect();assert.deepEqual([...s.blockerIds].sort(),world.colliders.map(c=>c.id).sort());assert.equal(s.visible.filter(p=>p.kind==='shortcut').length,4);assert.ok(s.residentCount<=(quality==='low'?2:6));assert.equal(s.textures,0);
  for(const m of scene.meshes.filter(m=>m.name.startsWith('props:')&&m.isVisible)){
   assert.equal(m.checkCollisions,false);assert.equal(m.isPickable,false);assert.equal(m.metadata.visualOnly,true);assert.ok(m.name.endsWith(quality==='low'?'LOD1':'LOD0'));
   const matrices=m.thinInstanceGetWorldMatrices();assert.deepEqual(Array.from(m.getVertexBuffer('world0').getData()),matrices.flatMap(x=>Array.from(x.m)));
   for(const [i,matrix] of matrices.entries()){
    const p=plan.find(p=>p.id===m.metadata.placementIds[i]);assert.ok(p);
    const transform=matrix.multiply(m.computeWorldMatrix(true)),origin=Vector3.TransformCoordinates(Vector3.Zero(),transform);assert.ok(Vector3.Distance(origin,new Vector3(p.position.x,p.position.y,p.position.z))<.0001,p.id);
    const up=Vector3.TransformNormal(Vector3.Up(),transform).normalize();assert.ok(Vector3.Dot(up,new Vector3(p.up.x,p.up.y,p.up.z))>.9999,p.id);
    const forward=Vector3.TransformNormal(new Vector3(0,0,1),transform).normalize();assert.ok(forward.x*Math.sin(p.yaw)+forward.z*Math.cos(p.yaw)>.98,`${p.id}: project +Z forward`);
   }
  }
 }
 // Asymmetric bench front must remain project +Z after the official glTF conversion.
 const template=scene.getMeshByName('props:bench:LOD0');const vertices=template.getVerticesData('position');let min=Infinity,max=-Infinity;for(let i=0;i<vertices.length;i+=3){const p=Vector3.TransformCoordinates(Vector3.FromArray(vertices,i),template.computeWorldMatrix(true));min=Math.min(min,p.y);max=Math.max(max,p.y);}assert.ok(min>=-.001);assert.ok(max>.85&&max<1);
 const baseline=props.inspect().blockerIds;props.update({x:999,y:999,z:999},'low');assert.deepEqual(props.inspect().blockerIds,baseline);assert.equal(props.inspect().residentCount,0);assert.equal(props.inspect().visible.filter(p=>!p.essential).length,0);
 props.dispose();props.dispose();assert.equal(props.inspect().disposed,true);
}));

test('T027 failure, delayed cancellation, repeat disposal and scene disposal release owned instances/kit',async()=>fixture(async scene=>{
 const before=resources(scene);
 for(let i=0;i<3;i++){const props=await loadCityProps(scene,world);props.update({x:100,y:2,z:30},'medium');props.dispose();await settle();assert.deepEqual(resources(scene),before);}
 await assert.rejects(loadCityProps(scene,world,{baseUrl:'/missing/'}),e=>e.code==='load');await settle();assert.deepEqual(resources(scene),before);
 const original=globalThis.fetch;let release;globalThis.fetch=async url=>{await new Promise(r=>release=r);return new Response(bytes(url));};
 const controller=new AbortController(),pending=loadCityProps(scene,world,{signal:controller.signal});controller.abort();release();await assert.rejects(pending);globalThis.fetch=original;await settle();assert.deepEqual(resources(scene),before);
 const boundary=new AbortController(),observer=scene.onNewTransformNodeAddedObservable.add(n=>{if(n.name==='props.lisbon-street:placement')queueMicrotask(()=>boundary.abort());});
 await assert.rejects(loadCityProps(scene,world,{signal:boundary.signal}));scene.onNewTransformNodeAddedObservable.remove(observer);await settle();assert.deepEqual(resources(scene),before,'abort between asset and prop-owner completion');
 const props=await loadCityProps(scene,world);props.update({x:100,y:2,z:30},'low');scene.dispose();props.dispose();assert.equal(scene.meshes.length,0);assert.equal(scene.materials.length,0);assert.equal(scene.textures.length,0);
}));

test('T027 real rendered pavement ray grounds all furniture, cosmetic feet and shortcut signs on hills',async()=>fixture(async scene=>{
 const {LoadAssetContainerAsync}=await import('@babylonjs/core/Loading/sceneLoader.js');
 const {PBRMaterial}=await import('@babylonjs/core/Materials/PBR/pbrMaterial.js');
 const {Ray}=await import('@babylonjs/core/Culling/ray.js');
 const {createCityEnvironment}=await import('../../../../apps/client/src/render/city/environment.js');
 const kit=await LoadAssetContainerAsync(new Uint8Array(readFileSync('apps/client/public/assets/environment/lisbon-kit.glb')),scene,{pluginExtension:'.glb',pluginOptions:{gltf:{skipMaterials:true,animationStartMode:0}}});kit.addAllToScene();
 for(const name of ['plaster','paving','asphalt','stone','roof'])kit.materials.push(new PBRMaterial(`kit/${name}`,scene));
 createCityEnvironment(scene,world,kit);
 const surfaces=scene.meshes.filter(m=>m.getTotalVertices()>0&&m.name.startsWith('city:')&&!m.thinInstanceCount&&m.isVisible);
 for(const p of propPlan(world).filter(p=>p.kind!=='plinth')){
  const ray=new Ray(new Vector3(p.position.x,100,p.position.z),new Vector3(0,-1,0),200);
  const hits=surfaces.map(m=>{m.computeWorldMatrix(true);return ray.intersectsMesh(m,false);}).filter(h=>h.hit).sort((a,b)=>a.distance-b.distance);
  assert.ok(hits.length,p.id);assert.ok(Math.abs(hits[0].pickedPoint.y-p.position.y)<.002,`${p.id}: pavement ${hits[0].pickedPoint.y} vs origin ${p.position.y}`);
 }
 const props=await loadCityProps(scene,world);let maxSupportGap=0,supportSamples=0;
 for(const quality of ['low','medium'])for(const p of propPlan(world).filter(p=>!p.essential)){
  props.update(p.position,quality);
  const mesh=scene.meshes.find(m=>m.isVisible&&m.metadata?.placementIds?.includes(p.id));if(!mesh)continue; // cosmetic crowd cap
  const index=mesh.metadata.placementIds.indexOf(p.id),matrix=mesh.thinInstanceGetWorldMatrices()[index].multiply(mesh.computeWorldMatrix(true)),positions=mesh.getVerticesData('position');
  const floor=[];for(let i=0;i<positions.length;i+=3)if(positions[i+1]<.001)floor.push(Vector3.FromArray(positions,i));
  assert.ok(floor.length,`${p.id}: no real ground support vertices`);
  for(let i=0;i<floor.length;i+=Math.max(1,Math.floor(floor.length/16))){
   const foot=Vector3.TransformCoordinates(floor[i],matrix),ray=new Ray(new Vector3(foot.x,100,foot.z),new Vector3(0,-1,0),200);
   const hits=surfaces.map(m=>ray.intersectsMesh(m,false)).filter(h=>h.hit).sort((a,b)=>a.distance-b.distance);
   assert.ok(hits.length,p.id);maxSupportGap=Math.max(maxSupportGap,Math.abs(hits[0].pickedPoint.y-foot.y));supportSamples++;assert.ok(Math.abs(hits[0].pickedPoint.y-foot.y)<.006,`${p.id}/${quality}: real support gap ${foot.y-hits[0].pickedPoint.y}`);
  }
 }
 console.log(`T027 actual support: ${supportSamples} samples; maximum gap ${maxSupportGap} m`);props.dispose();
}));

test('T027 preview shader-readiness waits settle on abort, scene disposal and timeout without observer growth',async()=>fixture(async scene=>{
 const {waitForSceneReady}=await import('../../../../apps/client/src/render/props/readiness.js');
 const original=scene.whenReadyAsync.bind(scene),before=resources(scene);
 scene.whenReadyAsync=()=>new Promise(()=>{});
 const a=new AbortController(),pending=waitForSceneReady(scene,a.signal);a.abort();await assert.rejects(pending,e=>e.name==='AbortError');await settle();assert.deepEqual(resources(scene),before);
 await assert.rejects(waitForSceneReady(scene,new AbortController().signal,10),/not ready within/);await settle();assert.deepEqual(resources(scene),before);
 scene.whenReadyAsync=async()=>scene;await waitForSceneReady(scene,new AbortController().signal);await settle();assert.deepEqual(resources(scene),before);
 scene.whenReadyAsync=()=>new Promise(()=>{});const disposed=waitForSceneReady(scene,new AbortController().signal);scene.dispose();await assert.rejects(disposed,e=>e.name==='AbortError');scene.whenReadyAsync=original;
}));

test('T027 A PÉ is legible from the actual GLB front, never mirrored by export/placement',async()=>fixture(async scene=>{
 const {Ray}=await import('@babylonjs/core/Culling/ray.js'),props=await loadCityProps(scene,world);
 const glyphs=[['01110','10001','10001','11111','10001','10001','10001'],['11110','10001','10001','11110','10000','10000','10000'],['11111','10000','10000','11110','10000','10000','11111']];
 for(const lod of [0,1]){
  const mesh=scene.getMeshByName(`props:shortcut:LOD${lod}`);mesh.computeWorldMatrix(true);
  for(let char=0;char<3;char++)for(let row=0;row<7;row++)for(let col=0;col<5;col++){
   // The viewer faces -Z, so screen-right is project -X. Probe real raised pixels.
   const x=[.34,.08,-.15][char]-col*.038,y=1.72-row*.038,hit=new Ray(new Vector3(x,y,1),new Vector3(0,0,-1),2).intersectsMesh(mesh,false);
   assert.ok(hit.hit);assert.equal(hit.pickedPoint.z>.065,glyphs[char][row][col]==='1',`LOD${lod} glyph${char} row${row} column${col}`);
  }
 }
 props.dispose();
}));
