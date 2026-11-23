import { Engine } from '@babylonjs/core/Engines/engine.js';
import { isSoftwareRenderer } from '../render/quality.js';
/** Avoid multisample rasterization on CPU WebGL fallbacks. Hardware keeps AA.
 * Probe owns no assets and releases its context before the real engine starts. */
export function createGameEngine(canvas:HTMLCanvasElement){
  const probe=document.createElement('canvas');
  const gl=probe.getContext('webgl2',{antialias:false})??probe.getContext('webgl',{antialias:false});
  let software=false;
  if(gl){
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    const renderer=String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER));
    software=isSoftwareRenderer(renderer);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return new Engine(canvas,!software);
}
