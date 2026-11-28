// Rule-based assistant. Works offline, no API key needed.
// Later this can be swapped for an LLM that calls the same functions as tools
// (get_room_status, explain, find_rooms, claim_room), see web/README.md.

import { ROOMS, ROOM_BY_ID, roomStatus, explain, roomCode, roomTitle, fmt, USERS } from './engine.js';
import { canOfferClaim } from '../board/status.js';

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

function groupSize(text) {
  const m = text.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(people|persons|person|ppl|of us|students|friends)/);
  if (m) return NUMBER_WORDS[m[1]] ?? parseInt(m[1], 10);
  const m2 = text.match(/for\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/);
  if (m2) return NUMBER_WORDS[m2[1]] ?? parseInt(m2[1], 10);
  if (/\b(alone|just me|myself)\b/.test(text)) return 1;
  return null;
}

function findMentionedRoom(text) {
  const norm = text.toLowerCase().replace(/\s+/g, '');
  const sorted = [...ROOMS].sort((a, b) => (b.label?.length || 0) - (a.label?.length || 0));
  for (const r of sorted) {
    const code = roomCode(r.id).toLowerCase().replace(/\s+/g, '');
    if (code.startsWith('o.') && norm.includes(code)) return r.id;
  }
  const names = [
    ['lounge', 'O.0.14'],
    ['café', 'O.0.123'],
    ['cafe', 'O.0.123'],
    ['gaming', 'O.0.I-gaming'],
    ['event room', 'O.0.event-room'],
    ['sitzungszimmer', 'O.1.09'],
  ];
  for (const [n, id] of names) if (text.includes(n)) return id;
  return null;
}

function freeUntil(st) {
  if (st.board) return 'available now';
  return st.next ? `free until ${fmt(st.next.start)}` : 'free for the rest of the day';
}

function findRooms(state, { size, floor }) {
  const candidates = ROOMS.filter((r) => r.bookable)
    .map((r) => ({ r, st: roomStatus(state, r.id) }))
    .filter(({ r }) => (size ? r.seats >= size : true))
    .filter(({ r }) => (floor != null ? r.floor === floor : true));

  const free = candidates
    .filter(({ st }) => st.kind === 'free')
    .sort((a, b) => {
      // Prefer rooms that stay free longer, then smaller rooms that still fit (leave big rooms for groups).
      const fa = a.st.next ? a.st.next.start : Infinity;
      const fb = b.st.next ? b.st.next.start : Infinity;
      if (fa !== fb) return fb - fa;
      return a.r.seats - b.r.seats;
    });

  const ghosts = candidates.filter(({ st }) => st.kind === 'ghost');
  return { free, ghosts };
}

function openAreas(state) {
  return ROOMS.filter((r) => r.use === 'open_area')
    .map((r) => ({ r, st: roomStatus(state, r.id) }))
    .sort((a, b) => a.st.noise - b.st.noise);
}

export function answer(state, raw) {
  const text = raw.toLowerCase().trim();
  const me = USERS[state.user].name;

  // Lost items
  if (/\b(lost|forgot|left (my|behind)|missing|find my)\b/.test(text)) {
    if (!state.lostItems.length) return { text: 'No items have been found today.' };
    const lines = state.lostItems.map((l) => `• ${l.item}: ${roomTitle(l.roomId)}, ${l.where} (spotted ${fmt(l.foundAt)})`);
    return {
      text: `Items spotted by the room sensors today:\n${lines.join('\n')}\n\nThe last booker of the room gets notified automatically. Is one of them yours?`,
      actions: state.lostItems.map((l) => ({ type: 'show', roomId: l.roomId, label: `Show ${roomCode(l.roomId)}` })),
    };
  }

  // Questions about a specific room
  const mentioned = findMentionedRoom(text);
  if (mentioned && /\b(why|what|how|is|status|happening|going on|free|busy|marked|explain)\b/.test(text)) {
    const st = roomStatus(state, mentioned);
    const lines = explain(state, mentioned);
    const actions = [{ type: 'show', roomId: mentioned, label: `Show ${roomCode(mentioned)}` }];
    if (canOfferClaim(state, st) && ROOM_BY_ID[mentioned].bookable) actions.unshift({ type: 'claim', roomId: mentioned, label: `Claim ${roomCode(mentioned)}` });
    return { text: `${roomTitle(mentioned)}:\n${lines.join(' ')}`, actions };
  }

  // Hanging out / open areas
  if (/\b(hang out|chill|relax|coffee|eat|play|games?|social|talk)\b/.test(text)) {
    const areas = openAreas(state);
    const lines = areas.map(({ r, st }) => `• ${roomTitle(r.id)}: ${st.count} people, ${st.vibe}`);
    return {
      text: `Open areas on floor 0, no booking needed:\n${lines.join('\n')}`,
      actions: areas.slice(0, 2).map(({ r }) => ({ type: 'show', roomId: r.id, label: `Show ${roomCode(r.id)}` })),
    };
  }

  // Finding a room
  if (/\b(room|place|space|spot|study|work|learn|meet|quiet|focus|free|book|need)\b/.test(text)) {
    const size = groupSize(text);
    const quiet = /\b(quiet|silent|focus|concentrat|calm)\b/.test(text);
    const floorMatch = text.match(/floor\s*(\d)/);
    const floor = floorMatch ? parseInt(floorMatch[1], 10) : null;
    const { free, ghosts } = findRooms(state, { size, floor });

    if (!free.length && !ghosts.length) {
      return { text: `Sorry ${me}, nothing fits right now${size ? ` for ${size}` : ''}. Try a bigger time window or another floor.` };
    }

    const parts = [];
    const actions = [];
    if (free.length) {
      const best = free[0];
      parts.push(
        `${roomTitle(best.r.id)} (floor ${best.r.floor}) is ${freeUntil(best.st)}. About ${best.r.seats} seats${size ? `, fits ${size}` : ''}. Nobody is inside right now.`
      );
      if (quiet && !best.st.board) parts.push('Simulated noise is about 31 dB.');
      if (canOfferClaim(state, best.st)) actions.push({ type: 'claim', roomId: best.r.id, label: `Claim ${roomCode(best.r.id)}` });
      actions.push({ type: 'show', roomId: best.r.id, label: 'Show on map' });
      if (free[1]) parts.push(`Alternative: ${roomTitle(free[1].r.id)}, ${freeUntil(free[1].st)}.`);
    }
    if (ghosts.length) {
      const g = ghosts[0];
      parts.push(g.st.board ? `${roomTitle(g.r.id)}. ${explain(state, g.r.id).join(' ')}` :
        `Also: ${roomTitle(g.r.id)} is booked by ${g.st.booking.by}, but nobody has been there for ${g.st.emptyMin} min. Probably a ghost booking. If they don't reply, it's released at ${fmt(g.st.releaseAt)}.`);
      actions.push({ type: 'show', roomId: g.r.id, label: `Show ${roomCode(g.r.id)}` });
    }
    return { text: parts.join('\n\n'), actions };
  }

  return {
    text: 'I can help with:\n• finding a free room ("quiet room for 2, now")\n• explaining a room ("why is O.1.09 marked?")\n• lost items ("I lost my water bottle")\n• open areas ("where can we hang out?")',
  };
}
