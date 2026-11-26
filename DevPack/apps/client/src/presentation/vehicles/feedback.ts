import type { EdgeAction, InteractOption, PlayerRecord, ServerSnapshot, UiViewModel, VehicleRecord } from '@stopthatguy/shared';
import { confirmedVehicleBinding } from './binding.js';

export interface TransportFeedback {
  state: 'unavailable' | 'ready' | 'pending' | 'exchanging' | 'confirmed' | 'notConfirmed' | 'competing' | 'cancelled' | 'reconnecting';
  title: string;
  detail: string;
  hint: string;
  progress: number | null;
  announcement: string;
  announcementKey: string;
  busy: boolean;
}
type Attempt = { id: number; option: InteractOption | null; target: string | null; previousVehicle: string | null; tick: number; messageId: string | null };
type Outcome = Pick<TransportFeedback, 'state' | 'title' | 'detail'> & { untilTick: number; key: number; target: string | null };
const name = (vehicle: VehicleRecord | undefined) => vehicle?.type === 'scooter' ? 'scooter' : vehicle?.type === 'lift' ? 'lift' : 'bicycle';
const target = (option: InteractOption | null) => option && ('vehicleId' in option ? option.vehicleId : option.interactableId);
const interact = (snapshot: ServerSnapshot, id: string) => snapshot.chaseCues?.find(c => c.playerId === id)?.legalActions.interact ?? null;
const ready = (option: InteractOption, vehicle: VehicleRecord | undefined): [string, string, string] => {
  switch (option.kind) {
    case 'borrow': return [`Borrow a ${name(vehicle)}`, 'Ask the owner, then stay close during the exchange.', 'Borrow'];
    case 'mount': return [`Mount ${name(vehicle)}`, 'This transport is available to request.', 'Mount'];
    case 'dismount': return ['Dismount', 'A safe landing is available now.', 'Dismount'];
    case 'boardLift': return ['Board lift', 'A passenger seat is available at this stop.', 'Board lift'];
    case 'exitLift': return ['Exit lift', 'A safe exit is available at this stop.', 'Exit lift'];
    case 'theft': return ['Shop interaction', 'Follow the contextual action. Taking a shop vehicle is not borrowing.', 'Interact'];
  }
};

