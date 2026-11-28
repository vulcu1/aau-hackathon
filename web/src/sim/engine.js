import roomsData from '../data/rooms.json';
import { GEOMETRY, estimateSeats } from '../data/geometry.js';
import { LIVE_ROOM, boardRoomStatus, explainBoardRoom } from '../board/status.js';
import { foundDetails } from './lostItems.js';

export const GHOST_AFTER_MIN = 10; // booked + nobody there for this long -> probable ghost booking
export const GRACE_MIN = 5; // after the warning, the booker has this long to reply
const MIN = 60_000;

export const USERS = {
  lena: { id: 'lena', name: 'Lena', role: 'Student' },
  group7: { id: 'group7', name: 'Group 7', role: 'Booker' },
};

export const ROOMS = roomsData.floors.flatMap((f) =>
  f.rooms.map((r) => ({
    ...r,
    floor: f.floor,
    name: GEOMETRY[r.id]?.name || null,
    seats: r.bookable ? estimateSeats(r.id) : null,
  }))
);
export const ROOM_BY_ID = Object.fromEntries(ROOMS.map((r) => [r.id, r]));

export function roomTitle(id) {
  const r = ROOM_BY_ID[id];
  if (!r) return id;
  const code = r.label ? r.label.replace(/ \(.*\)$/, '') : null;
  if (code && r.name) return `${code} · ${r.name}`;
  return code || r.name || id;
}

export function roomCode(id) {
  const r = ROOM_BY_ID[id];
  if (!r) return id;
  return r.label ? r.label.replace(/ \(.*\)$/, '') : r.name || id;
}

