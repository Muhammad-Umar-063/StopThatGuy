import type { ActionIdSource } from '../keyboard/index.js';
import { createTouchState, TOUCH_CONTROLS, type TouchControl } from './state.js';

export function attachTouchInput(options: {
  root: HTMLElement; window: Window; nextActionId: ActionIdSource; onChange: () => void;
  /** Unexpected cancellation is a global suspension, unlike ordinary finger release. */
  onCancel?: () => void;
}) {
  const { root, window: win, onChange } = options;
  const state = createTouchState(options.nextActionId), listeners = new AbortController();
  const buttons = new Map<TouchControl, HTMLButtonElement>();
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-touch-control]')) {
    const name = button.dataset.touchControl as TouchControl;
    if (name in TOUCH_CONTROLS) buttons.set(name, button);
  }
  const captures = new Map<number, HTMLButtonElement>();
  let active = false, disposed = false;
  const allowed = new Set<TouchControl>();
  const paint = () => {
    const held = [...state.pointers().values()];
    for (const [control, button] of buttons) {
      const disabled = !active || !allowed.has(control), pressed = String(held.includes(control));
      if (button.disabled !== disabled) button.disabled = disabled;
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    }
  };
  const releasePointer = (id: number) => {
    const button = captures.get(id); captures.delete(id); state.release(id);
    if (button?.hasPointerCapture(id)) button.releasePointerCapture(id);
  };
  const releaseAll = () => {
    state.releaseAll();
    for (const id of [...captures.keys()]) releasePointer(id);
    paint(); if (!disposed) onChange();
  };
  const notify = () => { paint(); onChange(); };
  const cancel = () => { if (options.onCancel) options.onCancel(); else releaseAll(); };
  for (const [control, button] of buttons) {
    button.addEventListener('pointerdown', event => {
      if (!active || button.disabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
      // Prevent native focus/gesture changes from releasing a concurrently held keyboard key.
      event.preventDefault();
      try { button.setPointerCapture(event.pointerId); } catch { return; }
      captures.set(event.pointerId, button); state.press(event.pointerId, control); notify();
    }, { signal: listeners.signal });
    button.addEventListener('pointerup', event => {
      if (!captures.has(event.pointerId)) return;
      event.preventDefault(); releasePointer(event.pointerId); notify();
    }, { signal: listeners.signal });
    for (const type of ['pointercancel', 'lostpointercapture']) button.addEventListener(type, event => {
      if (captures.has((event as PointerEvent).pointerId)) cancel();
    }, { signal: listeners.signal });
    button.addEventListener('keydown', event => {
      if (!active || button.disabled || !['Enter', ' '].includes(event.key) || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault(); if (!event.repeat) { state.press(`key:${control}`, control); notify(); }
    }, { signal: listeners.signal });
    button.addEventListener('keyup', event => {
      if (!['Enter', ' '].includes(event.key)) return;
      event.preventDefault(); state.release(`key:${control}`); notify();
    }, { signal: listeners.signal });
    button.addEventListener('blur', () => { state.release(`key:${control}`); notify(); }, { signal: listeners.signal });
    // Assistive activation toggles holds; a synchronous press/release would never
    // reach the transport's next send tick. Edge-only buttons remain single actions.
    button.addEventListener('click', event => {
      if (event.detail !== 0 || !active || button.disabled) return;
      const id = `click:${control}`, binding = TOUCH_CONTROLS[control];
      if (state.pointers().has(id)) state.release(id);
      else state.press(id, control);
      notify();
      if (binding.type === 'edge') { state.release(id); notify(); }
    }, { signal: listeners.signal });
  }
  win.addEventListener('blur', cancel, { signal: listeners.signal });
  win.addEventListener('pagehide', cancel, { signal: listeners.signal });
  win.document.addEventListener('visibilitychange', () => { if (win.document.visibilityState !== 'visible') cancel(); }, { signal: listeners.signal });
  paint();
  return {
    get active() { return active; },
    setGameplayActive(next: boolean) { if (disposed || active === next) return; active = next; if (!active) releaseAll(); else paint(); },
    setAvailable(controls: readonly TouchControl[]) {
      if (disposed) return;
      allowed.clear(); for (const control of controls) allowed.add(control);
      // A disabled control cannot revive while an old finger is still down.
      let changed = false;
      for (const [id, control] of state.pointers()) if (!allowed.has(control)) {
        if (typeof id === 'number') releasePointer(id); else state.release(id);
        changed = true;
      }
      paint(); if (changed) onChange();
    },
    held: state.held, sample: state.sample, releaseAll,
    inspect: () => ({ pointers: state.pointers().size, captures: captures.size, active, disposed }),
    dispose() { if (disposed) return; active = false; releaseAll(); disposed = true; listeners.abort(); },
  };
}
