// Owned acceptance lab: real network/rules; diagnostic geometry is not final art.
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { CONFIG_VERSION, PROTOCOL_VERSION, NEUTRAL_HELD_CONTROLS, type Pose } from '@stopthatguy/shared';
import { LISBON_CITY_WORLD } from '@stopthatguy/world';
import { createNetworkAdapter } from '../../network/adapter.js';
import { createColyseusTransport } from '../../network/transport.js';
import { attachKeyboardInput, createActionIdSequence } from '../../input/keyboard/index.js';
import { createAutomaticCamera } from '../../camera/index.js';
import { delayTransport } from './delayed-transport.js';
const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = get<HTMLCanvasElement>('game'), rtt = get<HTMLSelectElement>('rtt'), status = get('status');
const versions = { protocolVersion: PROTOCOL_VERSION, configVersion: CONFIG_VERSION, worldVersion: LISBON_CITY_WORLD.worldVersion };
let stallUntil = 0;
const delayed = delayTransport(createColyseusTransport('http://127.0.0.1:2622'), () => performance.now() < stallUntil ? 900 : Number(rtt.value));
const local = createNetworkAdapter({ endpoint: 'http://127.0.0.1:2622', versions, presentation: { world: LISBON_CITY_WORLD }, transport: delayed.transport });
const remote = createNetworkAdapter({ endpoint: 'http://127.0.0.1:2622', versions });
const engine = new Engine(canvas, false, { preserveDrawingBuffer: true, stencil: true });
const scene = new Scene(engine); scene.clearColor = new Color4(.9, .95, .98, 1);
new HemisphericLight('daylight', new Vector3(0, 1, 0), scene);
const camera = createAutomaticCamera(scene, LISBON_CITY_WORLD);
const material = (name: string, color: Color3, alpha = 1) => { const m = new StandardMaterial(name, scene); m.diffuseColor = color; m.alpha = alpha; return m; };
const road = material('temporary-asphalt', new Color3(.25, .32, .36));
const seen = new Set<string>();
for (const edge of LISBON_CITY_WORLD.edges) {
  const key = [edge.from, edge.to].sort().join('/'); if (seen.has(key)) continue; seen.add(key);
  for (let i = 1; i < edge.centerline.length; i++) {
    const a = edge.centerline[i - 1]!, b = edge.centerline[i]!;
    const mesh = MeshBuilder.CreateBox('temporary-road', { width: 7, height: .08, depth: Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z) }, scene);
    mesh.position.set((a.x+b.x)/2,(a.y+b.y)/2-.08,(a.z+b.z)/2); mesh.rotation.y = Math.atan2(b.x-a.x,b.z-a.z);
    mesh.rotation.x = -Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z)); mesh.material = road;
  }
}
const actor = (name: string, color: Color3, radius: number, alpha = 1) => {
  const mesh = MeshBuilder.CreateCylinder(name, { height: 1.7, diameter: radius*2, tessellation: 12 }, scene);
  mesh.material = material(name, color, alpha); mesh.setEnabled(false); return mesh;
};
const predictedMesh = actor('local-presentation', new Color3(.1,.75,.4),.3);
const authoritativeMesh = actor('accepted-pose', new Color3(.15,.4,1),.38,.5);
const remoteMesh = actor('remote-client',new Color3(1,.5,.1),.3), robberMesh = actor('robber',new Color3(.9,.15,.2),.3);
function place(mesh: typeof predictedMesh, pose?: Pose | null) { mesh.setEnabled(!!pose); if (pose) { mesh.position.set(pose.position.x, pose.position.y+.85, pose.position.z); mesh.rotation.y = pose.yaw; } }
let menu = false, disposed = false, frames = 0, predictedFrames = 0, maxSteps = 0, last = performance.now(), lastView = local.samplePresentation();
const keyboard = attachKeyboardInput({ window, surface: canvas, nextActionId: createActionIdSequence(), onLocalIntent: () => toggleMenu(true) });
function toggleMenu(open: boolean) {
  menu = open; get('menu').hidden = !open; local.clearInput(); keyboard.releaseAll(); keyboard.setGameplayActive(!open && local.getView().phase === 'chase');
  (open ? get('resume') : canvas).focus();
}
const onKey = (event: KeyboardEvent) => { if (!event.defaultPrevented && menu && event.key === 'Escape') { event.preventDefault(); toggleMenu(false); } };
const onFocus = () => { if (document.activeElement !== canvas) local.clearInput(); };
window.addEventListener('keydown', onKey); window.addEventListener('focusin', onFocus);
const sampleTimer = setInterval(() => {
  if (disposed) return;
  const phase = local.getView().phase;
  keyboard.setGameplayActive(!menu && phase === 'chase');
  if (!menu && document.activeElement === canvas && phase === 'chase') { const { held, actions } = keyboard.sample(); local.sampleInput(held, actions); }
  // Scripted input from a SECOND real client; all resulting motion is server-authoritative.
  if (remote.getView().phase === 'chase') remote.sampleInput({ ...NEUTRAL_HELD_CONTROLS, forwardHeld: true });
}, 16);
engine.runRenderLoop(() => {
  if (disposed) return;
  const now = performance.now(), snapshot = local.getSnapshot(), view = local.getView();
  const presentation = local.samplePresentation(now); lastView = presentation;
  const player = snapshot?.players.find(p => p.id === view.localPlayer?.id);
  place(predictedMesh, presentation?.local?.pose ?? player?.pose); place(authoritativeMesh, player?.pose);
  place(remoteMesh, presentation?.players[0]?.pose); place(robberMesh, presentation?.robber?.pose);
  if (presentation?.local) { camera.update(presentation.local, Math.min(.25,(now-last)/1000)); if (presentation.local.source === 'predicted') predictedFrames++; maxSteps=Math.max(maxSteps,presentation.local.replaySteps); }
  else if (player) camera.update(player, .016);
  last = now; frames++; scene.render();
  status.textContent = `${view.connection.state} · ${view.phase} · ${rtt.value} ms simulated RTT + ordered jitter · scripted remote-client inputs`;
  get('readout').textContent = `Tick ${snapshot?.match.tick ?? '—'} | local ${presentation?.local?.source ?? 'waiting'} | replay ${presentation?.local?.replaySteps ?? 0}/7 | remote ${presentation?.players[0]?.source ?? 'waiting'}${presentation?.stale?' | STALE: held at bounded pose':''}\nArrow keys move / turn · Shift sprints · Escape opens local menu · Tab edits controls. Prediction never changes the blue authoritative record.`;
});
const waitFor = async (condition: () => boolean) => { const until = performance.now()+15000; while (!condition()) { if (performance.now()>until) throw new Error('Room transition timed out'); await new Promise(r=>setTimeout(r,30)); } };
async function start() {
  get<HTMLButtonElement>('start').disabled=true;
  try {
    local.dispatch({type:'createRoom',nickname:'Predictor',mode:'normal'}); await waitFor(()=>!!local.getView().lobby);
    remote.dispatch({type:'joinRoom',nickname:'Observer',roomCode:local.getView().lobby!.roomCode});
    await waitFor(()=>remote.getView().lobby?.players.length===2 && local.getView().lobby?.players.length===2);
    remote.dispatch({type:'setReady',ready:true}); local.dispatch({type:'setReady',ready:true});
    await waitFor(()=>!!local.getView().lobby?.canStart); local.dispatch({type:'startMatch'});
    await waitFor(()=>local.getView().phase==='chase'); canvas.focus();
  } catch(error) { status.textContent=String(error); get<HTMLButtonElement>('start').disabled=false; throw error; }
}
async function leave() {
  local.clearInput(); keyboard.setGameplayActive(false); local.dispatch({type:'leaveRoom'});remote.dispatch({type:'leaveRoom'});
  await waitFor(()=>local.getView().connection.state==='idle'&&remote.getView().connection.state==='idle'); get<HTMLButtonElement>('start').disabled=false;
}
const onResize=()=>engine.resize(); window.addEventListener('resize',onResize);
get('start').onclick=()=>void start();get('leave').onclick=()=>void leave();get('resume').onclick=()=>toggleMenu(false);
get('stall').onclick=()=>{stallUntil=performance.now()+600;};
get<HTMLInputElement>('reduced').onchange=event=>{const reduced=(event.target as HTMLInputElement).checked;local.dispatch({type:'changeSettings',settings:{reducedEffects:reduced}});camera.setReducedMotion(reduced);};
const inspect=()=>({view:local.getView(),snapshot:local.getSnapshot(),remoteSnapshot:remote.getSnapshot(),presentation:lastView,
  diagnostics:local.presentationDiagnostics(),input:local.diagnostics(),remoteInput:remote.diagnostics(),held:keyboard.held(),frames,predictedFrames,maxSteps,menu,
  camera:camera.camera.position.asArray(),meshes:scene.meshes.length,disposed,pending:delayed.pending()});
async function shutdown() {
  if(disposed)return;disposed=true;clearInterval(sampleTimer);keyboard.dispose();window.removeEventListener('keydown',onKey);window.removeEventListener('focusin',onFocus);window.removeEventListener('resize',onResize);
  delayed.dispose();await Promise.all([local.dispose(),remote.dispose()]);engine.stopRenderLoop();camera.dispose();scene.dispose();engine.dispose();lastView=null;
}
Object.assign(window,{predictionLab:{inspect,shutdown}});
