const BOOKINGS = {
  'RESERVED (GROUP 7)': 'reserved',
  'GRACE PERIOD (GROUP 7)': 'grace',
  'CONFIRMED (GROUP 7)': 'confirmed',
  RELEASED: 'released',
  'CLAIMED (LENA)': 'claimed',
};

const INPUTS = { SERIAL: 'serial', CAMERA: 'camera', REPLAY: 'replay', PRERECORDED_JPEG: 'replay' };
const STATUS_LINE = /^[ \t]*Nexus O\.1\.09\s*\|\s*([^|\r\n]+)\s*\|\s*occupancy=(EMPTY|OCCUPIED|UNKNOWN)\s*\|\s*input=(SERIAL|CAMERA|REPLAY|PRERECORDED_JPEG)[ \t]*$/gim;

export function parseSerialSnapshot(log) {
  const match = Array.from(log.matchAll(STATUS_LINE)).at(-1);
  if (!match) return null;
  const key = match[1].trim().toUpperCase();
  if (!Object.hasOwn(BOOKINGS, key)) return null;
  return {
    booking: BOOKINGS[key],
    occupancy: match[2].toLowerCase(),
    input: INPUTS[match[3].toUpperCase()],
    soundLevel: null,
  };
}
