import { CloseCode } from '@colyseus/sdk';
import { MovementPresentation } from '../presentation/index.js';
import { DEFAULT_TUNING, QUALITY_PRESETS, parseCreateRoomOptions, parseJoinRoomOptions, parseNickname,
  type WorldData, type ServerSnapshot, type ClientConnectionState, type EdgeAction, type GameEvent, type GameTuning, type HeldControls,
  type RoomErrorCode, type SettingsView, type UiAdapter, type UiIntent, type UiMessage, type UiViewModel, type VersionInfo,
} from '@stopthatguy/shared';
import { decodeMessage, decodeSnapshot, NetworkFailure } from './decode.js';
import { ClientInputQueue, InputAcknowledgementStall } from './input.js';
import { createColyseusTransport, type NetworkSession, type NetworkTransport } from './transport.js';
import { createView } from './view.js';

export interface NetworkAdapterOptions {
  endpoint: string;
  versions: VersionInfo;
  tuning?: GameTuning;
  /** Explicit accepted world; absent means no prediction or interpolation provider. */
  presentation?: { world: WorldData };
  /** Transport injection for deterministic race tests; production defaults to the real SDK. */
  transport?: NetworkTransport;
}
export function createNetworkAdapter(options: NetworkAdapterOptions) {
  const transport = options.transport ?? createColyseusTransport(options.endpoint);
  const tuning = structuredClone(options.tuning ?? DEFAULT_TUNING);
  const versions = { ...options.versions };
  if (versions.configVersion !== tuning.configVersion) throw new Error('UI tuning must match the expected config version');
  let disposed = false;
  let presentation: MovementPresentation | null = null;
  function enablePresentation(world: WorldData | null) {
    if (disposed) return;
    if (world && world.worldVersion !== versions.worldVersion) throw new Error('Presentation world must match accepted versions');
    presentation?.dispose(); presentation = world ? new MovementPresentation(world, tuning) : null;
  }
  if (options.presentation) enablePresentation(options.presentation.world);
  let state: ClientConnectionState = 'idle';
  let error: RoomErrorCode | null = null;
  let snapshot: ServerSnapshot | null = null;
  let session: NetworkSession | undefined;
  let input = new ClientInputQueue();
  let settings: SettingsView = { quality: 'auto', muted: false, volume: 1, reducedEffects: false };
  let messages: UiMessage[] = [];
  let messageId = 0, eventWatermark = 0, generation = 0, admissions = 0;
  let unbind: (() => void)[] = [];
  let pump: ReturnType<typeof setInterval> | undefined;
  let recoveryController: AbortController | undefined;
  let recoveryDeadline = 0, resumePending = false, freshInputRequired = false;
  let initialStateTimer: ReturnType<typeof setTimeout> | undefined;
  const subscribers = new Set<(view: UiViewModel) => void>();
  const eventSubscribers = new Set<(event: GameEvent) => void>();
  const view = () => {
    const cue = snapshot?.chaseCues?.find(c => c.playerId === session?.id);
    return createView(snapshot, session?.id ?? null, state, error, settings, messages, tuning,
      snapshot && cue ? { snapshot, ...cue } : null);
  };
  const publish = () => { if (!disposed) for (const listener of [...subscribers]) listener(view()); };
  const notice = (text: string) => { messages = [...messages.slice(-15), { id: `network-${++messageId}`, kind: 'warning', text }]; };
  const detach = () => { clearTimeout(initialStateTimer); clearInterval(pump); pump = undefined; for (const stop of unbind.splice(0)) stop(); input.clear(); presentation?.reset(); };
  const clearRoom = () => { presentation?.reset(); snapshot = null; eventWatermark = 0; input = new ClientInputQueue(); freshInputRequired = false; };
  function cancelRecovery() { recoveryController?.abort(); recoveryController = undefined; recoveryDeadline = 0; resumePending = false; }
  function fail(code: RoomErrorCode, text: string) {
    generation++;
    cancelRecovery(); detach();
    const old = session; session = undefined; clearRoom();
    state = 'failed'; error = code; notice(text); publish();
    void old?.close().catch(() => {});
  }
  function onSnapshot(raw: unknown, expectedSession: NetworkSession) {
    try {
      const next = decodeSnapshot(raw, versions, expectedSession.id, presentation?.context);
      if (next.match.roomCode !== expectedSession.roomCode) throw new NetworkFailure('invalidRequest');
      const player = next.players.find((p) => p.id === expectedSession.id)!;
      const resumed = resumePending;
      if (resumed) {
        if (player.connection !== 'connected') return;
        input.resume(player.lastProcessedActionId); presentation?.reset();
        freshInputRequired = true; cancelRecovery();
      }
      if (!resumed && snapshot && next.match.tick < snapshot.match.tick && next.match.phase !== 'lobby') return; // Defensive stale delivery; never rewind ACK/state.
      if (!snapshot || next.match.phase === 'lobby' && snapshot.match.phase !== 'lobby') { eventWatermark = 0; input.clear(); presentation?.reset(); }
      // A shove attempt can change the attacker's speed even if its event never arrives.
      const previousPlayer = snapshot?.players.find(p => p.id === player.id);
      if (!resumed && previousPlayer && previousPlayer.status.sabotageCooldownUntilTick !== player.status.sabotageCooldownUntilTick) {
        presentation?.suspend();
      }
      clearTimeout(initialStateTimer);
      snapshot = next;
      input.acknowledge(player.lastProcessedInputSequence, player.lastProcessedActionId);
      if (next.match.phase === 'results' || next.match.phase === 'lobby') input.clear();
      state = 'connected';
      presentation?.accept(next, expectedSession.id, performance.now());
      publish();
    } catch (cause) { fail(cause instanceof NetworkFailure ? cause.code : 'invalidRequest', 'The server sent an incompatible or invalid snapshot.'); }
  }
  function onMessage(raw: unknown) {
    try {
      const message = decodeMessage(raw);
      if (message.type === 'commandRejected') {
        if (message.commandType === 'resume' && resumePending) { fail(message.code === 'versionMismatch' ? 'versionMismatch' : 'roomExpired', 'This session could not be recovered. Return to room selection.'); return; }
        // An in-flight input can reach the server after chase ends, before its
        // next state patch reaches us. It is discarded, never acknowledged; this
        // expected phase race is not a failed lobby/rematch request.
        if (message.commandType === 'input' && message.code === 'wrongPhase') { input.clear(); presentation?.suspend(); return; }
        error = message.code === 'versionMismatch' ? 'versionMismatch' : 'invalidRequest';
        notice(`Server rejected ${message.commandType ?? 'the command'}: ${message.code}. No operation was acknowledged.`);
        if (message.commandType === 'input' || message.commandType === null) { input.clear(); presentation?.suspend(); }
        publish();
      } else if (!resumePending && message.event.id > eventWatermark) {
        const event = message.event;
        eventWatermark = event.id;
        const shoveBeforeSnapshot = event.type === 'shoveResolved' && event.tick > (snapshot?.match.tick ?? -1)
          && (event.attackerId === session?.id || event.targetId === session?.id);
        if (shoveBeforeSnapshot || event.type === 'matchEnded' || ('playerId' in event && event.playerId === session?.id
          && ['captureStarted', 'captureCancelled', 'captureResolved', 'mounted', 'dismounted', 'liftBoarded', 'liftExited', 'arrested'].includes(event.type))) presentation?.suspend();
        for (const listener of [...eventSubscribers]) listener(structuredClone(event));
      }
    } catch (cause) { fail(cause instanceof NetworkFailure ? cause.code : 'invalidRequest', 'The server sent an invalid message.'); }
  }
  async function admit(intent: Extract<UiIntent, { type: 'createRoom' | 'joinRoom' }>) {
    if (session || admissions >= 2) { error = 'invalidRequest'; notice('Leave the current room or wait for admission cleanup before retrying.'); publish(); return; }
    const attempt = ++generation;
    const result = intent.type === 'createRoom'
      ? parseCreateRoomOptions({ nickname: intent.nickname, mode: intent.mode, versions })
      : parseJoinRoomOptions({ nickname: intent.nickname, roomCode: intent.roomCode, versions });
    if (!result.ok) { clearRoom(); state = 'failed'; error = !parseNickname(intent.nickname).ok ? 'invalidNickname' : intent.type === 'joinRoom' ? 'invalidRoomCode' : 'invalidRequest'; publish(); return; }
    admissions++;
    state = 'connecting'; error = null; messages = []; clearRoom(); publish();
    try {
      const joined = await transport.admit(intent.type === 'createRoom' ? 'create' : 'join', result.value);
      if (disposed || attempt !== generation) { await joined.close(); return; }
      attach(joined, attempt);
    } catch (cause) {
      if (!disposed && attempt === generation) { fail(cause instanceof NetworkFailure ? cause.code : 'invalidRequest', 'Could not join the server. Check the room details or retry.'); }
    } finally { admissions--; }
  }
  function attach(joined: NetworkSession, attempt: number, resuming = false) {
    session = joined; resumePending = resuming;
    const current = () => !disposed && attempt === generation && session === joined;
    unbind.push(joined.onMessage((raw) => { if (current()) onMessage(raw); }));
    unbind.push(joined.onClose((code) => {
      if (!current()) return;
      if (code === CloseCode.CONSENTED) { endConnection(joined, 'This room has ended or recovery expired. Return to room selection.'); return; }
      if (code === CloseCode.SERVER_SHUTDOWN) { endConnection(joined, 'The server restarted. This in-memory match has ended. Return to room selection.'); return; }
      if (joined.recover) void recover(joined);
      else endConnection(joined, 'Connection lost. Rejoin a room to continue.');
    }));
    initialStateTimer = setTimeout(() => { if (current()) fail('roomExpired', resuming
      ? 'Recovery expired. This seat has been forfeited; return to room selection.' : 'The server did not provide an initial snapshot.'); },
      resuming ? Math.max(1, recoveryDeadline - performance.now()) : 10000);
    const stopSnapshots = joined.onSnapshot((raw) => { if (current()) onSnapshot(raw, joined); });
    if (!current()) { stopSnapshots(); return; }
    unbind.push(stopSnapshots);
    if (resuming) {
      try { joined.send({ type: 'resume', versions }); }
      catch { endConnection(joined, 'The session could not be recovered. Return to room selection.'); return; }
    }
    pump = setInterval(() => {
      if (!current() || state !== 'connected' || !snapshot || !['countdown', 'intro', 'chase'].includes(snapshot.match.phase)) return;
      try { const frame = input.next(performance.now(), tuning.timing.maxInputSendHz, tuning.network.heldInputTimeoutMs); if (frame) { joined.send({ type: 'input', frame }); presentation?.sent(frame, performance.now()); } }
      catch (cause) {
        if (cause instanceof InputAcknowledgementStall && joined.drop && joined.recover) {
          clearInterval(pump);
          joined.drop();
          return;
        }
        fail('invalidRequest', 'Input delivery stopped. Return to room selection.');
      }
    }, Math.ceil(1000 / tuning.timing.maxInputSendHz));
  }
  function endConnection(old: NetworkSession, message: string) {
    generation++; cancelRecovery(); detach(); session = undefined; clearRoom(); state = 'disconnected'; error = null;
    notice(message); publish(); void old.close().catch(() => {});
  }
  async function recover(old: NetworkSession) {
    if (!old.recover) { endConnection(old, 'Connection lost. Return to room selection.'); return; }
    const attempt = ++generation;
    recoveryController?.abort();
    const controller = new AbortController(); recoveryController = controller;
    if (!recoveryDeadline) recoveryDeadline = performance.now() + tuning.network.reconnectGraceMs;
    const deadline = recoveryDeadline;
    detach(); freshInputRequired = true; state = 'reconnecting'; error = null;
    publish();
    const deadlineTimer = setTimeout(() => controller.abort(), Math.max(1, deadline - performance.now()));
    const current = () => !disposed && attempt === generation;
    try {
      while (current() && !controller.signal.aborted) {
        try {
          const joined = await old.recover(versions, controller.signal);
          if (!current() || controller.signal.aborted) { await joined.close(); return; }
          if (joined.id !== old.id || joined.roomCode !== old.roomCode) { await joined.close(); throw new NetworkFailure('invalidRequest'); }
          attach(joined, attempt, true); return;
        } catch (cause) {
          if (cause instanceof NetworkFailure && cause.code === 'versionMismatch') { if (current()) fail('versionMismatch', 'The server version changed. Reload the game.'); return; }
          if (!current() || controller.signal.aborted) break;
          await new Promise<void>(resolve => {
            const done = () => { clearTimeout(timer); controller.signal.removeEventListener('abort', done); resolve(); };
            const timer = setTimeout(done, Math.min(500, Math.max(1, deadline - performance.now())));
            controller.signal.addEventListener('abort', done, { once: true });
          });
        }
      }
      if (current()) endConnection(old, 'Recovery expired or the server restarted. This match cannot be restored. Return to room selection.');
    } finally { clearTimeout(deadlineTimer); }
  }
  async function releaseSession() {
    const old = session, recovering = state === 'reconnecting';
    session = undefined;
    await Promise.allSettled([old?.close(), recovering ? old?.abandon?.() : undefined]);
  }
  async function leave() {
    const attempt = ++generation;
    cancelRecovery(); detach();
    await releaseSession();
    if (!disposed && attempt === generation) { clearRoom(); state = 'idle'; error = null; messages = []; publish(); }
  }
  const clearInput = () => { input.clear(); presentation?.suspend(); };
  const onBlur = clearInput;
  const onVisibility = () => { if (document.hidden) clearInput(); };
  if (typeof window !== 'undefined') window.addEventListener('blur', onBlur);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  const adapter: UiAdapter = {
    getView: view,
    subscribe(listener) { if (disposed) return () => {}; subscribers.add(listener); return () => subscribers.delete(listener); },
    dispatch(intent) {
      if (disposed) return;
      if (intent.type === 'createRoom' || intent.type === 'joinRoom') { void admit(intent); return; }
      if (intent.type === 'leaveRoom') { void leave(); return; }
      if (intent.type === 'changeSettings') {
        const s = intent.settings;
        settings = { quality: s.quality && QUALITY_PRESETS.includes(s.quality) ? s.quality : settings.quality,
          muted: typeof s.muted === 'boolean' ? s.muted : settings.muted, reducedEffects: typeof s.reducedEffects === 'boolean' ? s.reducedEffects : settings.reducedEffects,
          volume: typeof s.volume === 'number' && Number.isFinite(s.volume) ? Math.min(1, Math.max(0, s.volume)) : settings.volume };
        publish(); return;
      }
      if (!session || state !== 'connected') { error = 'invalidRequest'; notice('Connect before sending room commands.'); publish(); return; }
      error = null; publish();
      try { session.send(intent); } catch { fail('invalidRequest', 'The room command could not be sent.'); }
    },
  };
  return {
    ...adapter,
    /** Fresh authoritative snapshot; prediction never changes HUD/rules/source records. */
    getSnapshot: () => snapshot ? structuredClone(snapshot) : null,
    enablePresentation,
    samplePresentation: (now = performance.now()) => presentation?.sample(now, settings.reducedEffects) ?? null,
    suspendPresentation: () => presentation?.suspend(),
    presentationDiagnostics: () => presentation?.diagnostics() ?? null,
    subscribeEvents(listener: (event: GameEvent) => void) { if (disposed) return () => {}; eventSubscribers.add(listener); return () => eventSubscribers.delete(listener); },
    sampleInput(held: HeldControls, actions: readonly EdgeAction[] = []) {
      if (disposed || state !== 'connected' || !snapshot || !['countdown', 'intro', 'chase'].includes(snapshot.match.phase)) return false;
      if (freshInputRequired) {
        if (held.forwardHeld || held.brakeHeld || held.sprintHeld || held.interactHeld || actions.length) return false;
        freshInputRequired = false;
      }
      const now = performance.now();
      const accepted = input.sample(held, actions, now);
      if (accepted) presentation?.input(held, actions, now);
      if (!accepted) { presentation?.suspend(); notice('Input queue is full; wait for server acknowledgement.'); publish(); }
      return accepted;
    },
    clearInput,
    diagnostics: () => ({ ...input.diagnostics(), pendingAdmissions: admissions, listeners: subscribers.size + eventSubscribers.size, disposed }),
    async dispose() {
      if (disposed) return;
      disposed = true; generation++; cancelRecovery(); detach(); presentation?.dispose(); subscribers.clear(); eventSubscribers.clear();
      if (typeof window !== 'undefined') window.removeEventListener('blur', onBlur);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      const release = releaseSession(); clearRoom(); state = 'idle';
      await release;
    },
  };
}
export type NetworkAdapter = ReturnType<typeof createNetworkAdapter>;
