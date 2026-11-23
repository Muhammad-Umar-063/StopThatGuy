import { Scene } from '@babylonjs/core/scene.js';
import type { Engine } from '@babylonjs/core/Engines/engine.js';
import type { AuthoritativeSnapshot, PlayerRecord, UiViewModel, WorldData } from '@stopthatguy/shared';
import { createAutomaticCamera } from '../../camera/index.js';
import { loadVisualAsset } from '../assets/loadVisualAsset.js';
import { loadCharacter } from '../characters/character.js';
import { loadVehicle } from '../vehicles/vehicle.js';
import { createCityEnvironment } from './environment.js';
import { spawnPose } from './layout.js';

export async function loadCityScene(engine: Engine, world: WorldData, signal: AbortSignal) {
  const scene=new Scene(engine), camera=createAutomaticCamera(scene,world);
  const initial=spawnPose(world,0);camera.reset(initial);
  const abort=()=>scene.dispose();signal.addEventListener('abort',abort,{once:true});
  if(signal.aborted)abort();
  try {
    const kit=await loadVisualAsset(scene,'environment.lisbon-kit',{signal});
    const environment=createCityEnvironment(scene,world,kit.container);
    const characters=await Promise.all(Array.from({length:6},()=>loadCharacter(scene,'player',{signal})));
    const robber=await loadCharacter(scene,'robber',{signal});
    const vehicleSpawns=world.spawns.filter(s=>s.kind==='vehicle');
    const vehicles=await Promise.all(vehicleSpawns.map(s=>loadVehicle(scene,s.vehicleType,{signal})));
    signal.throwIfAborted();
    let snapshot:AuthoritativeSnapshot|null=null, localId:string|null=null, frames=0, quality='medium', lastPhase:string|null=null;
    const hidden={x:0,y:-1000,z:0};
    function update(next:AuthoritativeSnapshot|null,view:UiViewModel){
      snapshot=next;localId=view.localPlayer?.id??null;
      camera.setReducedMotion(view.settings.reducedEffects?true:undefined);
      const nextQuality=view.settings.quality==='low'?'low':'medium';
      if(nextQuality!==quality){quality=nextQuality;for(const c of [...characters,robber,...vehicles])c.setQuality(nextQuality);}
      if(next?.match.phase!==lastPhase && next?.match.phase==='countdown'){
        const p=next.players.find(p=>p.id===localId);if(p)camera.reset(p);
      }
      lastPhase=next?.match.phase??null;
    }
    function render(dt:number){
      const local=snapshot?.players.find(p=>p.id===localId), subject=local??initial;
      camera.update(subject,dt);
      const distance=(p:{x:number;y:number;z:number})=>Math.hypot(p.x-camera.camera.position.x,p.y-camera.camera.position.y,p.z-camera.camera.position.z);
      const show=(c:typeof robber,p:Pick<PlayerRecord,'pose'|'speedMps'>|undefined)=>{
        const position=p?.pose.position??hidden,speed=p?.speedMps??0;
        c.update(dt,{position,yaw:p?.pose.yaw??0,speedMps:speed,locomotion:speed<.1?'idle':speed>5?'sprint':'run',turn:0},distance(position));
      };
      characters.forEach((c,i)=>show(c,snapshot?snapshot.players.filter(p=>p.connection==='connected')[i]:i===0?{pose:initial.pose,speedMps:0}:undefined));
      show(robber,snapshot?.robber??undefined);
      vehicles.forEach((v,i)=>{
        const record=snapshot?.vehicles.find(v=>String(v.id)===String(vehicleSpawns[i]!.id));
        v.update(dt,{position:record?.pose.position??hidden,yaw:record?.pose.yaw??0,speedMps:record?.speedMps??0,steeringRadians:0},record?distance(record.pose.position):1000);
      });
      scene.render();frames++;
    }
    return {update,render,inspect:()=>({frames,environment,meshes:scene.meshes.length,materials:scene.materials.length,textures:scene.textures.length,
      camera:camera.camera.position.asArray(),cameraTarget:camera.camera.getTarget().asArray(),characters:characters.length,vehicles:vehicles.length}),
      dispose(){signal.removeEventListener('abort',abort);scene.dispose();}};
  } catch(error){signal.removeEventListener('abort',abort);scene.dispose();throw error;}
}
export type CityScene=Awaited<ReturnType<typeof loadCityScene>>;
