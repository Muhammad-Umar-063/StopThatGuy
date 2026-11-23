import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {GetEnvironmentBRDFTexture} from '@babylonjs/core/Misc/brdfTextureTools.js';
export const ROOT=fileURLToPath(new URL('../../../../',import.meta.url));
export const foot=(extra={})=>({position:{x:-1,y:0,z:0},yaw:0,speedMps:0,locomotion:'idle',turn:0,...extra});
export const vehicleInput=(extra={})=>({position:{x:0,y:0,z:0},yaw:0,speedMps:0,steeringRadians:0,...extra});
export const bytes=url=>new Uint8Array(readFileSync(`${ROOT}apps/client/public${new URL(String(url),'http://fixture/').pathname}`));
export const resources=s=>({meshes:s.meshes.length,materials:s.materials.length,textures:s.textures.length,nodes:s.transformNodes.length,observers:s.onDisposeObservable.observers.length,skeletons:s.skeletons.length,groups:s.animationGroups.length});
export const settle=()=>new Promise(r=>setTimeout(r,10));
export async function fixture(fn){
 const engine=new NullEngine(),scene=new Scene(engine),fetch=globalThis.fetch;
 globalThis.fetch=async(url,{signal}={})=>{if(signal?.aborted)throw signal.reason;if(String(url).includes('missing'))return new Response('',{status:404});return new Response(bytes(url));};
 try{GetEnvironmentBRDFTexture(scene);await fn(scene);}finally{globalThis.fetch=fetch;scene.dispose();engine.dispose();}
}
/** CPU-deformed real skin points and their bone weights, in vehicle-local space. */
export function skinned(scene,character,presentation,lod=character.inspect().lod){
 for(const n of character.animator.joints.values())n.computeWorldMatrix(true);
 const mesh=scene.getMeshByName(`${character.identity}:LOD${lod}`);mesh.skeleton.prepare(true);
 const p=mesh.getPositionData(true,false),j=mesh.getVerticesData('matricesIndices'),w=mesh.getVerticesData('matricesWeights');
 const transform=Matrix.RotationYawPitchRoll(presentation.yaw,presentation.pitch??0,presentation.roll??0);transform.setTranslation(new Vector3(presentation.position.x,presentation.position.y,presentation.position.z));transform.invert();
 const points=[];for(let i=0;i<p.length;i+=3){const v=Vector3.TransformCoordinates(Vector3.FromArray(p,i),mesh.computeWorldMatrix(true));Vector3.TransformCoordinatesToRef(v,transform,v);points.push({p:v.asArray(),j:j.slice(i/3*4,i/3*4+4),w:w.slice(i/3*4,i/3*4+4)});}return points;
}
