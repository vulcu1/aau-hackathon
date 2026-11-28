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

function Shape({ shape, className }) {
  if (shape.points) return <polygon className={className} points={shape.points.map((p) => p.join(',')).join(' ')} />;
  return <rect className={className} x={shape.x} y={shape.y} width={shape.w} height={shape.h} />;
}

export default function FloorMap({ state, floor, selected, onSelect }) {
  const rooms = ROOMS.filter((r) => r.floor === floor && GEOMETRY[r.id]).sort(
    (a, b) => (ORDER[a.type] ?? 9) - (ORDER[b.type] ?? 9)
  );
  const foundRooms = new Map();
  for (const item of state.lostItems) {
    if (rooms.some((room) => room.id === item.roomId) && !foundRooms.has(item.roomId)) foundRooms.set(item.roomId, item);
  }

  return (
    <svg className="floor-map" viewBox="-100 -40 1140 1080" role="img" aria-label={`Floor ${floor} map`}>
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
        const clickable = room.clickable;
        const isSel = selected === room.id;
        const [cx, cy] = g.labelAt || shapeCenter(g.shapes[0]);
        const box = shapeBox(g.shapes[0]);
        const tag = room.type === 'stairs' ? '' : g.tag ?? roomCode(room.id);
        const big = box.w > 160 && box.h > 110;
        const isStructure = STRUCTURE.includes(room.type);
        const fs = isStructure ? 15 : Math.max(13, Math.min(big ? 26 : 21, box.w / 4.6));
        const vertical = box.h > box.w * 1.6 && box.w < 100;

        return (
          <g
            key={room.id}
            className={`room ${cls} ${clickable ? 'clickable' : ''} ${isSel ? 'selected' : ''}`}
            onClick={clickable ? () => onSelect(room.id) : undefined}
            role={clickable ? 'button' : undefined}
            aria-label={clickable ? `${tag} ${sub || ''}` : undefined}
          >
            {g.shapes.map((s, i) => (
              <Shape key={i} shape={s} className="shape" />
            ))}
            {tag && (
              <text
                className="label"
                x={cx}
                y={sub && !vertical ? cy - fs * 0.25 : cy}
                fontSize={fs}
                textAnchor="middle"
                dominantBaseline="middle"
                transform={vertical ? `rotate(-90 ${cx} ${cy})` : undefined}
              >
                {tag}
              </text>
            )}
            {sub && !vertical && box.h > 70 && (
              <text className="sub" x={cx} y={cy + fs * 0.95} fontSize={Math.max(11, fs * 0.6)} textAnchor="middle" dominantBaseline="middle">
                {sub}
              </text>
            )}
            {room.id === LIVE_ROOM && st.snapshot && (
              <g className="live-badge" transform={`translate(${box.x + 14} ${box.y + 16})`}>
                <rect x="0" y="0" width="128" height="26" rx="13" />
                <circle cx="15" cy="13" r="5" />
                <text x="27" y="14" dominantBaseline="middle">XIAO BOARD</text>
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
          <g key={item.roomId} className="lost-pin" onClick={() => onSelect(item.roomId)}>
            <title>{`Found item in ${roomCode(item.roomId)}`}</title>
            {!reportPin && !item.small && <text x={x} y={y - 30} textAnchor="middle">found item</text>}
            <circle cx={x} cy={y} r={radius} />
          </g>
        );
      })}

      <text className="compass" x="1030" y="-10" textAnchor="end">N ↑</text>
    </svg>
  );
}
