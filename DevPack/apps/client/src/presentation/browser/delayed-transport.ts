// Acceptance-only latency wrapper around the real Colyseus transport. No snapshot fabrication.
import type { NetworkSession, NetworkTransport } from '../../network/transport.js';
export function delayTransport(base: NetworkTransport, delay: () => number) {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let disposed = false, incomingAt = 0, outgoingAt = 0, sample = 0;
  const schedule = (direction: 'incoming' | 'outgoing', callback: () => void) => {
    if (disposed) return;
    const now = performance.now();
    // Ordered/reliable socket behavior: jitter delays a message, never overtakes it.
    const target = Math.max(direction === 'incoming' ? incomingAt : outgoingAt,
      now + delay() / 2 + [0, 10, -10, 5, -5][sample++ % 5]!);
    if (direction === 'incoming') incomingAt = target; else outgoingAt = target;
    const timer = setTimeout(() => { timers.delete(timer); if (!disposed) callback(); }, Math.max(0, target - now)); timers.add(timer);
  };
  const transport: NetworkTransport = { async admit(path, options) {
    const session = await base.admit(path, options); let open = true;
    const wrapped: NetworkSession = {
      id: session.id, roomCode: session.roomCode,
      onSnapshot(listener) { let active = true; const stop = session.onSnapshot(raw => schedule('incoming', () => { if (active) listener(raw); })); return () => { active = false; stop(); }; },
      onMessage(listener) { let active = true; const stop = session.onMessage(raw => schedule('incoming', () => { if (active) listener(raw); })); return () => { active = false; stop(); }; },
      onClose: listener => session.onClose(() => { open = false; listener(); }),
      send: command => { const copied = structuredClone(command); schedule('outgoing', () => { if (open) session.send(copied); }); },
      close: () => { open = false; return session.close(); },
    }; return wrapped;
  } };
  return { transport, pending: () => timers.size, dispose() { disposed = true; for (const timer of timers) clearTimeout(timer); timers.clear(); } };
}
