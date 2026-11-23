import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { Scene } from '@babylonjs/core/scene.js';
import type { AssetContainer } from '@babylonjs/core/assetContainer.js';
import type { WorldData } from '@stopthatguy/shared';
import { block, face, ribbon } from '../environment/surfaces.js';
import { boundsOccluded } from './occlusion.js';
import { citySurfaces } from './layout.js';

/** Provisional city assembly of the accepted Lisbon kit. Collision data is read-only.
 * Every shell follows a gameplay collider; all streets follow actual graph segments.
 * This is T020 scenery, not the completed T039 full-map art pass.
 */
export function createCityEnvironment(scene: Scene, world: WorldData, kit: AssetContainer) {
  const material = (name: string) => {
    const value = kit.materials.find(m => m.name === `kit/${name}`);
    if (!value) throw new Error(`Missing Lisbon kit material: ${name}`);
    return value as PBRMaterial;
  };
  const meshes: Mesh[] = [], colors = ['#e9d8ad','#cfa7a0','#a6c1be','#e5c383','#e2ddd0'];
  const paints = colors.map((color,i) => {
    const p = new PBRMaterial(`city:plaster:${i}`,scene), original = material('plaster');
    p.albedoTexture=original.albedoTexture;p.roughness=original.roughness;p.metallic=original.metallic;
    p.albedoColor=Color3.FromHexString(color);return p;
  });
  const add = (m: Mesh, id: string) => { m.metadata={worldId:id,visualOnly:true,artStatus:'provisional-city'};meshes.push(m);return m; };
  const surfaces = citySurfaces(world);
  // A visual foundation closes gaps outside the authored route ribbons. It stays
  // below the lowest route and never supplies collision or a walkable surface.
  const xs=world.nodes.map(n=>n.position.x),zs=world.nodes.map(n=>n.position.z);
  const minX=Math.min(...xs)-40,maxX=Math.max(...xs)+40,minZ=Math.min(...zs)-40,maxZ=Math.max(...zs)+40;
  const groundY=Math.min(...world.nodes.map(n=>n.position.y))-.12;
  add(face(scene,'city:foundation',[
    {x:minX,y:groundY,z:minZ},{x:minX,y:groundY,z:maxZ},{x:maxX,y:groundY,z:maxZ},{x:maxX,y:groundY,z:minZ},
  ],material('paving'),[(maxZ-minZ)/2,(maxX-minX)/2]),'visual-foundation');
  for (const [i,s] of surfaces.entries()) {
    add(ribbon(scene,`city:route:${i}`,s.a,s.b,s.width,material(s.foot?'paving':'asphalt'),0,.005),s.id);
    if (!s.foot) for (const side of [-1,1]) {
      add(ribbon(scene,`city:pavement:${i}:${side}`,s.a,s.b,8,material('paving'),side*10,-.015),s.id);
      add(ribbon(scene,`city:curb:${i}:${side}`,s.a,s.b,.16,material('stone'),side*6,.025),s.id);
    }
  }
  // Square junction landings close the turning curves without flattening approach grades.
  for (const node of world.nodes) {
    add(block(scene,`city:junction:${node.id}`,{...node.position,y:node.position.y-.045},{x:12,y:.08,z:12},material('asphalt')),node.id);
  }
  const placements = new Map<string, Map<string,Matrix[]>>();
  const place=(name:string,x:number,y:number,z:number,yaw:number,sx=1,sy=1,sz=1)=>{
    const chunks=placements.get(name)??new Map<string,Matrix[]>(),key=`${Math.floor(x/50)}:${Math.floor(z/50)}`;
    const list=chunks.get(key)??[];list.push(Matrix.Compose(new Vector3(sx,sy,sz),Quaternion.RotationAxis(Vector3.Up(),yaw),new Vector3(x,y,z)));chunks.set(key,list);placements.set(name,chunks);
  };
  for (const [i,c] of world.colliders.entries()) {
    if(c.shape!=='box') continue; // Current city has only authored box buildings.
    const h=c.halfExtents, p=c.center, top=p.y+h.y, base=p.y-h.y;
    const shell=add(block(scene,`${c.id}:shell`,p,{x:h.x*2,y:h.y*2,z:h.z*2},paints[i%paints.length]!),c.id);shell.rotation.y=c.yaw;
    // Existing city colliders are axis aligned. Four facades use the same kit with thin instances.
    for(const side of [0,1,2,3]){
      const yaw=side*Math.PI/2, length=side%2?h.z*2:h.x*2, bays=Math.floor(length/8), pitch=length/bays;
      for(let bay=0;bay<bays;bay++){
        const along=-length/2+(bay+.5)*pitch;
        const x=side===0||side===2?p.x+(side===0?along:-along):p.x+(side===1?h.x:-h.x);
        const z=side===1||side===3?p.z+(side===1?-along:along):p.z+(side===0?h.z:-h.z);
        for(let floor=0;floor<3;floor++) place('window',x,base+3.8+floor*3,z,yaw);
        place('portal',x,base,z,yaw);
        place('cornice',x,top-.2,z,yaw,pitch);
        if(bay%2===0) place('balcony',x,base+6.65,z,yaw);
      }
    }
    const v=(x:number,y:number,z:number)=>({x,y,z});
    add(face(scene,`${c.id}:roof-west`,[v(p.x-h.x,top,p.z-h.z),v(p.x,top+2,p.z-h.z),v(p.x,top+2,p.z+h.z),v(p.x-h.x,top,p.z+h.z)].reverse(),material('roof'),[h.x,h.z]),c.id);
    add(face(scene,`${c.id}:roof-east`,[v(p.x,top+2,p.z-h.z),v(p.x+h.x,top,p.z-h.z),v(p.x+h.x,top,p.z+h.z),v(p.x,top+2,p.z+h.z)].reverse(),material('roof'),[h.x,h.z]),c.id);
  }
  // Merge static surfaces by material; repeated facade parts use shared GPU instances.
  const batches=new Map<number,Mesh[]>();
  for(const m of meshes){const list=batches.get(m.material!.uniqueId)??[];list.push(m);batches.set(m.material!.uniqueId,list);}
  for(const list of batches.values()) if(list.length>1){const merged=Mesh.MergeMeshes(list,true,true);if(!merged)throw new Error('City mesh batching failed');merged.isPickable=false;merged.checkCollisions=false;}
  let instances=0;
  const facades:{mesh:Mesh;far?:Mesh;corners:Vector3[];distant:boolean}[]=[];
  const buildings=world.colliders.filter(c=>c.shape==='box');
  for(const m of [...kit.meshes]){
    if(!(m instanceof Mesh)||!m.getTotalVertices())continue;
    const chunks=placements.get(m.name.split('/')[0]!);m.isVisible=false;m.checkCollisions=false;m.isPickable=false;
    if(!chunks)continue;
    const original=m.computeWorldMatrix(true).clone(), inverse=Matrix.Invert(original);
    // Distant detail LOD keeps the same two panel
    // silhouettes/material, using 24 triangles instead of hundreds of bevel/slat faces.
    let coarse:Mesh|undefined;
    if(m.name==='window/shutter'){
      const panels=[-1,1].map(side=>block(scene,`city:far-shutter:${side}`,{x:side*.57,y:1.13,z:.04},{x:.25,y:1.95,z:.12},m.material!));
      coarse=Mesh.MergeMeshes(panels,true,true)??undefined;
      if(!coarse)throw new Error('Shutter LOD batching failed');
      coarse.parent=m.parent;coarse.isVisible=false;coarse.isPickable=false;
    }
    // Thin instances share one culling bound. Separate street-sized chunks avoid
    // drawing every facade in the city whenever any window is in view.
    for(const [key,matrices] of chunks){
      const chunk=m.clone(`${m.name}:city:${key}`,m.parent,true);chunk.isVisible=true;
      // Babylon stores instance attributes on geometry. Clones need independent
      // geometry here or the last chunk overwrites every chunk's GPU transforms.
      chunk.makeGeometryUnique();
      chunk.thinInstanceSetBuffer('matrix',new Float32Array(matrices.flatMap(matrix=>Array.from(original.multiply(matrix).multiply(inverse).m))),16,true);
      chunk.thinInstanceRefreshBoundingInfo(true);chunk.freezeWorldMatrix();instances+=matrices.length;
      let far:Mesh|undefined;
      if(coarse){
        far=coarse.clone(`${m.name}:city:${key}:far`,coarse.parent,true);far.makeGeometryUnique();far.isVisible=false;
        far.thinInstanceSetBuffer('matrix',new Float32Array(matrices.flatMap(matrix=>Array.from(original.multiply(matrix).multiply(inverse).m))),16,true);
        far.thinInstanceRefreshBoundingInfo(true);far.freezeWorldMatrix();
      }
      facades.push({mesh:chunk,far,corners:chunk.getBoundingInfo().boundingBox.vectorsWorld.map(v=>v.clone()),distant:false});
    }
  }
  for(const m of kit.materials)m.freeze();
  for(const m of paints)m.freeze();
  scene.clearColor=new Color4(.72,.82,.84,1);scene.fogMode=Scene.FOGMODE_LINEAR;scene.fogColor=new Color3(.72,.82,.84);scene.fogStart=100;scene.fogEnd=300;
  const sky=new HemisphericLight('city:sky',new Vector3(0,1,0),scene);sky.intensity=.85;sky.groundColor=new Color3(.39,.32,.25);
  const sun=new DirectionalLight('city:afternoon',new Vector3(-.65,-1,.45).normalize(),scene);sun.intensity=2;sun.diffuse=new Color3(1,.88,.7);
  return {update(camera:Vector3,quality:'low'|'medium'='medium'){
    // Cull only fittings whose complete bounds are hidden by one solid shell.
    // Mixed planes, corners and overhangs stay visible unless fully occluded.
    for(const entry of facades){
      const {mesh,far,corners}=entry,visible=!boundsOccluded(camera,corners,buildings);
      if(far){
        const b=mesh.getBoundingInfo().boundingBox;
        const distance=Math.hypot(Math.max(b.minimumWorld.x-camera.x,0,camera.x-b.maximumWorld.x),Math.max(b.minimumWorld.y-camera.y,0,camera.y-b.maximumWorld.y),Math.max(b.minimumWorld.z-camera.z,0,camera.z-b.maximumWorld.z));
        entry.distant=distance>(quality==='low'?(entry.distant?20:30):(entry.distant?55:65));far.isVisible=visible&&entry.distant;
      }
      mesh.isVisible=visible&&!entry.distant;
    }
  },worldVersion:world.worldVersion,surfaceCount:surfaces.length,buildingCount:world.colliders.length,instances};
}
