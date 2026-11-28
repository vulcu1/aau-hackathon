export const LIVE_ROOM = 'O.1.09';

export function soundLabel(level) {
  if (level == null) return null;
  if (level < 30) return 'quiet';
  if (level < 60) return 'conversation level';
  return 'loud';
}

export function boardRoomStatus(snapshot, manual = false, relay = false, live = true) {
  const booking = snapshot?.booking;
  const occupancy = snapshot?.occupancy;
  const owner = booking === 'claimed' ? 'Lena' : booking && booking !== 'released' ? 'Group 7' : null;
  const soundLevel = snapshot?.soundLevel ?? null;
  const base = { board: true, manual, relay, live, snapshot, owner, soundLevel, vibe: soundLabel(soundLevel) };
  if (!snapshot || occupancy === 'unknown') return { ...base, kind: 'unknown' };
  if (occupancy === 'occupied') return { ...base, kind: 'occupied' };
  if (booking === 'released') return { ...base, kind: 'free' };
  if (booking === 'grace') return { ...base, kind: 'ghost' };
  return { ...base, kind: 'booked' };
}

export function explainBoardRoom(status) {
  const { snapshot, owner } = status;
  if (!snapshot) return ['Waiting for a current reading from the XIAO. Claims are paused.'];
  const inputMessages = {
    camera: 'Occupancy comes from the XIAO camera input.',
    replay: 'The XIAO derives occupancy from prerecorded camera frames.',
    serial: 'The XIAO is using simulated occupancy.',
  };
  const lines = status.relay
    ? [status.live ? 'Following the XIAO in Velxio live. Mira mirrors the board’s Serial output.' :
      'Mira cannot see the XIAO’s live output in Velxio. This is the last known state.', inputMessages[snapshot.input]]
    : status.manual
    ? ['Imported from Velxio Serial. Send q and import the latest status to refresh.', inputMessages[snapshot.input]]
    : [inputMessages[snapshot.input]];
  if (snapshot.occupancy === 'unknown') {
    lines.push('Occupancy is uncertain. Claims are paused.');
    if (owner) lines.push(status.relay && !status.live ? `Last known booking: ${owner}.` : `${owner} keeps the booking.`);
  } else if (snapshot.booking === 'claimed') {
    lines.push('The XIAO confirmed Lena’s study session.');
  } else if (snapshot.booking === 'confirmed') {
    lines.push('Group 7’s reservation is confirmed.');
  } else if (snapshot.occupancy === 'occupied') {
    lines.push('Someone is in the room. Claims are unavailable while it is occupied.');
  } else if (snapshot.booking === 'grace') {
    lines.push('The room is empty and reserved for Group 7. The board printed a reminder and started its five-second grace period.');
  } else if (snapshot.booking === 'released') {
    lines.push(status.relay
      ? 'The room is empty and the reservation was released. The XIAO runs the claim: the automatic replay claims for Lena, or send c in Velxio Serial.'
      : status.manual
      ? 'The snapshot shows an empty, released room. Send cq in Velxio Serial to attempt a claim and read the result.'
      : 'The room is empty and the reservation was released. Lena can claim it now.');
  } else {
    lines.push('The room is empty and reserved for Group 7. The board starts a grace period after ten demo seconds of continuous empty readings.');
  }
  return lines;
}

export function canOfferClaim(state, status) {
  return status.kind === 'free' && (!status.board || (!status.manual && state.user === 'lena' && !state.board.claimPending));
}
