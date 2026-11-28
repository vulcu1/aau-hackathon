import { useRef, useSyncExternalStore } from 'react';
import { GEOMETRY, CORE, shapeCenter, shapeBox } from '../data/geometry.js';
import { ROOMS, roomStatus, roomCode } from '../sim/engine.js';
import { LIVE_ROOM } from '../sim/seed.js';

const STRUCTURE = ['corridor', 'vestibule'];
const ORDER = { corridor: 0, vestibule: 1, stairs: 2 };

function styleFor(room, st) {
  if (STRUCTURE.includes(room.type)) return { cls: 'r-corridor' };
  if (room.type === 'stairs') return { cls: 'r-stairs' };
  if (room.type === 'toilet') return { cls: 'r-toilet' };
  if (room.type === 'elevator') return { cls: 'r-elevator' };
  switch (st.kind) {
    case 'free':
      return { cls: 'r-free', sub: st.released ? 'free · released' : 'free' };
    case 'booked':
      return { cls: 'r-booked', sub: st.board ? `booked · ${st.owner}` : 'booked · 0 people' };
    case 'ghost':
      return { cls: 'r-ghost', sub: 'ghost booking?' };
    case 'occupied':
      return { cls: 'r-occupied', sub: st.board ? 'occupied' : `occupied · ${st.count}` };
    case 'unknown':
      return { cls: 'r-muted', sub: 'status unknown' };
    case 'open':
      return { cls: 'r-open', sub: `${st.count} · ${st.vibe}` };
    default:
      return { cls: 'r-muted' };
  }
}

