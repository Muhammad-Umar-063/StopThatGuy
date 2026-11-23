import type { UiViewModel } from '@stopthatguy/shared';
import type { TouchControl } from '../../input/touch/state.js';

/** Availability comes from the accepted server view, never from visual proximity. */
export function availableTouchControls(view: UiViewModel): TouchControl[] {
  if (view.connection.state !== 'connected' || view.phase !== 'chase' || view.localPlayer?.participation !== 'active' || view.localPlayer.stunned) return [];
  const result: TouchControl[] = ['forward', 'brake'];
  const actions = view.actions;
  if (actions?.left && actions.left !== 'none') result.push('left');
  if (actions?.right && actions.right !== 'none') result.push('right');
  if (actions?.canSprint) result.push('sprint');
  if (actions?.interact) result.push('interact');
  if (actions?.canCapture) result.push('capture');
  if (actions?.canSabotage) result.push('sabotage');
  return result;
}

export function mountTouchControls(root: HTMLElement) {
  root.innerHTML = `<div class="touch-directions" role="group" aria-label="Movement">
    <button type="button" id="touch-forward" data-touch-control="forward">↑<span>Forward</span></button>
    <button type="button" id="touch-left" data-touch-control="left">←<span>Left</span></button>
    <button type="button" id="touch-brake" data-touch-control="brake">↓<span>Brake</span></button>
    <button type="button" id="touch-right" data-touch-control="right">→<span>Right</span></button>
  </div><div class="touch-actions" role="group" aria-label="Chase actions">
    <button type="button" id="touch-sprint" data-touch-control="sprint">Sprint</button>
    <button type="button" id="touch-capture" data-touch-control="capture">Capture</button>
    <button type="button" id="touch-interact" data-touch-control="interact">Interact</button>
    <button type="button" id="touch-sabotage" data-touch-control="sabotage">Shove</button>
  </div>`;
  for (const button of root.querySelectorAll<HTMLButtonElement>('button')) {
    button.disabled = true;
    button.setAttribute('aria-describedby', 'touch-help');
  }
  return {
    update(view: UiViewModel) {
      const interact = root.querySelector<HTMLButtonElement>('#touch-interact')!;
      const kind = view.actions?.interact;
      const label = kind ? ({ mount:'Mount', dismount:'Dismount', boardLift:'Board lift', exitLift:'Exit lift', borrow:'Borrow', theft:'Take' } as const)[kind] : 'Interact';
      if (interact.textContent !== label) interact.textContent = label;
      for (const button of root.querySelectorAll<HTMLButtonElement>('button')) {
        const title = button.disabled ? 'Unavailable now' : '';
        if (button.title !== title) button.title = title;
      }
    },
    dispose() { root.replaceChildren(); },
  };
}