export const fmt = (t) =>
  new Date(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit', hour12: false });

const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;
const ev = (t, roomId, text, kind = 'info') => ({ id: `${t}-${roomId}-${Math.random().toString(36).slice(2, 7)}`, t, roomId, text, kind });

// ---------- Queries ----------

const ACTIVE = (b) => !['released', 'cancelled', 'ended'].includes(b.status);

export function currentBooking(state, roomId) {
  return state.bookings.find((b) => b.roomId === roomId && ACTIVE(b) && b.start <= state.now && state.now < b.end) || null;
}

export function nextBooking(state, roomId) {
  return (
    state.bookings
      .filter((b) => b.roomId === roomId && ACTIVE(b) && b.start > state.now)
      .sort((a, b) => a.start - b.start)[0] || null
  );
}

function lastReleased(state, roomId) {
  return (
    state.bookings
      .filter((b) => b.roomId === roomId && b.status === 'released' && b.end > state.now)
      .sort((a, b) => b.releasedAt - a.releasedAt)[0] || null
  );
}

export function emptyMinutes(state, b) {
  const s = state.sensors[b.roomId];
  const since = Math.max(b.start, s?.lastSeen ?? 0, b.confirmedAt ?? 0);
  return Math.max(0, Math.floor((state.now - since) / MIN));
}

export function vibe(noise) {
  if (noise == null) return null;
  if (noise < 42) return 'quiet';
  if (noise < 55) return 'calm';
  if (noise < 65) return 'lively';
  return 'loud';
}

// kind: free | booked (waiting for people) | ghost (probable ghost booking) | occupied | open | none
export function roomStatus(state, roomId) {
  if (state.board && roomId === LIVE_ROOM) return boardRoomStatus(state.board.snapshot, state.board.manual, state.board.relay);
  const r = ROOM_BY_ID[roomId];
  const s = state.sensors[roomId];
  if (!r) return { kind: 'none' };
  if (r.use === 'open_area') return { kind: 'open', count: s?.count ?? 0, noise: s?.noise, vibe: vibe(s?.noise) };
  if (!r.bookable) return { kind: 'none' };

  const b = currentBooking(state, roomId);
  const next = nextBooking(state, roomId);
  const base = { booking: b, next, count: s?.count ?? 0, noise: s?.noise, vibe: vibe(s?.noise) };

  if (s?.present) return { ...base, kind: 'occupied' };
  if (b?.status === 'warned') {
    const releaseAt = b.warnedAt + GRACE_MIN * MIN;
    return { ...base, kind: 'ghost', emptyMin: emptyMinutes(state, b), releaseAt };
  }
  if (b) return { ...base, kind: 'booked', emptyMin: emptyMinutes(state, b) };
  return { ...base, kind: 'free', released: lastReleased(state, roomId) };
}

export function quietStudyStatus(state, roomId) {
  const room = ROOM_BY_ID[roomId];
  if (!room?.bookable) return null;
  const status = roomStatus(state, roomId);
  const owner = status.board
    ? ['confirmed', 'claimed'].includes(status.snapshot?.booking) ? status.owner : null
    : status.booking?.status === 'checked_in' ? status.booking.by : null;
  if (status.kind !== 'occupied' || !owner) return null;
  const bookingId = status.board ? `board-${state.board.session}-${owner}` : status.booking.id;
  const share = state.quietShares?.[roomId];
  const currentShare = share?.bookingId === bookingId ? share : null;
  const host = owner === USERS[state.user].name;
  const spareSeat = status.board || (room.seats != null && status.count > 0 && status.count < room.seats);
  const quiet = status.vibe === 'quiet';
  return {
    bookingId, owner, host, share: currentShare, quiet, spareSeat,
    canJoin: !host && quiet && spareSeat && currentShare != null && currentShare.guest == null,
  };
}

// Plain-language explanation of why a room has its status.
export function explain(state, roomId) {
  const st = roomStatus(state, roomId);
  if (st.board) return explainBoardRoom(st);
  const s = state.sensors[roomId];
  const out = [];
  const until = st.next ? `until ${fmt(st.next.start)}` : 'for the rest of the day';

  switch (st.kind) {
    case 'occupied':
      out.push(`Simulated occupancy: ${people(st.count)} in the room.`);
      if (st.booking) out.push(`Booked by ${st.booking.by} until ${fmt(st.booking.end)}. Checked in automatically when people arrived.`);
      else out.push('Not booked: someone is using it as a walk-in.');
      break;
    case 'ghost':
      out.push(`Booked by ${st.booking.by}, ${fmt(st.booking.start)}–${fmt(st.booking.end)}.`);
      out.push(`Nobody has been here for ${st.emptyMin} min${s?.lastSeen ? ` (last presence ${fmt(s.lastSeen)})` : ''}.`);
      out.push(`${st.booking.by} was asked "Are you still coming?" at ${fmt(st.booking.warnedAt)}.`);
      out.push(`If there's no reply, the room is released at ${fmt(st.releaseAt)}.`);
      break;
    case 'booked':
      out.push(`Booked by ${st.booking.by}, ${fmt(st.booking.start)}–${fmt(st.booking.end)}.`);
      out.push(`Nobody here yet (${st.emptyMin} min). If it stays empty for ${GHOST_AFTER_MIN} min, ${st.booking.by} gets a reminder.`);
      break;
    case 'free':
      out.push(`Nobody here and no booking ${until}.`);
      if (st.released) out.push(`It was booked by ${st.released.by}, but released at ${fmt(st.released.releasedAt)} because nobody came.`);
      break;
    case 'open':
      out.push(`Open area: ${people(st.count)} here, noise around ${st.noise} dB (${st.vibe}).`);
      break;
    default:
      out.push('Not bookable: shown on the map for orientation only.');
  }
  return out;
}

// ---------- Rules (run on every tick) ----------

function applyRules(state) {
  const now = state.now;
  const events = [];
  const sensors = { ...state.sensors };
  for (const id of Object.keys(sensors)) {
    if (sensors[id].present) sensors[id] = { ...sensors[id], lastSeen: now };
  }
  const draft = { ...state, sensors };

  const bookings = state.bookings.map((b) => {
    if (!ACTIVE(b) || (state.board && b.roomId === LIVE_ROOM)) return b;
    if (now >= b.end) {
      events.push(ev(now, b.roomId, `${b.by}'s booking ended.`));
      return { ...b, status: 'ended' };
    }
    if (now < b.start) return b;

    const s = sensors[b.roomId];
    if (s?.present) {
      if (b.status !== 'checked_in') {
        events.push(ev(now, b.roomId, `Automatic check-in: ${people(s.count)} detected. ${b.by}'s booking is confirmed.`, 'good'));
        return { ...b, status: 'checked_in', checkedInAt: now };
      }
      return b;
    }

    if (b.status === 'warned') {
      if (now - b.warnedAt >= GRACE_MIN * MIN) {
        events.push(ev(now, b.roomId, `No reply from ${b.by} within ${GRACE_MIN} min. Room released: anyone can claim it now.`, 'good'));
        return { ...b, status: 'released', releasedAt: now };
      }
      return b;
    }

    if (emptyMinutes(draft, b) >= GHOST_AFTER_MIN) {
      const text =
        b.status === 'checked_in'
          ? `Everyone left ${GHOST_AFTER_MIN} min ago, but the booking runs until ${fmt(b.end)}. Asked ${b.by}: "Are you coming back?"`
          : `Booked, but nobody here for ${GHOST_AFTER_MIN} min. Probable ghost booking. Asked ${b.by}: "Are you still coming?"`;
      events.push(ev(now, b.roomId, text, 'warn'));
      return { ...b, status: 'warned', warnedAt: now };
    }
    return b;
  });

  return { ...state, sensors, bookings, events: events.length ? [...events, ...state.events] : state.events };
}

function jitterNoise(sensors) {
  const out = {};
  for (const [id, s] of Object.entries(sensors)) {
    const target = s.present || s.count > 0 ? s.baseNoise ?? 50 : 31;
    const n = Math.round(target + (Math.random() - 0.5) * 4);
    out[id] = { ...s, noise: n };
  }
  return out;
}

// ---------- Reducer ----------

// The demo day ends at 23:59. The clock stops there instead of rolling into tomorrow.
export function endOfDay(t) {
  const d = new Date(t);
  d.setHours(23, 59, 0, 0);
  return d.getTime();
}

// The room panel hides the message once the room's status moves on (see RoomPanel).
function withClaimFeedback(state, roomId, text, ok, chat) {
  return {
    ...state,
    claimFeedback: { roomId, text, ok, kind: roomStatus(state, roomId).kind },
    messages: chat ? [...state.messages, { from: 'assistant', text }] : state.messages,
  };
}

function lastBooker(state, roomId) {
  if (state.board && roomId === LIVE_ROOM) {
    const booking = state.board.snapshot?.booking;
    return booking === 'claimed' ? USERS.lena.name : booking ? USERS.group7.name : null;
  }
  return state.bookings.filter((b) => b.roomId === roomId && b.start <= state.now && b.status !== 'cancelled')
    .sort((a, b) => b.start - a.start).at(0)?.by;
}

export function reducer(state, action) {
  switch (action.type) {
    case 'TICK': {
      if (!state.running) return state;
      const end = endOfDay(state.now);
      const now = Math.min(state.now + action.realMs * state.speed, end);
      return applyRules({ ...state, now, running: now < end, sensors: jitterNoise(state.sensors) });
    }
    case 'JUMP': {
      const end = endOfDay(state.now);
      const now = Math.min(state.now + action.minutes * MIN, end);
      return applyRules({ ...state, now, running: state.running && now < end });
    }
    case 'SET_RUNNING':
      return { ...state, running: action.running };
    case 'SET_SPEED':
      return { ...state, speed: action.speed };
    case 'SET_USER':
      return { ...state, user: action.user };

    case 'SET_PRESENCE': {
      if (state.board && action.roomId === LIVE_ROOM) return state;
      const s = state.sensors[action.roomId] || {};
      const count = action.present ? action.count ?? Math.max(1, s.count || 2) : 0;
      const sensors = {
        ...state.sensors,
        [action.roomId]: {
          ...s,
          present: action.present,
          count,
          baseNoise: action.present ? 48 : 31,
          noise: action.present ? 48 : 31,
          lastSeen: action.present ? state.now : s.lastSeen ?? state.now,
        },
      };
      const text = action.present ? `Sensor: ${people(count)} entered.` : 'Sensor: everyone left. Room is empty.';
      const quietShares = { ...state.quietShares };
      if (!action.present) delete quietShares[action.roomId];
      return applyRules({ ...state, sensors, quietShares, events: [ev(state.now, action.roomId, text, 'sensor'), ...state.events] });
    }

    case 'SET_SIMULATED_QUIET': {
      if (state.board && action.roomId === LIVE_ROOM) return state;
      const sensor = state.sensors[action.roomId];
      if (!sensor?.present) return state;
      const level = action.quiet ? 35 : 48;
      return { ...state, sensors: { ...state.sensors, [action.roomId]: { ...sensor, baseNoise: level, noise: level } } };
    }

    case 'QUIET_STUDY': {
      const { roomId } = action;
      const study = quietStudyStatus(state, roomId);
      if (!study || study.bookingId !== action.bookingId) return state;
      const quietShares = { ...state.quietShares };
      switch (action.change) {
        case 'open':
          if (!study.host || study.share || !study.quiet || !study.spareSeat) return state;
          quietShares[roomId] = { bookingId: study.bookingId, guest: null };
          break;
        case 'join':
          if (!study.canJoin) return state;
          quietShares[roomId] = { ...study.share, guest: state.user };
          break;
        case 'leave':
          if (study.share?.guest !== state.user) return state;
          quietShares[roomId] = { ...study.share, guest: null };
          break;
        case 'close':
          if (!study.host || !study.share) return state;
          delete quietShares[roomId];
          break;
        default:
          return state;
      }
      return { ...state, quietShares };
    }

    case 'BOOK': {
      if (roomStatus(state, action.roomId).kind !== 'free' || (state.board && action.roomId === LIVE_ROOM)) {
        return withClaimFeedback(state, action.roomId, `${roomCode(action.roomId)} is no longer available to claim.`, false, action.chat);
      }
      const by = USERS[state.user].name;
      const start = state.now;
      const next = nextBooking(state, action.roomId);
      const end = Math.min(start + (action.minutes ?? 60) * MIN, next ? next.start : Infinity);
      const booking = { id: `b-${start}`, roomId: action.roomId, by, title: 'Study session', start, end, status: 'active', confirmedAt: start };
      const nextState = {
        ...state,
        bookings: [...state.bookings, booking],
        events: [ev(state.now, action.roomId, `${by} claimed the room until ${fmt(end)}.`, 'good'), ...state.events],
      };
      return withClaimFeedback(nextState, action.roomId, `${roomCode(action.roomId)} is booked for ${by} until ${fmt(end)}.`, true, action.chat);
    }

    case 'CONFIRM': {
      const b = state.bookings.find((x) => x.id === action.bookingId);
      if (!b || (state.board && b.roomId === LIVE_ROOM)) return state;
      const bookings = state.bookings.map((b) => (b.id === action.bookingId ? { ...b, status: 'active', confirmedAt: state.now, warnedAt: null } : b));
      return { ...state, bookings, events: [ev(state.now, b.roomId, `${b.by} replied: "Yes, we're coming." Timer restarted.`), ...state.events] };
    }

    case 'RELEASE': {
      const b = state.bookings.find((x) => x.id === action.bookingId);
      if (!b || (state.board && b.roomId === LIVE_ROOM)) return state;
      const bookings = state.bookings.map((b) => (b.id === action.bookingId ? { ...b, status: 'released', releasedAt: state.now } : b));
      return { ...state, bookings, events: [ev(state.now, b.roomId, `${b.by} released the room. It's free now.`, 'good'), ...state.events] };
    }

    case 'ADD_MESSAGES':
      return { ...state, messages: [...state.messages, ...action.messages] };

    case 'REPORT_FOUND': {
      const details = foundDetails(action.item, action.where);
      const room = ROOM_BY_ID[action.roomId];
      if (!details || !room?.clickable || typeof action.id !== 'string' || state.lostItems.some((item) => item.id === action.id)) return state;
      const booker = lastBooker(state, room.id);
      const notifyUser = Object.values(USERS).find((user) => user.id !== state.user && user.name === booker)?.id ?? null;
      const report = { ...details, id: action.id, roomId: room.id, foundAt: state.now, source: 'report', notifyUser };
      return { ...state, lostItems: [report, ...state.lostItems] };
    }
    case 'READ_FOUND_NOTICE':
      return {
        ...state,
        lostItems: state.lostItems.map((item) => item.id === action.id && item.notifyUser === state.user ?
          { ...item, noticeRead: true } : item),
      };

    case 'BOARD_MODE':
      return {
        ...state,
        board: action.session == null ? null : {
          session: action.session, snapshot: action.serialSnapshot ?? null, manual: Boolean(action.serialSnapshot),
          relay: Boolean(action.relay), claimPending: false,
        },
        claimFeedback: null,
        messages: state.messages.map((message) => !message.actions ? message : {
          ...message,
          actions: message.actions.filter((a) => a.type !== 'claim' || a.roomId !== LIVE_ROOM),
        }),
      };
    case 'BOARD_STATUS': {
      if (!state.board || state.board.manual || state.board.session !== action.session) return state;
      const next = { ...state, board: { ...state.board, snapshot: action.snapshot, error: action.error } };
      const share = state.quietShares?.[LIVE_ROOM];
      if (!share || share.bookingId === quietStudyStatus(next, LIVE_ROOM)?.bookingId) return next;
      const quietShares = { ...state.quietShares };
      delete quietShares[LIVE_ROOM];
      return { ...next, quietShares };
    }
    case 'BOARD_CLAIM_STARTED':
      if (!state.board || state.board.manual || state.board.session !== action.session) return state;
      return { ...state, claimFeedback: null, board: { ...state.board, claimPending: true } };
    case 'BOARD_CLAIM_DONE': {
      if (!state.board || state.board.manual || state.board.session !== action.session) return state;
      const snapshot = action.snapshot;
      const accepted = snapshot?.result === 'accepted' && snapshot.booking === 'claimed';
      let text = 'Mira did not get a claim result from the XIAO. Check the room status before trying again.';
      if (snapshot) {
        text = accepted ? 'The XIAO confirmed Lena’s study session in O.1.09.' :
          snapshot.result === 'changed' ? 'The room state changed. Check the current status before claiming.' :
          'The XIAO refused the claim. O.1.09 must be released and empty.';
      }
      return withClaimFeedback({ ...state, board: { ...state.board, snapshot, claimPending: false } }, LIVE_ROOM, text, accepted, action.chat);
    }
    case 'CLAIM_FEEDBACK':
      return withClaimFeedback(state, action.roomId, action.text, false, action.chat);
    case 'RESET':
      // Keep who is signed in; only the simulated building goes back to 14:05.
      return { ...action.initial, user: state.user, board: state.board, lostItems: [...state.lostItems.filter((item) => item.source === 'report'), ...action.initial.lostItems] };

    default:
      return state;
  }
}
