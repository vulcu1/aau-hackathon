import { roomStatus, fmt, freeUntilText } from '../sim/engine.js';
import { LIVE_ROOM } from './status.js';

// The door sign outside O.1.09. In board mode the table below is the XIAO's own
// (firmware/AskTheRoom/DoorSign.h, kDoorSigns); web/tests/door-sign.test.js compares
// every row and colour.
export const SIGN_TONES = {
  free: '#1d7a45',
  inUse: '#e2312a',
  booked: '#2b59c3',
  noShow: '#b45309',
  checking: '#5f5b54',
};

const sign = (tone, title, detail, hint) => ({ tone, title, detail, hint });

export const BOARD_DOOR_SIGNS = {
  'reserved/unknown': sign('checking', 'CHECKING', 'Booked: Group 7', 'Booking kept for now'),
  'grace/unknown': sign('checking', 'CHECKING', 'Booked: Group 7', 'Booking kept for now'),
  'confirmed/unknown': sign('checking', 'CHECKING', 'Booked: Group 7', 'Booking kept for now'),
  'released/unknown': sign('checking', 'CHECKING', 'Not booked', 'Claims paused'),
  'claimed/unknown': sign('checking', 'CHECKING', 'Booked: Lena', 'Booking kept for now'),
  'reserved/empty': sign('booked', 'RESERVED', 'Group 7', 'Not here yet'),
  'grace/empty': sign('noShow', 'NO-SHOW?', 'Group 7: check in now', 'Released soon if still empty'),
  'confirmed/empty': sign('booked', 'BOOKED', 'Group 7 confirmed', 'Booking confirmed'),
  'released/empty': sign('free', 'FREE', 'Booking released', 'Free to claim'),
  'claimed/empty': sign('booked', 'BOOKED', 'Lena: study session', 'Booking confirmed'),
  'reserved/occupied': sign('inUse', 'IN USE', 'Group 7 checked in', 'Booking confirmed'),
  'grace/occupied': sign('inUse', 'IN USE', 'Group 7 checked in', 'Booking confirmed'),
  'confirmed/occupied': sign('inUse', 'IN USE', 'Group 7 checked in', 'Booking confirmed'),
  'released/occupied': sign('inUse', 'OCCUPIED', 'Not booked', 'Someone is inside'),
  'claimed/occupied': sign('inUse', 'IN USE', 'Lena: study session', 'Booking confirmed'),
};

export function boardDoorSign(booking, occupancy) {
  return BOARD_DOOR_SIGNS[`${booking}/${occupancy}`] ?? sign('checking', 'CHECKING', 'Not booked', 'Claims paused');
}

// Same words and thresholds as noiseWord() on the XIAO.
export function noiseWord(level) {
  if (level == null || level < 0) return 'no reading';
  if (level < 30) return 'quiet';
  if (level < 60) return 'talking';
  return 'loud';
}

function boardSource(board, status) {
  if (board.relay) return status.live ? 'Live from the XIAO in Velxio' : 'XIAO paused';
  if (board.manual) return 'Last imported XIAO status';
  return status.snapshot ? 'Live from the XIAO' : 'XIAO offline';
}

function simulatedSign(state, status) {
  const booking = status.booking;
  const by = booking?.by;
  switch (status.kind) {
    case 'occupied':
      return by ? sign('inUse', 'IN USE', `${by} checked in`, 'Booking confirmed') :
        sign('inUse', 'OCCUPIED', 'Not booked', 'Someone is inside');
    case 'ghost':
      return sign('noShow', 'NO-SHOW?', `${by}: check in now`, `Released at ${fmt(status.releaseAt)} if still empty`);
    case 'booked':
      // A claim or an earlier check-in is a confirmed booking, as on the board.
      if (booking.status === 'checked_in' || booking.confirmedAt != null) {
        return sign('booked', 'BOOKED', booking.title === 'Study session' ? `${by}: study session` : `${by} confirmed`, 'Booking confirmed');
      }
      return sign('booked', 'RESERVED', by, 'Not here yet');
    case 'free':
      return sign('free', 'FREE', status.released ? 'Booking released' : `Free ${freeUntilText(state, status)}`, 'Claim it in Mira');
    default:
      return sign('checking', 'CHECKING', 'Not bookable', '');
  }
}

export function doorSign(state, roomId = LIVE_ROOM) {
  const status = roomStatus(state, roomId);
  if (status.board) {
    const source = boardSource(state.board, status);
    const level = status.live === false ? null : status.soundLevel;
    const noise = level == null ? 'Noise: no reading' : `Noise: ${noiseWord(level)} ${level}/100`;
    if (!status.snapshot) return { ...sign('checking', 'CHECKING', 'Waiting for the XIAO', 'Booking kept for now'), source, noise, level: null };
    return { ...boardDoorSign(status.snapshot.booking, status.snapshot.occupancy), source, noise, level };
  }
  const noise = status.vibe ? `Noise: ${status.vibe} (simulated)` : 'Noise: no reading';
  return { ...simulatedSign(state, status), source: 'Simulated', noise, level: null };
}
