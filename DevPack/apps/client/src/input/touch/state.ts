import { createKeyboardIntentState, type ActionIdSource, type KeyboardControl } from '../keyboard/index.js';

export const TOUCH_CONTROLS = {
  forward: { type: 'held', field: 'forwardHeld' },
  brake: { type: 'held', field: 'brakeHeld' },
  left: { type: 'edge', action: 'left' },
  right: { type: 'edge', action: 'right' },
  sprint: { type: 'held', field: 'sprintHeld' },
  interact: { type: 'heldEdge', field: 'interactHeld', action: 'interact' },
  capture: { type: 'edge', action: 'capture' },
  sabotage: { type: 'edge', action: 'sabotage' },
} as const satisfies Record<string, KeyboardControl>;
export type TouchControl = keyof typeof TOUCH_CONTROLS;

/** Multiple fingers on one button produce one press, released after its final finger. */
export function createTouchState(nextActionId: ActionIdSource) {
  const state = createKeyboardIntentState(nextActionId);
  const pointers = new Map<number | string, TouchControl>();
  return {
    press(id: number | string, control: TouchControl) {
      if (pointers.has(id)) return false;
      const alreadyHeld = [...pointers.values()].includes(control);
      pointers.set(id, control);
      if (!alreadyHeld) state.press(control, TOUCH_CONTROLS[control], false);
      return true;
    },
    release(id: number | string) {
      const control = pointers.get(id); if (!control) return false;
      pointers.delete(id);
      if (![...pointers.values()].includes(control)) state.release(control);
      return true;
    },
    releaseAll() { pointers.clear(); state.releaseAll(); },
    held: state.held,
    sample: state.takeSample,
    pointers: () => new Map(pointers),
  };
}
