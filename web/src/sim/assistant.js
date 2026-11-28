// Rule-based assistant. Works offline, no API key needed.
// Later this can be swapped for an LLM that calls the same functions as tools
// (get_room_status, explain, find_rooms, claim_room), see web/README.md.

import { ROOMS, ROOM_BY_ID, roomStatus, quietStudyStatus, explain, roomCode, roomTitle, fmt, USERS, sameDay, freeUntilText } from './engine.js';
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

function freeUntil(state, st) {
  if (st.board) return 'available now';
  return `free ${freeUntilText(state, st)}`;
}

function quietPriority(status) {
  if (status.vibe !== 'quiet') return 2;
  return status.board ? 0 : 1;
}

function findRooms(state, { size, floor, quiet }) {
  const candidates = ROOMS.filter((r) => r.bookable)
    .map((r) => ({ r, st: roomStatus(state, r.id) }))
    .filter(({ r }) => (size ? r.seats >= size : true))
    .filter(({ r }) => (floor != null ? r.floor === floor : true));

  const free = candidates
    .filter(({ st }) => st.kind === 'free' && !st.manual)
    .sort((a, b) => {
      if (quiet && quietPriority(a.st) !== quietPriority(b.st)) return quietPriority(a.st) - quietPriority(b.st);
      // Prefer rooms that stay free longer, then smaller rooms that still fit (leave big rooms for groups).
      const today = (st) => (st.next && sameDay(st.next.start, state.now) ? st.next.start : Infinity);
      const fa = today(a.st);
      const fb = today(b.st);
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
  const mentioned = findMentionedRoom(text);
  const asksAboutQuiet = /\b(quiet(ly|er|est)?|silent(ly)?|noisy|noise|loud|calm(er)?|sound|peaceful)\b/.test(text);

  if (/\b(join|share|shared)\b/.test(text) && (asksAboutQuiet || /\bstudy\b/.test(text))) {
    const floor = text.match(/\bfloor\s*(\d)/)?.[1];
    const rooms = (mentioned ? [ROOM_BY_ID[mentioned]] : ROOMS)
      .filter((room) => (floor == null || room.floor === Number(floor)) && quietStudyStatus(state, room.id)?.canJoin)
      .slice(0, 3);
    if (!rooms.length) return { text: 'No quiet study sessions have a spare seat open right now.' };
    return {
      text: rooms.map((room) => `${roomTitle(room.id)} has one seat open for quiet study.`).join('\n'),
      actions: rooms.map((room) => ({ type: 'show', roomId: room.id, label: `Show ${roomCode(room.id)}` })),
    };
  }

  if (/\b(i found|report (a )?found)\b/.test(text)) {
    return {
      text: 'Open the room on the map and use Report a found item. Add the item and where someone can find it.',
      actions: mentioned ? [{ type: 'show', roomId: mentioned, label: `Show ${roomCode(mentioned)}` }] : undefined,
    };
  }
  if (/\b(lost|forgot|left (my|behind)|missing|find my|found items)\b/.test(text)) {
    const listings = state.lostItems.filter((item) => !mentioned || item.roomId === mentioned);
    const query = text.replace(/\bo\.[a-z0-9.-]+/gi, ' ');
    const search = query.match(/\b(?:lost|forgot|left|find)\s+(?:my|an?|the)\s+([^?!.,]+)/)?.[1]
      .split(/\s+(?:in|at|near)\s+/)[0].trim();
    const items = listings.filter((item) => !search || item.item.toLowerCase().includes(search)).slice(0, 6);
    if (!items.length) return { text: 'Mira has no found-item listings for that search.' };
    const lines = items.map((item) => `• ${item.item} · ${roomTitle(item.roomId)} · ${item.where}${item.source === 'report' ? '' : ' (sample listing)'}`);
    return {
      text: `Found-item listings\n${lines.join('\n')}`,
      actions: [...new Set(items.map((item) => item.roomId))].map((roomId) => ({ type: 'show', roomId, label: `Show ${roomCode(roomId)}` })),
    };
  }

  // Questions about a specific room
  if (mentioned && (asksAboutQuiet || /\b(why|what|how|is|can|could|status|happening|going on|free|busy|available|marked|explain)\b/.test(text))) {
    const st = roomStatus(state, mentioned);
    const lines = explain(state, mentioned);
    if (asksAboutQuiet) lines.unshift(soundExplanation(st));
    const actions = [{ type: 'show', roomId: mentioned, label: `Show ${roomCode(mentioned)}` }];
    if (canOfferClaim(state, st) && ROOM_BY_ID[mentioned].bookable) actions.unshift({ type: 'claim', roomId: mentioned, label: `Claim ${roomCode(mentioned)}` });
    return { text: `${roomTitle(mentioned)}:\n${lines.join(' ')}`, actions };
  }

  // Hanging out / open areas
  // "a room to talk" or "study and play" is still a room request, not a hang-out question.
  const wantsRoom = /\b(room|study|book|meet(ing)?|work)\b/.test(text);
  if (/\b(hang out|chill|relax|coffee|eat|play|games?|social)\b/.test(text) && !wantsRoom) {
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
    const quiet = asksAboutQuiet || /\b(focus|concentrate|focused)\b/.test(text);
    const floorMatch = text.match(/floor\s*(\d)/);
    const floor = floorMatch ? parseInt(floorMatch[1], 10) : null;
    const { free, ghosts } = findRooms(state, { size, floor, quiet });

    if (!free.length && !ghosts.length) {
      return { text: `Sorry ${me}, nothing fits right now${size ? ` for ${size}` : ''}. Try a bigger time window or another floor.` };
    }

    const parts = [];
    const actions = [];
    if (free.length) {
      const best = free[0];
      parts.push(
        `${roomTitle(best.r.id)} (floor ${best.r.floor}) is ${freeUntil(state, best.st)}. About ${best.r.seats} seats${size ? `, fits ${size}` : ''}. Nobody is inside right now.`
      );
      if (quiet) parts.push(soundExplanation(best.st));
      if (canOfferClaim(state, best.st)) actions.push({ type: 'claim', roomId: best.r.id, label: `Claim ${roomCode(best.r.id)}` });
      actions.push({ type: 'show', roomId: best.r.id, label: 'Show on map' });
      if (free[1]) parts.push(`Alternative: ${roomTitle(free[1].r.id)}, ${freeUntil(state, free[1].st)}.`);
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

function soundExplanation(status) {
  if (status.board) return status.vibe ? `The XIAO microphone reads ${status.soundLevel}/100 (${status.vibe}).` :
    'The XIAO quiet meter is unavailable.';
  return status.vibe ? `The simulated noise level is ${status.vibe}.` : 'There is no noise reading for this room.';
}
