const BOOKINGS = {
  'RESERVED (GROUP 7)': 'reserved',
  'GRACE PERIOD (GROUP 7)': 'grace',
  'CONFIRMED (GROUP 7)': 'confirmed',
  RELEASED: 'released',
  'CLAIMED (LENA)': 'claimed',
};

const INPUTS = { SERIAL: 'serial', CAMERA: 'camera', REPLAY: 'replay', PRERECORDED_JPEG: 'replay' };
const STATUS_LINE = /^[ \t]*Nexus O\.1\.09\s*\|\s*([^|\r\n]+)\s*\|\s*occupancy=(EMPTY|OCCUPIED|UNKNOWN)\s*\|\s*input=(SERIAL|CAMERA|REPLAY|PRERECORDED_JPEG)[ \t]*$/gim;

// Firmware Serial lines that change O.1.09's state, in the order the XIAO prints them.
// web/tests/serial-session.test.js checks that each line still exists in the firmware.
export const SESSION_EVENTS = [
  [/^Serial scenario started\. /, () => ({ booking: 'reserved', occupancy: 'unknown', input: 'serial', soundLevel: null })],
  [/^Reset\. O\.1\.09 is reserved for Group 7\.$/, () => ({ booking: 'reserved' })],
  [/^O\.1\.09 occupancy=(EMPTY|OCCUPIED|UNKNOWN)$/, (m) => ({ occupancy: m[1].toLowerCase() })],
  [/^Possible no-show\. Reminder to Group 7\./, () => ({ booking: 'grace' })],
  [/^O\.1\.09 is occupied\. Group 7 keeps the booking\.$/, () => ({ booking: 'confirmed' })],
  [/^Occupancy is unknown\. Grace cancelled\. Group 7 keeps the reservation\.$/, () => ({ booking: 'reserved' })],
  [/^O\.1\.09 released after an empty grace period\./, () => ({ booking: 'released' })],
  [/^Claim confirmed( through Mira)?\. O\.1\.09 is booked for Lena/, () => ({ booking: 'claimed' })],
  [/^Group 7 confirmed O\.1\.09\.$/, () => ({ booking: 'confirmed' })],
  [/^Group 7 released O\.1\.09\./, () => ({ booking: 'released' })],
  [/^Serial input selected\./, () => ({ input: 'serial' })],
  [/^Camera input selected\./, () => ({ input: 'camera' })],
  [/^Prerecorded (empty scene selected|arrival started)\.$/, () => ({ input: 'replay' })],
  [/^O\.1\.09 quiet meter=(\d{1,3})\/100$/, (m) => ({ soundLevel: Math.min(100, Number(m[1])) })],
  [/^(Quiet meter off\.|O\.1\.09 quiet meter unavailable\.|Quiet meter could not initialize the PDM microphone\.)$/, () => ({ soundLevel: null })],
];

const STATUS = /^Nexus O\.1\.09\s*\|\s*([^|]+?)\s*\|\s*occupancy=(EMPTY|OCCUPIED|UNKNOWN)\s*\|\s*input=(SERIAL|CAMERA|REPLAY|PRERECORDED_JPEG)$/i;

// Follows a live Serial log from the XIAO: replays its events in order and returns
// O.1.09's current booking, occupancy, input and sound level, or null before the
// first line that sets the booking.
export function parseSerialSession(log) {
  if (typeof log !== 'string') return null;
  let state = { booking: null, occupancy: 'unknown', input: 'serial', soundLevel: null };
  for (const raw of log.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const status = line.match(STATUS);
    if (status) {
      const key = status[1].trim().toUpperCase();
      if (Object.hasOwn(BOOKINGS, key)) {
        state = { ...state, booking: BOOKINGS[key], occupancy: status[2].toLowerCase(), input: INPUTS[status[3].toUpperCase()] };
      }
      continue;
    }
    for (const [pattern, change] of SESSION_EVENTS) {
      const match = line.match(pattern);
      if (match) {
        state = { ...state, ...change(match) };
        break;
      }
    }
  }
  return state.booking ? state : null;
}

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
