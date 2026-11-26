import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Matrix,Quaternion,Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { WorldData,Vec3 } from '@stopthatguy/shared';
import {loadVisualAsset,type VisualAsset} from '../assets/loadVisualAsset.js';
import {propPlan,type PropPlacement} from './layout.js';
function placementMatrix(p:PropPlacement){
 const up=new Vector3(p.up.x,p.up.y,p.up.z),forward=new Vector3(Math.sin(p.yaw),0,Math.cos(p.yaw));
 forward.subtractInPlace(up.scale(Vector3.Dot(up,forward))).normalize();
 const right=Vector3.Cross(up,forward).normalize(),rotation=Matrix.Identity();
 Matrix.FromXYZAxesToRef(right,up,forward,rotation);
 return Matrix.Compose(new Vector3(p.scale.x,p.scale.y,p.scale.z),Quaternion.FromRotationMatrix(rotation),new Vector3(p.position.x,p.position.y,p.position.z));
}
export type PropQuality='low'|'medium';
/** Owns only prop instances and its lazy kit. Never edits world/camera collision or actors. */
export async function loadCityProps(scene:Scene,world:WorldData,options:Parameters<typeof loadVisualAsset>[2]={}){
 const asset=await loadVisualAsset(scene,'props.lisbon-street',options);
 try{options.signal?.throwIfAborted();return createCityProps(scene,world,asset);}catch(e){asset.dispose();throw e;}
}
export function createCityProps(scene:Scene,world:WorldData,asset:VisualAsset){
 const placements=propPlan(world),templates=new Map<string,Mesh>(),meshes:Mesh[]=[];
 let disposed=false,quality:PropQuality='medium',visible:PropPlacement[]=[],lastCamera=new Vector3(Infinity,Infinity,Infinity),lastQuality:PropQuality|undefined;
 for(const m of asset.container.meshes)if(m instanceof Mesh&&m.getTotalVertices()){templates.set(m.name,m);m.isVisible=false;}
 const groups=new Map<string,{placements:PropPlacement[];lods:Mesh[];original:Matrix;inverse:Matrix}>();
 try{
  for(const p of placements){const key=`${p.kind}:${Math.floor(p.position.x/40)}:${Math.floor(p.position.z/40)}`,g=groups.get(key);if(g){g.placements.push(p);continue;}
   const lods=[0,1].map(lod=>{const template=templates.get(`props:${p.kind}:LOD${lod}`);if(!template)throw new Error(`Missing prop template ${p.kind}/LOD${lod}`);const m=template.clone(`props:${key}:LOD${lod}`,template.parent,true);m.makeGeometryUnique();m.isVisible=false;m.isPickable=false;m.checkCollisions=false;m.metadata={visualOnly:true,propKind:p.kind,worldIds:[],essential:p.essential};meshes.push(m);return m;});
   const original=lods[0]!.computeWorldMatrix(true).clone();groups.set(key,{placements:[p],lods,original,inverse:Matrix.Invert(original)});
  }
 }catch(error){for(const m of meshes)m.dispose();throw error;}
 for(const m of asset.container.materials)m.freeze();
 function update(camera:Vec3,nextQuality:PropQuality){
  if(disposed)return;
  quality=nextQuality;
  // Camera moves only; placements are static. Avoid instance buffer churn every frame.
  if(lastQuality===quality&&(lastCamera.x-camera.x)**2+(lastCamera.y-camera.y)**2+(lastCamera.z-camera.z)**2<1)return;
  lastCamera.copyFromFloats(camera.x,camera.y,camera.z);lastQuality=quality;
  const distance=(p:PropPlacement)=>Math.hypot(p.position.x-camera.x,p.position.z-camera.z);
  const residents=new Set(placements.filter(p=>p.kind==='resident'&&distance(p)<(quality==='low'?35:55)).sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id)).slice(0,quality==='low'?2:6).map(p=>p.id));
  visible=[];
  for(const g of groups.values()){
   const selected=g.placements.filter(p=>p.essential||(p.kind==='resident'?residents.has(p.id):distance(p)<(quality==='low'?48:75)));
   visible.push(...selected);
   for(const [lod,m] of g.lods.entries()){
    m.isVisible=selected.length>0&&lod===(quality==='low'?1:0);
    if(!m.isVisible)continue;
    const matrices=selected.map(p=>g.original.multiply(placementMatrix(p)).multiply(g.inverse));
    m.thinInstanceSetBuffer('matrix',new Float32Array(matrices.flatMap(v=>Array.from(v.m))),16,true);m.thinInstanceRefreshBoundingInfo(true);m.metadata.worldIds=selected.map(p=>p.worldId);m.metadata.placementIds=selected.map(p=>p.id);
   }
  }
 }
 const observer=scene.onDisposeObservable.addOnce(dispose);
 function dispose(){if(disposed)return;disposed=true;visible=[];scene.onDisposeObservable.remove(observer);for(const m of meshes){m.isVisible=false;m.dispose();}asset.dispose();}
 return{update,dispose,inspect:()=>({worldVersion:world.worldVersion,quality,disposed,placements:placements.length,visible:visible.map(p=>({id:p.id,kind:p.kind,worldId:p.worldId,essential:p.essential,position:p.position})),blockerIds:[...new Set(placements.filter(p=>p.essential&&p.kind!=='shortcut').map(p=>p.worldId))],shortcutIds:[...new Set(placements.filter(p=>p.kind==='shortcut').map(p=>p.worldId))],residentCount:visible.filter(p=>p.kind==='resident').length,drawMeshes:meshes.filter(m=>m.isVisible).length,triangles:meshes.filter(m=>m.isVisible).reduce((s,m)=>s+m.getTotalIndices()/3*m.thinInstanceCount,0),textures:0,materialCount:asset.container.materials.length,instances:meshes.filter(m=>m.isVisible).reduce((s,m)=>s+m.thinInstanceCount,0)})};
}
export type CityProps=Awaited<ReturnType<typeof loadCityProps>>;
