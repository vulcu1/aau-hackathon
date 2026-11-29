import { roomStatus, fmt, freeUntilText } from '../sim/engine.js';
import { LIVE_ROOM } from './status.js';

// The door sign outside O.1.09. In board mode the wording matches the XIAO's own
// screen (firmware/AskTheRoom/DoorSign.h); web/tests/door-sign.test.js checks it.
export const SIGN_TONES = {
  free: '#1d7a45',
  inUse: '#e2312a',
  booked: '#2b59c3',
  noShow: '#d97706',
  checking: '#5f5b54',
};

const sign = (tone, title, detail, hint) => ({ tone, title, detail, hint });

export function boardDoorSign(booking, occupancy) {
  if (occupancy !== 'empty' && occupancy !== 'occupied') {
    const detail = booking === 'claimed' ? 'Booked: Lena' : booking === 'released' ? 'Not booked' : 'Booked: Group 7';
    return sign('checking', 'CHECKING', detail, 'Booking kept for now');
  }
  if (occupancy === 'occupied') {
    if (booking === 'claimed') return sign('inUse', 'IN USE', 'Lena: study session', 'Booking confirmed');
    if (booking === 'released') return sign('inUse', 'OCCUPIED', 'Not booked', 'Someone is inside');
    return sign('inUse', 'IN USE', 'Group 7 checked in', 'Booking confirmed');
  }
  switch (booking) {
    case 'reserved': return sign('booked', 'RESERVED', 'Group 7', 'Not here yet');
    case 'grace': return sign('noShow', 'NO-SHOW?', 'Group 7: check in now', 'Released soon if still empty');
    case 'released': return sign('free', 'FREE', 'Released: nobody came', 'Claim it in Mira');
    case 'claimed': return sign('booked', 'BOOKED', 'Lena: study session', 'Arriving soon');
    case 'confirmed': return sign('booked', 'BOOKED', 'Group 7 confirmed', 'Arriving soon');
    default: return sign('checking', 'CHECKING', 'Not booked', 'Booking kept for now');
  }
}

function boardSource(board, status) {
  if (board.relay) return status.live ? 'Live from the XIAO in Velxio' : 'XIAO paused';
  if (board.manual) return 'Last imported XIAO status';
  return status.snapshot ? 'Live from the XIAO' : 'XIAO offline';
}

export function doorSign(state, roomId = LIVE_ROOM) {
  const status = roomStatus(state, roomId);
  if (status.board) {
    const source = boardSource(state.board, status);
    if (!status.snapshot) return { ...sign('checking', 'CHECKING', 'Waiting for the XIAO', 'Booking kept for now'), source };
    return { ...boardDoorSign(status.snapshot.booking, status.snapshot.occupancy), source };
  }
  const source = 'Simulated';
  const by = status.booking?.by;
  switch (status.kind) {
    case 'occupied':
      return { ...(by ? sign('inUse', 'IN USE', `${by} checked in`, 'Booking confirmed') :
        sign('inUse', 'OCCUPIED', 'Not booked', 'Someone is inside')), source };
    case 'ghost':
      return { ...sign('noShow', 'NO-SHOW?', `${by}: check in now`, `Released at ${fmt(status.releaseAt)} if still empty`), source };
    case 'booked':
      return { ...sign('booked', 'RESERVED', by, 'Not here yet'), source };
    case 'free':
      return { ...sign('free', 'FREE', status.released ? 'Released: nobody came' : `Free ${freeUntilText(state, status)}`, 'Claim it in Mira'), source };
    default:
      return { ...sign('checking', 'CHECKING', 'Not bookable', ''), source };
  }
}
