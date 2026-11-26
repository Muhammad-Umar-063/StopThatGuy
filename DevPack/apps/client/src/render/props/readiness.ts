import type {Scene} from '@babylonjs/core/scene.js';
/** Babylon readiness can stay pending after scene disposal. Bound fixture waits and
 * explicitly settle on cancellation without retaining temporary observers/timers. */
export function waitForSceneReady(scene:Scene,signal:AbortSignal,timeoutMs=15000):Promise<void>{
 const cancelled=()=>new DOMException('Scene readiness cancelled','AbortError');
 if(scene.isDisposed||signal.aborted)return Promise.reject(cancelled());
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new RangeError('Readiness timeout must be positive');
 return new Promise((resolve,reject)=>{
  let settled=false;
  const finish=(error?:unknown)=>{if(settled)return;settled=true;clearTimeout(timer);signal.removeEventListener('abort',abort);scene.onDisposeObservable.remove(observer);error?reject(error):resolve();};
  const abort=()=>finish(cancelled());
  const observer=scene.onDisposeObservable.addOnce(abort),timer=setTimeout(()=>finish(new Error(`Scene shaders were not ready within ${timeoutMs} ms`)),timeoutMs);
  signal.addEventListener('abort',abort,{once:true});
  scene.whenReadyAsync().then(()=>finish(),error=>finish(error));
 });
}
