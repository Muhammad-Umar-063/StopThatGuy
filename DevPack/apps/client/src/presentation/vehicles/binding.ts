import type { AuthoritativeSnapshot, PlayerRecord } from '@stopthatguy/shared';

/** Both sides of the authoritative relationship must agree. Never attach from an intent/event. */
export function confirmedVehicleBinding(snapshot: AuthoritativeSnapshot, player: PlayerRecord) {
  if (player.connection === 'left' || player.vehicleId === null) return null;
  const vehicle = snapshot.vehicles.find(v => v.id === player.vehicleId);
  if (!vehicle) return null;
  if (player.locomotion === 'passenger') {
    const seat = player.seatIndex;
    return vehicle.type === 'lift' && seat !== null && Number.isInteger(seat) && seat >= 0
      && vehicle.passengerIds[seat] === player.id ? { vehicle, seatIndex: seat } : null;
  }
  return vehicle.type !== 'lift' && player.locomotion === vehicle.type && player.seatIndex === null
    && vehicle.ownerId === player.id ? { vehicle, seatIndex: null } : null;
}
