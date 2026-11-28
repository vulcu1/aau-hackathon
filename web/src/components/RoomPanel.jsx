import { ROOM_BY_ID, roomStatus, explain, roomTitle, fmt, USERS } from '../sim/engine.js';
import { LIVE_ROOM } from '../sim/seed.js';
import { canOfferClaim } from '../board/status.js';

const KIND_LABEL = {
  free: 'Free now',
  booked: 'Booked · nobody yet',
  ghost: 'Probable ghost booking',
  occupied: 'Occupied',
  open: 'Open area',
  none: 'Not bookable',
  unknown: 'Availability unknown',
};

const TYPE_LABEL = {
  bookable_room: 'Bookable room',
  meeting_room: 'Meeting room',
  event_room: 'Event room',
  open_area: 'Open area',
};

export default function RoomPanel({ state, roomId, onClaim }) {
  if (!roomId) return <p className="muted">Click a room on the map.</p>;
  const room = ROOM_BY_ID[roomId];
  const st = roomStatus(state, roomId);
  const s = state.sensors[roomId];
  const lines = explain(state, roomId);
  const events = st.board ? [] : state.events.filter((e) => e.roomId === roomId).slice(0, 6);
  const lost = state.lostItems.filter((l) => l.roomId === roomId);
  const me = USERS[state.user].name;

  return (
    <div className="room-panel">
      <div className="room-head">
        <div>
          <p className="eyebrow">
            floor {room.floor} · {TYPE_LABEL[room.type] || room.type}
            {roomId === LIVE_ROOM && <span className="live-chip">{st.board ? st.snapshot ? 'XIAO board' : 'Board offline' : 'Simulated'}</span>}
          </p>
          <h2>{roomTitle(roomId)}</h2>
        </div>
        <span className={`status-chip chip-${st.kind}`}>{st.board && st.kind === 'booked' ? 'Booked' : KIND_LABEL[st.kind]}</span>
      </div>

      {(room.bookable || room.use === 'open_area') && (
        <dl className="facts">
          {st.board ? (
            <div>
              <dt>Occupancy</dt>
              <dd>{st.snapshot?.occupancy ?? 'unknown'}</dd>
            </div>
          ) : (
            <>
              <div><dt>People</dt><dd>{s?.count ?? 0}</dd></div>
              <div><dt>Noise</dt><dd>{s?.noise ?? '–'} dB <small>{st.vibe}</small></dd></div>
            </>
          )}
          {room.seats && (
            <div>
              <dt>Seats</dt>
              <dd>~{room.seats}</dd>
            </div>
          )}
          {room.bookable && (
            <div>
              <dt>Booking</dt>
              <dd>
                {st.board ? st.owner ?? (st.snapshot ? 'Released' : 'Waiting for board') : st.booking ? (
                  <>
                    {st.booking.by}
                    <small>
                      {fmt(st.booking.start)}–{fmt(st.booking.end)}
                    </small>
                  </>
                ) : st.next ? (
                  <>
                    none now<small>next {fmt(st.next.start)}</small>
                  </>
                ) : (
                  'none today'
                )}
              </dd>
            </div>
          )}
        </dl>
      )}

      <div className="why">
        <h3>Why?</h3>
        {lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>

      {canOfferClaim(state, st) && (
        <button className="btn primary" onClick={() => onClaim(roomId)}>
          {st.board ? 'Claim as Lena' : `Claim for 1 hour as ${me}`}
        </button>
      )}
      {st.board && state.board.claimPending && <p role="status">Checking your claim with the XIAO…</p>}
      {state.claimFeedback?.roomId === roomId && <p className="notice" role="status">{state.claimFeedback.text}</p>}
      {st.kind === 'ghost' && !st.board && (
        <div className="notice">
          Waiting for {st.booking.by} to reply. If they don't, you can claim it at <b>{fmt(st.releaseAt)}</b>.
        </div>
      )}

      {lost.length > 0 && (
        <div className="lost">
          <h3>Lost items here</h3>
          {lost.map((l) => (
            <p key={l.id}>
              <b>{l.item}</b>, {l.where}. Spotted {fmt(l.foundAt)}.
            </p>
          ))}
        </div>
      )}

      {events.length > 0 && (
        <div className="timeline">
          <h3>Room story</h3>
          <ol>
            {events.map((e) => (
              <li key={e.id} className={`ev-${e.kind}`}>
                <time>{fmt(e.t)}</time>
                <span>{e.text}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
