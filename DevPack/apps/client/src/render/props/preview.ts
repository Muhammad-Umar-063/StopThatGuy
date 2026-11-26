import {Engine} from '@babylonjs/core/Engines/engine.js';
import {SceneInstrumentation} from '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import {LISBON_CITY_WORLD} from '@stopthatguy/world';
import {FIXTURE_SNAPSHOTS,FIXTURE_VIEWS} from '@stopthatguy/test-support';
import type {AuthoritativeSnapshot,UiViewModel,PlayerId} from '@stopthatguy/shared';
import {loadCityScene,type CityScene} from '../city/scene.js';
import {sampleEdge} from './layout.js';
import {waitForSceneReady} from './readiness.js';
const canvas=document.querySelector<HTMLCanvasElement>('#view')!,status=document.querySelector<HTMLElement>('#status')!,cost=document.querySelector<HTMLElement>('#cost')!;
const engine=new Engine(canvas,false,{preserveDrawingBuffer:true,stencil:true});let metrics:SceneInstrumentation|undefined;
let city:CityScene|undefined,controller=new AbortController(),quality:'low'|'medium'='low',state='loading',failure='',generation=0,scenario=0,disposed=false;
const scenes=[
 {name:'Bank promenade',edge:'city-e-bank-out',distance:14},
 {name:'Market turn',edge:'city-e-bank-out',distance:96,yaw:-.75},
 {name:'Arcade entrance',edge:'city-e-arcade-out',distance:4},
 {name:'Arcade corridor',edge:'city-e-arcade-out',distance:31},
 {name:'Steps entrance',edge:'city-e-steps-out',distance:4},
 {name:'Steps uphill',edge:'city-e-steps-out',distance:31},
 {name:'Steps downhill',edge:'city-e-steps-back',distance:24},
 {name:'Hill road',edge:'city-e-hill-out',distance:48},
];
let snapshot:AuthoritativeSnapshot,view:UiViewModel;
function setView(index:number){
 if(disposed)return;
 scenario=index%scenes.length;const s=scenes[scenario]!,edge=LISBON_CITY_WORLD.edges.find(e=>e.id===s.edge)!,at=sampleEdge(edge,s.distance);
 snapshot=structuredClone(FIXTURE_SNAPSHOTS.chase);const player=snapshot.players.find(p=>p.id===FIXTURE_VIEWS.chase.localPlayer!.id)!;
 player.pose={position:at.position,yaw:s.yaw??at.yaw};player.route={edgeId:edge.id,distanceM:s.distance,laneIndex:edge.laneOffsetsM.length===1?0:1,lateralOffsetM:0};player.speedMps=0;player.vehicleId=null;player.seatIndex=null;player.locomotion='onFoot';
 snapshot.players=[player];snapshot.vehicles=[];snapshot.robber=null;
 // Presented fixture only. Real-server normal-app gates are run separately.
 view={...structuredClone(FIXTURE_VIEWS.chase),localPlayer:{...FIXTURE_VIEWS.chase.localPlayer!,id:player.id},settings:{...FIXTURE_VIEWS.chase.settings,quality}};
 if(city){snapshot.match.phase='countdown';city.update(snapshot,view);snapshot.match.phase='chase';city.update(snapshot,view);}
 status.textContent=`${s.name} · ${quality} · fixture state / accepted automatic camera`;
}
async function renderFrames(count=2){
 const owner=city,g=generation,signal=controller.signal;if(!owner||!['ready','painting'].includes(state))return;
 engine.beginFrame();owner.render(0);engine.endFrame();
 try{await Promise.all(engine.scenes.map(scene=>waitForSceneReady(scene,signal)));}
 catch(e){if(g!==generation||disposed||signal.aborted)return;fail(g,e);return;}
 for(let i=0;i<count;i++){await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));if(g!==generation||disposed||owner!==city)return;engine.beginFrame();owner.render(1/60);engine.endFrame();}
 if(g!==generation||owner!==city)return;
 const s=owner.inspect();cost.textContent=`${quality.toUpperCase()} · ${engine.getRenderWidth()} × ${engine.getRenderHeight()}\n${engine._drawCalls.current} scene draws · ${Math.round(s.timing.indices/3)} submitted triangles\n${s.props.instances} prop instances · ${s.props.residentCount} cosmetic adults · 0 prop image textures\n8 authored blockers and 4 foot signs remain at low quality`;
 return inspect();
}
function fail(g:number,e:unknown){if(g!==generation||disposed)return;metrics?.dispose();metrics=undefined;controller.abort();city?.dispose();city=undefined;state='failed';failure=e instanceof Error?e.message:String(e);status.textContent=`Load failed — ${failure}. Use Reload to retry.`;}
async function reload(){
 if(disposed)return;
 const g=++generation;metrics?.dispose();metrics=undefined;controller.abort();city?.dispose();city=undefined;controller=new AbortController();state='loading';failure='';status.textContent='Loading original prop kit…';
 try{const loaded=await loadCityScene(engine,LISBON_CITY_WORLD,controller.signal);if(g!==generation||disposed){loaded.dispose();return;}city=loaded;metrics=new SceneInstrumentation(engine.scenes[0]!);state='painting';setView(scenario);await renderFrames();if(g!==generation||disposed||state==='failed')return;state='ready';}
 catch(e){fail(g,e);}
}
function setQuality(q:'low'|'medium'){if(disposed)return;quality=q;if(city&&state==='ready')setView(scenario);for(const name of ['low','medium'])document.getElementById(name)!.setAttribute('aria-pressed',String(name===q));}
function inspect(){return{state,failure,scenario:scenes[scenario]!.name,quality,city:city?.inspect(),drawCalls:engine._drawCalls.current,width:engine.getRenderWidth(),height:engine.getRenderHeight(),renderer:engine.getGlInfo().renderer,scenes:engine.scenes.map(s=>({meshes:s.meshes.length,materials:s.materials.length,textures:s.textures.length,transforms:s.transformNodes.length,skeletons:s.skeletons.length,groups:s.animationGroups.length,observers:s.onDisposeObservable.observers.length})),textures:engine.scenes.flatMap(s=>s.textures.map(t=>({name:t.name,...t.getSize()})))};}
function shutdown(){if(disposed)return;disposed=true;generation++;metrics?.dispose();metrics=undefined;controller.abort();city?.dispose();city=undefined;state='disposed';status.textContent='Disposed';}
for(const q of ['low','medium'] as const)document.getElementById(q)!.onclick=()=>{setQuality(q);void renderFrames();};
document.getElementById('next')!.onclick=()=>{setView(scenario+1);void renderFrames();};document.getElementById('reload')!.onclick=()=>void reload();
window.addEventListener('resize',()=>{engine.resize();void renderFrames();});window.addEventListener('pagehide',()=>{shutdown();engine.dispose();},{once:true});
Object.assign(window,{__props:{inspect,reload,setQuality,setView,renderFrames,shutdown,scenarioCount:scenes.length}});
void reload();
