import { startChaseApp } from './app.js';
// pagehide releases sessions/resources even when the browser caches the document.
// A restored document must establish a fresh app/session, never revive stale input.
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
try {
  const app=startChaseApp();
  // Read-only diagnostics and shutdown for acceptance; no simulation/input mutation hook.
  Object.assign(window,{chaseApp:app});
} catch {
  document.documentElement.dataset.renderer='failed';
  const status=document.getElementById('loading-text');
  if(status)status.textContent='The 3D renderer could not start. Enable WebGL, then reload the page.';
}