/** Read-only outcomes. Owns neither action IDs, commands, ownership nor animation clocks. */
export class TransportFeedbackController {
  private attempt: Attempt | null = null;
  private outcome: Outcome | null = null;
  private epoch = '';
  private serial = 0;
  private highestAction = 0;
  private snapshot: ServerSnapshot | null = null;
  private player: PlayerRecord | undefined;
  private view: UiViewModel | null = null;
  private disposed = false;
  private current: TransportFeedback = this.empty();
  private empty(): TransportFeedback { return { state: 'unavailable', title: 'Transport', detail: 'Get close to a bicycle or a lift stop.', hint: '', progress: null, announcement: '', announcementKey: '', busy: false }; }
  update(snapshot: ServerSnapshot | null, view: UiViewModel): TransportFeedback {
    if (this.disposed) return this.empty();
    const id = view.localPlayer?.id;
    const epoch = snapshot && id ? JSON.stringify([snapshot.match.roomCode, snapshot.match.seed, snapshot.match.chaseStartTick, id]) : '';
    if (epoch !== this.epoch || view.phase !== 'chase') { this.attempt = null; this.outcome = null; this.epoch = epoch; }
    this.snapshot = snapshot; this.player = snapshot?.players.find(p => p.id === id); this.view = view;
    const player = this.player;
    if (view.connection.state !== 'connected' || !snapshot || !player || player.connection !== 'connected'
      || player.participation !== 'active' || view.phase !== 'chase' || view.localPlayer?.stunned) {
      this.attempt = null; this.outcome = null;
      this.current = view.connection.state === 'reconnecting'
        ? { ...this.empty(), state: 'reconnecting', title: 'Reconnecting…', detail: 'Your player remains in the chase. Controls are paused.', announcement: 'Reconnecting. Your player remains in the chase. Controls are paused.', announcementKey: 'reconnecting' }
        : { ...this.empty(), detail: view.localPlayer?.stunned ? 'Wait until the stun ends.' : 'Transport actions are unavailable now.' };
      return this.get();
    }
    const binding = confirmedVehicleBinding(snapshot, player), a = this.attempt;
    if (binding && this.outcome?.state === 'cancelled') this.outcome = null;
    const borrowing = snapshot.interactables.find(i => i.type === 'borrowPoint' && i.state === 'inProgress' && i.actorId === player.id);
    if (a) {
      if (view.connection.error && (view.messages.at(-1)?.id ?? null) !== a.messageId) {
        this.finish('notConfirmed', 'Transport request not confirmed', 'Check the connection message, then try again when the prompt is available.', snapshot.match.tick);
      } else if (binding && binding.vehicle.id !== a.previousVehicle) {
        this.finish('confirmed', binding.vehicle.type === 'lift' ? 'On board the lift' : a.option?.kind === 'borrow' && binding.vehicle.id === a.target && snapshot.interactables.some(i => i.id === a.target && i.state === 'used') ? `Borrowed ${name(binding.vehicle)}` : `Mounted ${name(binding.vehicle)}`,
          binding.vehicle.type === 'lift' ? 'You are a passenger. Exit at a safe stop; the driver steers.' : 'Use the road controls to ride. Brake before dismounting.', snapshot.match.tick);
      } else if (a.previousVehicle && player.vehicleId === null && player.locomotion === 'onFoot' && player.lastProcessedActionId >= a.id) {
        this.finish('confirmed', a.option?.kind === 'exitLift' ? 'Left the lift' : 'Back on foot', 'Your transport is released. Continue the chase on foot.', snapshot.match.tick);
      } else if (!borrowing && player.lastProcessedActionId >= a.id) {
        const v = snapshot.vehicles.find(v => v.id === a.target), claim = snapshot.interactables.find(i => i.id === a.target);
        if (v?.ownerId && v.ownerId !== player.id || claim?.state === 'inProgress' && claim.actorId !== player.id) {
          this.finish('competing', 'Another player has this transport', 'No transport change confirmed for you. Find another vehicle or wait until it is free.', snapshot.match.tick, a.target);
        } else if (v?.type === 'lift' && !v.passengerIds.includes(null)) {
          this.finish('competing', 'The lift is full', 'No seat confirmed for you. Wait for a free seat at a safe stop.', snapshot.match.tick, a.target);
        } else this.finish('notConfirmed', 'No transport change confirmed', player.vehicleId ? 'You are still riding. Wait for a safe exit prompt before trying again.' : 'You are still on foot. Move closer, slow down and try again when the prompt is available.', snapshot.match.tick);
      }
    }
    if (this.outcome && snapshot.match.tick > this.outcome.untilTick) this.outcome = null;
    const option = interact(snapshot, player.id), selected = snapshot.vehicles.find(v => v.id === target(option));
    // These are current-state facts, even if the local player is now out of range.
    if (this.outcome?.state === 'competing') {
      const vehicle = snapshot.vehicles.find(v => v.id === this.outcome?.target);
      const claim = snapshot.interactables.find(i => i.id === this.outcome?.target);
      const occupied = vehicle?.ownerId && vehicle.ownerId !== player.id
        || claim?.state === 'inProgress' && claim.actorId !== player.id
        || vehicle?.type === 'lift' && !vehicle.passengerIds.includes(null);
      if (!occupied || option && ['mount', 'borrow', 'boardLift'].includes(option.kind)) this.outcome = null;
    }
    const base = this.empty();
    if (option) { const [title, detail, hint] = ready(option, selected); Object.assign(base, { state: 'ready', title, detail, hint, announcement: `${title}. ${detail}`, announcementKey: `ready:${option.kind}:${target(option)}` }); }
    else if (binding) Object.assign(base, { title: binding.vehicle.type === 'lift' ? 'Riding the lift' : `Riding ${name(binding.vehicle)}`, detail: binding.vehicle.type === 'lift' ? 'Stay seated. Exit at a safe stop when the prompt appears.' : 'Dismount unavailable here. Slow down and look for a clear landing.' });
    else if (!snapshot.chaseCues) base.detail = 'Waiting for transport availability.';
    if (this.outcome) Object.assign(base, this.outcome, { announcement: `${this.outcome.title}. ${this.outcome.detail}`, announcementKey: `outcome:${this.outcome.key}` });
    if (this.attempt) Object.assign(base, { state: 'pending', title: 'Request sent…', detail: 'Waiting for confirmation. Your current position and seat have not changed.', hint: '', busy: true, announcement: 'Transport request sent. Waiting for confirmation.', announcementKey: `pending:${this.attempt.id}` });
    if (borrowing) Object.assign(base, { state: 'exchanging', title: 'Speaking with the owner…', detail: 'Stay close and slow down. Borrowing is agreed only when the exchange completes.', hint: '', progress: Math.max(0, Math.min(1, borrowing.progress)), busy: true,
      announcement: 'Speaking with the owner. Stay close until the exchange completes.', announcementKey: `borrow:${borrowing.id}` });
    this.current = base; return this.get();
  }
  /** Called only for intents accepted by the normal shared input queue, never from a DOM click directly. */
  submitted(actions: readonly EdgeAction[]): void {
    const s = this.snapshot, p = this.player, v = this.view;
    if (this.disposed || !s || !p || !v || v.connection.state !== 'connected' || v.phase !== 'chase') return;
    const edge = actions.find(a => a.kind === 'interact' && a.id > this.highestAction);
    if (!edge) return; this.highestAction = edge.id;
    const option = interact(s, p.id); if (option?.kind === 'theft') return;
    this.attempt = { id: edge.id, option: option && { ...option }, target: target(option), previousVehicle: p.vehicleId, tick: s.match.tick, messageId: v.messages.at(-1)?.id ?? null };
    this.outcome = null; this.update(s, v);
  }
  /** Clears local intent only. A request already delivered to the server can still complete. */
  cancel(): void {
    if (this.attempt || this.current.state === 'exchanging') this.outcome = { state: 'cancelled', title: 'Local action cleared', detail: 'A request already sent may still complete. Check your transport when you resume.', untilTick: (this.snapshot?.match.tick ?? 0) + 120, key: ++this.serial, target: null };
    this.attempt = null;
    if (this.snapshot && this.view) this.update(this.snapshot, this.view);
  }
  get(): TransportFeedback { return { ...this.current }; }
  reset(): void { this.attempt = null; this.outcome = null; this.epoch = ''; this.snapshot = null; this.player = undefined; this.view = null; this.current = this.empty(); }
  dispose(): void { this.reset(); this.disposed = true; }
  inspect() { return { pendingAction: this.attempt?.id ?? null, highestAction: this.highestAction, disposed: this.disposed, ...this.get() }; }
  private finish(state: Outcome['state'], title: string, detail: string, tick: number, target: string | null = null) { this.outcome = { state, title, detail, untilTick: tick + 120, key: ++this.serial, target }; this.attempt = null; }
}