// Phones draw the floor at ~40% scale, so labels are enlarged and status text is left to the colours.
const PHONE = '(max-width: 700px)';
const subscribePhone = (cb) => {
  const mq = window.matchMedia(PHONE);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
const isPhone = () => window.matchMedia(PHONE).matches;
const useCompact = () => useSyncExternalStore(subscribePhone, isPhone, () => false);

// Tight frame around the building and every room on this floor (no empty margins on phones).
function floorViewBox(rooms) {
  let [x0, y0, x1, y1] = [-8, -8, 1008, 1008];
  for (const room of rooms) {
    for (const shape of GEOMETRY[room.id].shapes) {
      const b = shapeBox(shape);
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    }
  }
  const pad = 10;
  return `${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`;
}

function Shape({ shape, className }) {
  if (shape.points) return <polygon className={className} points={shape.points.map((p) => p.join(',')).join(' ')} />;
  return <rect className={className} x={shape.x} y={shape.y} width={shape.w} height={shape.h} />;
}

export default function FloorMap({ state, floor, selected, onSelect }) {
  const compact = useCompact();
  // Remember each room's last status so a change can play the ripple once.
  const lastKind = useRef({});
  const changes = useRef({});
  const rooms = ROOMS.filter((r) => r.floor === floor && GEOMETRY[r.id]).sort(
    (a, b) => (ORDER[a.type] ?? 9) - (ORDER[b.type] ?? 9)
  );
  const foundRooms = new Map();
  for (const item of state.lostItems) {
    if (rooms.some((room) => room.id === item.roomId) && !foundRooms.has(item.roomId)) foundRooms.set(item.roomId, item);
  }

  const lostIn = new Set(foundRooms.keys());
  const activate = (e, roomId) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onSelect(roomId);
  };

  return (
    <svg className="floor-map" viewBox={compact ? floorViewBox(rooms) : '-100 -40 1140 1080'} role="group" aria-label={`Floor ${floor} map. Select a room for details.`}>
      <defs>
        <pattern id="stairs" width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill="#262626" />
          <line x1="0" y1="0" x2="0" y2="16" stroke="#3b3b3b" strokeWidth="6" />
        </pattern>
        <pattern id="ghost" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="14" height="14" fill="#1b1b1b" />
          <line x1="0" y1="0" x2="0" y2="14" stroke="#2e2e2e" strokeWidth="5" />
        </pattern>
      </defs>

      <rect className="building" x="-8" y="-8" width="1016" height="1016" rx="4" />
      {CORE[floor] && <rect className="core" {...{ x: CORE[floor].x, y: CORE[floor].y, width: CORE[floor].w, height: CORE[floor].h }} />}

      {rooms.map((room) => {
        const g = GEOMETRY[room.id];
        const st = roomStatus(state, room.id);
        const { cls, sub } = styleFor(room, st);
        const before = lastKind.current[room.id];
        if (before && before !== st.kind && room.clickable) changes.current[room.id] = { at: Date.now(), kind: st.kind };
        lastKind.current[room.id] = st.kind;
        const change = changes.current[room.id];
        const fresh = change && Date.now() - change.at < 1600;
        const clickable = room.clickable;
        const isSel = selected === room.id;
        const [cx, cy] = g.labelAt || shapeCenter(g.shapes[0]);
        const box = shapeBox(g.shapes[0]);
        const tag = room.type === 'stairs' ? '' : g.tag ?? roomCode(room.id);
        const big = box.w > 160 && box.h > 110;
        const isStructure = STRUCTURE.includes(room.type);
        const vertical = box.h > box.w * 1.6 && box.w < 100;
        const baseFs = isStructure ? 15 : Math.max(13, Math.min(big ? 26 : 21, box.w / 4.6));
        // On phones: as large as fits the room (about 0.62 em per character), at least the desktop size.
        const fitFs = tag ? ((vertical ? box.h : box.w) * 0.86) / (tag.length * 0.62) : baseFs;
        const fs = compact ? Math.max(baseFs, Math.min(isStructure ? 24 : 44, fitFs, (vertical ? box.w : box.h) * 0.7)) : baseFs;
        const showSub = sub && !vertical && box.h > 70 && !compact;

        return (
          <g
            key={room.id}
            className={`room ${cls} ${clickable ? 'clickable' : ''} ${isSel ? 'selected' : ''} ${fresh ? 'changed' : ''}`}
            onClick={clickable ? () => onSelect(room.id) : undefined}
            onKeyDown={clickable ? (e) => activate(e, room.id) : undefined}
            tabIndex={clickable ? 0 : undefined}
            role={clickable ? 'button' : undefined}
            aria-label={clickable ? `${roomCode(room.id)}, ${sub || 'not bookable'}${lostIn.has(room.id) ? ', found item here' : ''}` : undefined}
            aria-pressed={clickable ? isSel : undefined}
          >
            {g.shapes.map((s, i) => (
              <Shape key={i} shape={s} className="shape" />
            ))}
            {tag && (
              <text
                className="label"
                x={cx}
                y={showSub ? cy - fs * 0.25 : cy}
                fontSize={fs}
                textAnchor="middle"
                dominantBaseline="middle"
                transform={vertical ? `rotate(-90 ${cx} ${cy})` : undefined}
              >
                {tag}
              </text>
            )}
            {showSub && (
              <text className="sub" x={cx} y={cy + fs * 0.95} fontSize={Math.max(11, fs * 0.6)} textAnchor="middle" dominantBaseline="middle">
                {sub}
              </text>
            )}
            {fresh && g.shapes.map((s, i) => {
              const b = shapeBox(s);
              return <rect key={`${change.at}-${i}`} className={`ripple ripple-${change.kind}`} x={b.x} y={b.y} width={b.w} height={b.h} rx="4" />;
            })}
            {room.id === LIVE_ROOM && st.snapshot && (
              <g className="live-badge" transform={`translate(${box.x + 14} ${box.y + 16})${compact ? ' scale(1.7)' : ''}`}>
<<<<<<< HEAD
                <rect x="0" y="0" width="100" height="28" rx="14" />
                <circle cx="16" cy="14" r="5" />
                <text x="28" y="15" dominantBaseline="middle">XIAO live</text>
=======
                <rect x="0" y="0" width="128" height="26" rx="13" />
                <circle cx="15" cy="13" r="5" />
                <text x="27" y="14" dominantBaseline="middle">{st.manual ? 'XIAO SERIAL' : 'XIAO BOARD'}</text>
>>>>>>> 9c89c5e3441ad74c22bffcda7d78cf18db508a75
              </g>
            )}
          </g>
        );
      })}

      {[...foundRooms.values()].map((item) => {
        const box = shapeBox(GEOMETRY[item.roomId].shapes[0]);
        const reportPin = !item.pos;
        const radius = reportPin ? Math.min(12, box.w * 0.15, box.h * 0.15) : item.small ? 12 : 16;
        const [x, y] = item.pos ?? [box.x + box.w - radius - 6, box.y + radius + 6];
        return (
          <g
            key={item.roomId}
            className="lost-pin"
            onClick={() => onSelect(item.roomId)}
            onKeyDown={(e) => activate(e, item.roomId)}
            tabIndex={0}
            role="button"
            aria-label={`Found item in ${roomCode(item.roomId)}`}
          >
            <title>{`Found item in ${roomCode(item.roomId)}`}</title>
            {!reportPin && !item.small && <text x={x} y={y - 30} textAnchor="middle">found item</text>}
            <circle cx={x} cy={y} r={radius} />
            <circle className="pin-core" cx={x} cy={y} r={radius * 0.38} />
          </g>
        );
      })}

      {!compact && (
        <g className="compass" transform="translate(1004 -36)" aria-hidden="true">
          <path d="M12 3l5 16-5-3.5L7 19z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <text x="-6" y="16" textAnchor="end">N</text>
        </g>
      )}
    </svg>
  );
}
