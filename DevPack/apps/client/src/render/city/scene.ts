import { isSoftwareRenderer } from '../quality.js';
import { Scene } from '@babylonjs/core/scene.js';
import type { Engine } from '@babylonjs/core/Engines/engine.js';
import type { AuthoritativeSnapshot, UiViewModel, WorldData } from '@stopthatguy/shared';
import { createAutomaticCamera } from '../../camera/index.js';
import { loadVisualAsset } from '../assets/loadVisualAsset.js';
import { loadCharacter } from '../characters/character.js';
import { loadVehicle } from '../vehicles/vehicle.js';
import { createCityEnvironment } from './environment.js';
import type { PresentationFrame } from '../../presentation/index.js';
import { createCityActors } from './actors.js';
import { spawnPose } from './layout.js';
import { loadCityProps } from '../props/props.js';

export async function loadCityScene(engine: Engine, world: WorldData, signal: AbortSignal) {
  const scene=new Scene(engine), camera=createAutomaticCamera(scene,world);
  const initial=spawnPose(world,0);camera.reset(initial);
  camera.camera.maxZ=300; // Matches the fully opaque end of city fog.
  const abort=()=>scene.dispose();signal.addEventListener('abort',abort,{once:true});
  if(signal.aborted)abort();
  try {
    const kit=await loadVisualAsset(scene,'environment.lisbon-kit',{signal});
    const environment=createCityEnvironment(scene,world,kit.container);
    const props=await loadCityProps(scene,world,{signal});
    const characters=await Promise.all(Array.from({length:6},()=>loadCharacter(scene,'player',{signal})));
    const robber=await loadCharacter(scene,'robber',{signal});
    const vehicleSpawns=world.spawns.filter(s=>s.kind==='vehicle');
    const vehicles=await Promise.all(vehicleSpawns.map(s=>loadVehicle(scene,s.vehicleType,{signal})));
    const robberScooter=await loadVehicle(scene,'scooter',{signal});
    signal.throwIfAborted();
    const actors=createCityActors(world,characters,robber,vehicles,robberScooter);
    const disposeActors=()=>actors.dispose();
    scene.onDisposeObservable.addOnce(disposeActors);
    let snapshot:AuthoritativeSnapshot|null=null, localId:string|null=null, frames=0, quality='medium', lastPhase:string|null=null;
    const software=isSoftwareRenderer(engine.getGlInfo().renderer);
    let updateMs=0,renderMs=0;
    function update(next:AuthoritativeSnapshot|null,view:UiViewModel){
      snapshot=next;localId=view.localPlayer?.id??null;
      camera.setReducedMotion(view.settings.reducedEffects?true:undefined);
      const nextQuality=view.settings.quality==='low'||view.settings.quality==='auto'&&software?'low':'medium';
      if(nextQuality!==quality){quality=nextQuality;engine.setHardwareScalingLevel(1/(Math.min(devicePixelRatio,1.5)*(nextQuality==='low'?.6:.75)));for(const c of [...characters,robber,...vehicles,robberScooter])c.setQuality(nextQuality);}
      if(next?.match.phase!==lastPhase && next?.match.phase==='countdown'){
        actors.reset();
        const p=next.players.find(p=>p.id===localId);if(p)camera.reset(p);
      }
      lastPhase=next?.match.phase??null;
    }
    function render(dt:number,presentation:PresentationFrame|null=null){
      const started=performance.now();
      const local=snapshot?.players.find(p=>p.id===localId), subject=local&&presentation?.local?{...local,pose:presentation.local.pose,route:presentation.local.route}:local??initial;
      camera.update(subject,dt);environment.update(camera.camera.position,quality as 'low'|'medium');props.update(camera.camera.position,quality as 'low'|'medium');
      const distance=(p:{x:number;y:number;z:number})=>Math.hypot(p.x-camera.camera.position.x,p.y-camera.camera.position.y,p.z-camera.camera.position.z);
      actors.render(dt,snapshot,localId,presentation,distance,initial.pose);
      updateMs=performance.now()-started;
      const beforeRender=performance.now();scene.render();renderMs=performance.now()-beforeRender;frames++;
    }
    return {update,render,inspect:()=>({frames,quality,software,environment,meshes:scene.meshes.length,materials:scene.materials.length,textures:scene.textures.length,
      props:props.inspect(),actors:actors.inspect(),timing:{updateMs,renderMs,activeMeshes:scene.getActiveMeshes().length,indices:scene.getActiveIndices()},camera:camera.camera.position.asArray(),cameraTarget:camera.camera.getTarget().asArray(),characters:characters.length,vehicles:vehicles.length}),
      dispose(){signal.removeEventListener('abort',abort);actors.dispose();scene.dispose();}};
  } catch(error){signal.removeEventListener('abort',abort);scene.dispose();throw error;}
}
export type CityScene=Awaited<ReturnType<typeof loadCityScene>>;
