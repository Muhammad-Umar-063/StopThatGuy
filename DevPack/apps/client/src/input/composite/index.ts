import { NEUTRAL_HELD_CONTROLS, PROTOCOL_LIMITS } from '@stopthatguy/shared';
import type { KeyboardIntentSample } from '../keyboard/index.js';

/** Sources share one action-ID allocator; releases affect only their own held state. */
export function combineInputSamples(...samples: readonly KeyboardIntentSample[]): KeyboardIntentSample {
  const held = { ...NEUTRAL_HELD_CONTROLS };
  for (const sample of samples) for (const field of Object.keys(held) as (keyof typeof held)[]) held[field] ||= sample.held[field];
  const actions = samples.flatMap(sample => [...sample.actions]).sort((a, b) => a.id - b.id);
  if (new Set(actions.map(a => a.id)).size !== actions.length) throw new Error('Input sources must share a unique action-ID sequence');
  const opposed = actions.some(a => a.kind === 'left') && actions.some(a => a.kind === 'right');
  return { held, actions: actions.filter(a => !opposed || a.kind !== 'left' && a.kind !== 'right').slice(0, PROTOCOL_LIMITS.maxActionsPerInputFrame) };
}
