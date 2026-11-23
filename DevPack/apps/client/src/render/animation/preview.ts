// Labeled component fixture; D owns future accepted-state assembly in the normal app.
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {SceneInstrumentation} from '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import {FIRST_STREET_WORLD} from '@stopthatguy/world';
import type {VehicleType} from '@stopthatguy/shared';
import {loadVisualAsset,type VisualAsset} from '../assets/loadVisualAsset.js';
import {createStreetEnvironment,type StreetEnvironment} from '../environment/streetEnvironment.js';
import {QUALITY,streetGround} from '../environment/layout.js';
import type {CharacterIdentity} from '../characters/character.js';
import {loadVehicle,type VehicleVisual,type VehiclePresentation} from '../vehicles/vehicle.js';
import type {VehicleQuality} from '../vehicles/definitions.js';
import {loadRidingCharacter,advancePedalPhase} from './riding.js';
const canvas=document.querySelector<HTMLCanvasElement>('#view')!,status=document.querySelector<HTMLElement>('#status')!,cost=document.querySelector<HTMLElement>('#cost')!;
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true,stencil:true}),scene=new Scene(engine),metrics=new SceneInstrumentation(scene);
scene.useRightHandedSystem=false;
const camera=new FreeCamera('Provisional T023 review camera',new Vector3(3,2,14),scene);camera.minZ=.1;camera.maxZ=160;camera.fov=.70;
let streetAsset:VisualAsset|undefined,street:StreetEnvironment|undefined,vehicle:VehicleVisual|undefined,riders:Awaited<ReturnType<typeof loadRidingCharacter>>[]=[],pending:AbortController|undefined;
let quality:VehicleQuality='medium',type:VehicleType='bicycle',identity:CharacterIdentity='player',state='loading',failure:string|null=null,view=0,speed=0,steer=0,pedal=0,yaw=0,pitch=0,roll=0,stumble=0,disposed=false,manual=false;
let frames=0,drawCalls=0,baseResources:ReturnType<typeof resources>|undefined;
const events=new AbortController(),ground=streetGround(18,FIRST_STREET_WORLD);
const presentation:VehiclePresentation={position:{x:0,y:ground,z:18},yaw:0,speedMps:0,steeringRadians:0};
function resources(){return {meshes:scene.meshes.length,materials:scene.materials.length,textures:scene.textures.length,skeletons:scene.skeletons.length,animationGroups:scene.animationGroups.length,transformNodes:scene.transformNodes.length,disposeObservers:scene.onDisposeObservable.observers.length};}
function snapshot(){return {state,failure,type,identity,quality,view,frames,fixture:true,renderer:engine.getGlInfo().renderer,drawCalls,submittedTriangles:scene.getActiveIndices()/3,resources:resources(),baseResources,renderSize:[engine.getRenderWidth(),engine.getRenderHeight()],vehicle:vehicle?.inspect(),riders:riders.map(r=>({animation:r.animation.inspect(),character:r.character.inspect()})),textures:scene.textures.map(t=>({name:t.name,width:t.getSize().width,height:t.getSize().height}))};}
function update(dt:number){
 if(state!=='ready'||!vehicle)return;
 pedal=advancePedalPhase(pedal,speed,dt);Object.assign(presentation,{yaw,pitch,roll,speedMps:speed,steeringRadians:steer,pedalAngleRadians:pedal});
 const lift=type==='lift',offset=view===1?[3.8,2,4]:view===2?[lift?5.5:4.2,1.5,0]:view===3?[0,4,-35]:[lift?3.4:2.1,lift?2.7:2.0,lift?-6:-4.4];
 camera.position.set(offset[0]!,ground+offset[1]!,18+offset[2]!);camera.setTarget(new Vector3(0,ground+(lift?1:.95),18));
 const distance=Vector3.Distance(camera.position,new Vector3(0,ground,18));vehicle.update(dt,presentation,distance);
 const frame=Matrix.RotationYawPitchRoll(yaw,pitch,roll),anchor=new Vector3();
 for(let i=0;i<riders.length;i++){
  const r=riders[i]!,seat=vehicle.definition.seats[i]!;vehicle.anchorToRef(seat.seat,anchor);
  const offset=Vector3.TransformNormal(new Vector3(-1,0,0),frame);
  r.animation.update(dt,{onFoot:{position:{x:anchor.x+offset.x,y:ground,z:anchor.z+offset.z},yaw,speedMps:0,locomotion:'idle',turn:0},vehicle:presentation,cameraDistanceM:distance,stumble});
 }
}
function unload(){pending?.abort();pending=undefined;for(const r of riders)r.dispose();riders=[];vehicle?.dispose();vehicle=undefined;state='unloaded';}
async function reload(baseUrl?:string){
 unload();state='loading';failure=null;status.textContent='Loading original rigs and vehicle…';const controller=new AbortController();pending=controller;
 try{
  await new Promise(r=>setTimeout(r,0));if(controller.signal.aborted)return;baseResources=resources();
  const v=await loadVehicle(scene,type,{quality,signal:controller.signal,baseUrl});if(controller.signal.aborted){v.dispose();return;}vehicle=v;v.setQuality(quality);
  for(const seat of v.definition.seats){const r=await loadRidingCharacter(scene,identity,{quality,signal:controller.signal,baseUrl});if(controller.signal.aborted){r.dispose();return;}r.character.setQuality(quality);r.animation.attach(v,seat.id,true);riders.push(r);}
  await scene.whenReadyAsync();if(controller.signal.aborted)return;state='ready';update(0);status.textContent=`${v.definition.label} · ${identity} · supplied fixture motion`;
 }catch(e){if(controller.signal.aborted)return;for(const r of riders)r.dispose();riders=[];vehicle?.dispose();vehicle=undefined;failure=e instanceof Error?e.message:String(e);state='failed';status.textContent=`Load failed: ${failure}. Reload retries.`;}
 finally{if(pending===controller)pending=undefined;}
}
async function select(value:VehicleType,who:CharacterIdentity=identity){type=value;identity=who;speed=0;pedal=0;steer=0;yaw=0;pitch=0;roll=0;stumble=0;await reload();}
function setQuality(value:VehicleQuality){quality=value;street?.setQuality(value);vehicle?.setQuality(value);riders.forEach(r=>r.character.setQuality(value));engine.setHardwareScalingLevel(1/(Math.min(devicePixelRatio,1.5)*QUALITY[value].resolutionScale));drawCalls=0;for(const q of ['low','medium'])document.querySelector(`#${q}`)!.setAttribute('aria-pressed',String(q===value));update(0);}
function setPose(value:{speed?:number;steer?:number;pedal?:number;yaw?:number;pitch?:number;roll?:number;stumble?:number}){({speed=speed,steer=steer,pedal=pedal,yaw=yaw,pitch=pitch,roll=roll,stumble=stumble}=value);update(0);}
function advance(seconds:number){for(let t=0;t<seconds-1e-8;t+=1/120)update(Math.min(1/120,seconds-t));}
function transition(mode:'mount'|'dismount',fraction:number){for(let i=0;i<riders.length;i++){const r=riders[i]!;r.animation.reset();r.animation.attach(vehicle!,vehicle!.definition.seats[i]!.id,mode==='dismount');if(mode==='dismount')r.animation.detach();}advance(fraction*(mode==='mount'?.75:.65));}
function setView(value:number){view=value;drawCalls=0;update(0);}
function render(){if(!manual)update(Math.min(.05,engine.getDeltaTime()/1000));scene.render();frames++;drawCalls=Math.max(drawCalls,metrics.drawCallsCounter.current);}
async function renderFrames(count=2){await scene.whenReadyAsync();for(let i=0;i<count;i++){await new Promise<void>(r=>requestAnimationFrame(()=>r()));engine.beginFrame();render();engine.endFrame();}const s=snapshot();cost.textContent=`${quality.toUpperCase()} · ${s.renderSize.join(' × ')} · ${drawCalls} scene draws · ${s.submittedTriangles.toLocaleString()} submitted triangles\n${riders.length} ${identity} rig(s) · ${s.riders.map(r=>r.animation.phase).join(', ')}\n0 character/vehicle image textures · ${s.riders.reduce((n,r)=>n+r.character.bonePaletteBytes,0)} bone palette bytes\nFixture review only; no device FPS claim`;}
function shutdown(){if(disposed)return;disposed=true;unload();events.abort();engine.stopRenderLoop(render);metrics.dispose();street?.dispose();streetAsset?.dispose();scene.dispose();engine.dispose();state='disposed';}
const bind=(id:string,fn:()=>void)=>document.querySelector(`#${id}`)!.addEventListener('click',fn,{signal:events.signal});
for(const t of ['bicycle','scooter','lift'] as const)bind(t,()=>{void select(t);});bind('identity',()=>{void select(type,identity==='player'?'robber':'player');});for(const q of ['low','medium'] as const)bind(q,()=>setQuality(q));bind('viewButton',()=>setView((view+1)%4));bind('motion',()=>{speed=speed?0:3;});bind('mount',()=>{for(let i=0;i<riders.length;i++)riders[i]!.animation.attach(vehicle!,vehicle!.definition.seats[i]!.id);});bind('detach',()=>{for(const r of riders)r.animation.detach();});bind('stumble',()=>{stumble=stumble?0:1;});bind('reload',()=>{void reload();});
window.addEventListener('keydown',e=>{if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();steer=Math.max(-.6,Math.min(.6,steer+(e.code==='ArrowLeft'?-.1:.1)));}},{signal:events.signal});
window.addEventListener('resize',()=>engine.resize(),{signal:events.signal});window.addEventListener('pagehide',shutdown,{once:true,signal:events.signal});
Object.assign(window,{__riding:{snapshot,select,reload,setQuality,setPose,setView,advance,transition,unload,shutdown,renderFrames,manualFrames:()=>{manual=true;engine.stopRenderLoop(render);}}});engine.runRenderLoop(render);
void(async()=>{try{const loaded=await loadVisualAsset(scene,'environment.lisbon-kit');if(disposed){loaded.dispose();return;}streetAsset=loaded;street=createStreetEnvironment(scene,FIRST_STREET_WORLD,streetAsset.container,quality);await scene.whenReadyAsync();if(disposed)return;setQuality(quality);await select(type);}catch(e){if(disposed)return;state='failed';failure=String(e);status.textContent=failure;}})();
